import type { Page, BrowserContext } from 'playwright';
import type {
  FlipbookState,
  FlipbookTransition,
  CaptureOptions,
  CaptureResult,
  TransitionCaptureOptions,
  TransitionCaptureResult,
  FlipbookStatus,
  TestMode,
  ViewportSpec,
  SubState,
  StateVars,
  DiffResult,
  DiffPair,
  RunManifest,
  CaptureEntry,
} from './types.js';
import { resolveViewport } from './types.js';
import { StateRegistry } from './state/registry.js';
import { BrowserManager } from './capture/browser.js';
import { captureScreenshot } from './capture/screenshot.js';
import { captureTransition } from './capture/sequence.js';
import { FilesystemStorage } from './storage/filesystem.js';
import type { StorageProvider } from './storage/index.js';
import type { FlipbookConfig } from './config/schema.js';
import { join } from 'node:path';
import { stat } from 'node:fs/promises';

export class FlipbookEngine {
  readonly registry = new StateRegistry();
  readonly storage: StorageProvider;
  readonly browser: BrowserManager;

  private config: FlipbookConfig;
  private mode: TestMode = 'integration';
  private page: Page | null = null;
  private context: BrowserContext | null = null;
  private currentRunId: string | null = null;
  private captureCount = 0;
  private lastStateId: string | null = null;
  private connected = false;

  constructor(config: FlipbookConfig, storage?: StorageProvider) {
    this.config = config;
    this.storage = storage ?? new FilesystemStorage();
    this.browser = new BrowserManager({
      deviceScaleFactor: config.capture.deviceScaleFactor,
    });
    this.registry.loadFromConfig(config);
  }

  /** Connect to the app: launch browser, navigate, discover states */
  async connect(): Promise<void> {
    await this.browser.launch();
    const { context, page } = await this.browser.createPage(
      this.config.capture.defaultViewport as ViewportSpec,
    );
    this.context = context;
    this.page = page;

    await this.browser.navigateAndWait(
      page,
      this.config.app.url,
      this.config.app.registrationTimeout,
    );

    // Discover runtime states
    const runtimeStates = await page.evaluate(() => {
      const app = (window as Window).__flipbook__;
      if (!app) return [];
      return app.getStates();
    });
    this.registry.mergeRuntime(runtimeStates);

    // Discover runtime transitions for each state
    const allTransitions = await page.evaluate(() => {
      const app = (window as Window).__flipbook__;
      if (!app?.getTransitions) return [];
      const states = app.getStates();
      const transitions: Array<{ from: string; to: string; trigger?: string; description?: string }> = [];
      for (const s of states) {
        const t = app.getTransitions(s.id);
        if (t) transitions.push(...t);
      }
      return transitions;
    });
    this.registry.addTransitions(allTransitions);

    this.connected = true;
  }

  /** Disconnect and clean up */
  async disconnect(): Promise<void> {
    if (this.context) {
      await this.context.close();
      this.context = null;
      this.page = null;
    }
    await this.browser.close();
    this.connected = false;
  }

  /** Navigate to a state with optional variables */
  async goTo(stateId: string, vars?: StateVars, theme?: string): Promise<void> {
    this.ensureConnected();
    const state = this.registry.getState(stateId);
    if (!state) throw new Error(`Unknown state: ${stateId}`);

    if (theme) {
      await this.page!.evaluate(
        (t) => (window as Window).__flipbook__?.setTheme?.(t),
        theme,
      );
    }

    await this.page!.evaluate(
      ({ id, v }) => (window as Window).__flipbook__!.goTo(id, v),
      { id: stateId, v: vars ?? {} },
    );
    this.lastStateId = stateId;
  }

  /** Set the viewport on the current page */
  async setViewport(viewport: ViewportSpec): Promise<void> {
    this.ensureConnected();
    const size = resolveViewport(viewport);
    await this.page!.setViewportSize(size);
  }

  /** Capture current state as screenshot */
  async capture(opts: CaptureOptions = {}): Promise<CaptureResult> {
    this.ensureConnected();
    if (!this.currentRunId) await this.startRun();

    const reported = await this.page!.evaluate(
      () => (window as Window).__flipbook__?.currentState?.() ?? null,
    );
    const currentState = reported ?? this.lastStateId ?? 'unknown';

    const filename = buildFilename(
      currentState,
      undefined,
      opts.viewport ?? this.config.capture.defaultViewport as ViewportSpec,
      opts.theme,
      opts.clip === 'element' ? 'elem' : undefined,
    );
    const outputPath = join(
      this.storage.capturesDir(this.currentRunId!),
      filename,
    );

    const result = await captureScreenshot(this.page!, outputPath, currentState, {
      ...opts,
      waitStrategy: opts.waitStrategy ?? this.config.capture.defaultWaitStrategy,
    });

    this.captureCount++;
    return result;
  }

  /** Capture a sub-state (element interaction) with optional element-level clip */
  async captureSubState(
    stateId: string,
    subStateId: string,
    opts: CaptureOptions = {},
  ): Promise<CaptureResult | TransitionCaptureResult> {
    this.ensureConnected();
    if (!this.currentRunId) await this.startRun();

    const state = this.registry.getState(stateId);
    if (!state) throw new Error(`Unknown state: ${stateId}`);

    // Find sub-state definition — check runtime first, then registry
    let subState: SubState | undefined;
    const registrySubStates = state.subStates;
    subState = registrySubStates?.find((s) => s.id === subStateId);

    if (!subState) {
      // Try runtime discovery
      const runtimeSubs = await this.page!.evaluate(
        (sid) => (window as Window).__flipbook__?.getSubStates?.(sid) ?? [],
        stateId,
      );
      subState = runtimeSubs.find((s: SubState) => s.id === subStateId);
    }

    if (!subState) {
      throw new Error(`Unknown sub-state: ${stateId}.${subStateId}`);
    }

    // Resolve clip options: sub-state definition > explicit opts > config default
    const clip = opts.clip ?? subState.captureClip ?? this.config.capture.defaultClip;
    const margin = opts.margin ?? subState.captureMargin ?? this.config.capture.defaultMargin;

    const captureOpts: CaptureOptions = {
      ...opts,
      selector: subState.selector,
      clip,
      margin,
      waitStrategy: opts.waitStrategy ?? this.config.capture.defaultWaitStrategy,
    };

    // If sub-state captures transition frames
    if (subState.captureTransition) {
      const prefix = `${stateId}.${subStateId}`;
      const transDir = this.storage.transitionsDir(this.currentRunId!);

      const actionFn = async () => {
        await this.driveSubStateAction(subState!);
      };

      return await captureTransition(this.page!, transDir, prefix, actionFn, {
        ...captureOpts,
        fps: subState.transitionFps ?? 10,
      });
    }

    // Single-frame capture: drive the interaction, then capture
    await this.driveSubStateAction(subState);

    const filename = buildFilename(
      stateId,
      subStateId,
      opts.viewport ?? this.config.capture.defaultViewport as ViewportSpec,
      opts.theme,
      clip === 'element' ? 'elem' : undefined,
    );
    const outputPath = join(
      this.storage.capturesDir(this.currentRunId!),
      filename,
    );

    const result = await captureScreenshot(this.page!, outputPath, stateId, captureOpts);
    result.subStateId = subStateId;
    this.captureCount++;
    return result;
  }

  /** Capture transition between two states */
  async captureStateTransition(
    fromId: string,
    toId: string,
    opts: TransitionCaptureOptions = {},
  ): Promise<TransitionCaptureResult> {
    this.ensureConnected();
    if (!this.currentRunId) await this.startRun();

    // Navigate to source state first
    await this.goTo(fromId);

    const transDir = this.storage.transitionsDir(this.currentRunId!);
    const prefix = `${fromId}→${toId}`;

    return await captureTransition(
      this.page!,
      transDir,
      prefix,
      () => this.goTo(toId),
      {
        ...opts,
        waitStrategy: opts.waitStrategy ?? this.config.capture.defaultWaitStrategy,
      },
    );
  }

  /** Batch capture: states × viewports × themes × sub-states */
  async captureMatrix(opts: {
    states?: string[];
    viewports?: ViewportSpec[];
    themes?: string[];
    includeSubStates?: boolean;
    clip?: CaptureOptions['clip'];
    margin?: number;
  }): Promise<CaptureResult[]> {
    this.ensureConnected();
    if (!this.currentRunId) await this.startRun();

    const states = opts.states
      ? opts.states.map((id) => this.registry.getState(id)).filter(Boolean) as FlipbookState[]
      : this.registry.getAllStates();
    const viewports = opts.viewports ?? [this.config.capture.defaultViewport as ViewportSpec];
    const themes = opts.themes ?? this.config.themes;
    const results: CaptureResult[] = [];

    for (const viewport of viewports) {
      await this.setViewport(viewport);

      for (const theme of themes) {
        for (const state of states) {
          await this.goTo(state.id, undefined, theme);

          const captureOpts: CaptureOptions = {
            viewport,
            theme,
            clip: opts.clip,
            margin: opts.margin,
          };

          const result = await this.capture(captureOpts);
          results.push(result);

          // Sub-states
          if (opts.includeSubStates && state.subStates) {
            for (const sub of state.subStates) {
              const subResult = await this.captureSubState(state.id, sub.id, captureOpts);
              if ('frames' in subResult) {
                results.push(...subResult.frames);
              } else {
                results.push(subResult);
              }
              // Reset state after sub-state interaction
              await this.goTo(state.id, undefined, theme);
            }
          }
        }
      }
    }

    return results;
  }

  /** Start a new capture run */
  async startRun(name?: string): Promise<string> {
    const { runId } = await this.storage.createRun(name);
    this.currentRunId = runId;
    this.captureCount = 0;
    return runId;
  }

  /** Finalize the current run: save manifest + update 'latest' */
  async finishRun(): Promise<RunManifest | null> {
    if (!this.currentRunId) return null;

    const captures = await this.collectCaptureEntries(this.currentRunId);
    const manifest: RunManifest = {
      id: this.currentRunId,
      createdAt: new Date().toISOString(),
      mode: this.mode,
      captures,
    };

    await this.storage.saveManifest(this.currentRunId, manifest);
    await this.storage.setLatest(this.currentRunId);

    const runId = this.currentRunId;
    this.currentRunId = null;
    return manifest;
  }

  /** Compare two runs by matching filenames */
  async diff(baselineRunId: string, currentRunId: string): Promise<DiffResult> {
    const baseline = await this.storage.loadManifest(baselineRunId);
    const current = await this.storage.loadManifest(currentRunId);

    const baselineMap = new Map(baseline.captures.map((c) => [c.filename, c]));
    const currentMap = new Map(current.captures.map((c) => [c.filename, c]));

    const pairs: DiffPair[] = [];
    const allFiles = new Set([...baselineMap.keys(), ...currentMap.keys()]);

    for (const file of allFiles) {
      const b = baselineMap.get(file);
      const c = currentMap.get(file);

      if (b && c) {
        // Both exist — compare byte sizes as rough diff proxy
        const diffPercent = b.byteSize === c.byteSize ? 0 : Math.abs(b.byteSize - c.byteSize) / b.byteSize * 100;
        pairs.push({
          stateId: c.stateId,
          viewport: c.viewport,
          theme: c.theme,
          baselineFile: join(this.storage.capturesDir(baselineRunId), file),
          currentFile: join(this.storage.capturesDir(currentRunId), file),
          status: diffPercent === 0 ? 'unchanged' : 'changed',
          diffPercent,
        });
      } else if (b) {
        pairs.push({
          stateId: b.stateId,
          viewport: b.viewport,
          theme: b.theme,
          baselineFile: join(this.storage.capturesDir(baselineRunId), file),
          status: 'removed',
        });
      } else if (c) {
        pairs.push({
          stateId: c.stateId,
          viewport: c.viewport,
          theme: c.theme,
          currentFile: join(this.storage.capturesDir(currentRunId), file),
          status: 'added',
        });
      }
    }

    return {
      baseline: baselineRunId,
      current: currentRunId,
      pairs,
      summary: {
        total: pairs.length,
        changed: pairs.filter((p) => p.status === 'changed').length,
        added: pairs.filter((p) => p.status === 'added').length,
        removed: pairs.filter((p) => p.status === 'removed').length,
      },
    };
  }

  /** Get engine status */
  status(): FlipbookStatus {
    return {
      connected: this.connected,
      appUrl: this.config.app.url,
      mode: this.mode,
      stateCount: this.registry.size,
      captureCount: this.captureCount,
      storageLocation: this.storage.rootDir,
      currentRun: this.currentRunId ?? undefined,
    };
  }

  /** Set test mode */
  async setMode(mode: TestMode): Promise<void> {
    this.mode = mode;
    if (this.page) {
      await this.page.evaluate(
        (m) => (window as Window).__flipbook__?.setMode?.(m),
        mode,
      );
    }
  }

  /** Get transitions from a state */
  getTransitions(stateId: string): FlipbookTransition[] {
    return this.registry.getTransitionsFrom(stateId);
  }

  /** Get all states, optionally filtered */
  listStates(filter?: { group?: string; tag?: string; screen?: string }): FlipbookState[] {
    if (filter) return this.registry.filterStates(filter);
    return this.registry.getAllStates();
  }

  // --- Private helpers ---

  private ensureConnected(): void {
    if (!this.connected || !this.page) {
      throw new Error('Not connected. Call connect() first.');
    }
  }

  private async driveSubStateAction(subState: SubState): Promise<void> {
    const el = this.page!.locator(subState.selector).first();

    switch (subState.action) {
      case 'hover':
        await el.hover();
        break;
      case 'click':
        await el.click();
        break;
      case 'focus':
        await el.focus();
        break;
      case 'mousedown':
        await el.dispatchEvent('mousedown');
        break;
      case 'custom':
        // Custom actions are handled by the app via goTo variables
        break;
    }
  }

  private async collectCaptureEntries(runId: string): Promise<CaptureEntry[]> {
    const entries: CaptureEntry[] = [];
    const capturesDir = this.storage.capturesDir(runId);

    try {
      const { readdir } = await import('node:fs/promises');
      const files = await readdir(capturesDir);

      for (const file of files) {
        if (!file.endsWith('.png')) continue;
        const filePath = join(capturesDir, file);
        const s = await stat(filePath);
        const parsed = parseFilename(file);
        entries.push({
          ...parsed,
          filename: file,
          byteSize: s.size,
          timestamp: s.mtime.toISOString(),
        });
      }
    } catch {
      // Empty captures dir
    }

    return entries;
  }
}

/** Build a deterministic filename from capture parameters */
function buildFilename(
  stateId: string,
  subStateId: string | undefined,
  viewport: ViewportSpec,
  theme: string | undefined,
  suffix?: string,
): string {
  const parts = [stateId.replace(/\./g, '_')];
  if (subStateId) parts.push(subStateId);
  parts.push(viewport);
  if (theme) parts.push(theme);
  if (suffix) parts.push(suffix);
  return `${parts.join('_')}.png`;
}

/** Parse a filename back to capture entry fields */
function parseFilename(filename: string): Omit<CaptureEntry, 'filename' | 'byteSize' | 'timestamp'> {
  const base = filename.replace(/\.png$/, '');
  const parts = base.split('_');
  // Minimal parsing — state ID is first part, viewport is recognizable
  return {
    stateId: parts[0] ?? 'unknown',
    viewport: (parts.find((p) => /^\d+x\d+$/.test(p) || ['mobile', 'tablet', 'desktop'].includes(p)) ?? 'desktop') as ViewportSpec,
    theme: parts.find((p) => ['light', 'dark'].includes(p)),
  };
}

export { StateRegistry } from './state/registry.js';
export { BrowserManager } from './capture/browser.js';
export { FilesystemStorage } from './storage/filesystem.js';
export { loadConfig } from './config/loader.js';
export type { FlipbookConfig } from './config/schema.js';
export type { StorageProvider } from './storage/index.js';
export type { IFlipbookApp } from './client/contract.js';
export * from './types.js';
