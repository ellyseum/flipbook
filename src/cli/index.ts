import { FlipbookEngine, loadConfig } from '../index.js';
import { startServer } from '../mcp/server.js';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

interface CliArgs {
  command: string;
  flags: Record<string, string | boolean>;
  positional: string[];
}

function parseArgs(argv: string[]): CliArgs {
  const args = argv.slice(2);
  const command = args[0] ?? 'help';
  const flags: Record<string, string | boolean> = {};
  const positional: string[] = [];

  for (let i = 1; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (next && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(arg);
    }
  }

  return { command, flags, positional };
}

export async function main(argv: string[] = process.argv): Promise<void> {
  const { command, flags, positional } = parseArgs(argv);

  switch (command) {
    case 'serve':
      await startServer(flags.config as string | undefined);
      break;

    case 'capture':
      await runCapture(flags);
      break;

    case 'list':
      await runList(flags);
      break;

    case 'diff':
      await runDiff(positional, flags);
      break;

    case 'init':
      await runInit();
      break;

    case 'help':
    default:
      printHelp();
      break;
  }
}

async function runCapture(flags: Record<string, string | boolean>): Promise<void> {
  const config = await loadConfig(flags.config as string | undefined);
  const engine = new FlipbookEngine(config);

  await engine.connect();
  const runId = await engine.startRun(flags.name as string | undefined);

  console.log(`Starting capture run: ${runId}`);

  try {
    if (flags.all) {
      const results = await engine.captureMatrix({
        includeSubStates: !!flags['sub-states'],
      });
      console.log(`Captured ${results.length} screenshots`);
    } else if (flags.group) {
      const states = engine.listStates({ group: flags.group as string });
      const results = await engine.captureMatrix({
        states: states.map((s) => s.id),
        includeSubStates: !!flags['sub-states'],
      });
      console.log(`Captured ${results.length} screenshots for group: ${flags.group}`);
    } else if (flags.state) {
      await engine.goTo(flags.state as string);
      const result = await engine.capture();
      console.log(`Captured: ${result.filename}`);
    } else {
      console.error('Specify --all, --group <name>, or --state <id>');
      process.exit(1);
    }

    const manifest = await engine.finishRun();
    if (flags.json) {
      console.log(JSON.stringify(manifest, null, 2));
    } else {
      console.log(`Run complete: ${manifest?.captures.length} captures`);
      console.log(`Storage: ${engine.storage.rootDir}`);
    }
  } finally {
    await engine.disconnect();
  }
}

async function runList(flags: Record<string, string | boolean>): Promise<void> {
  const config = await loadConfig(flags.config as string | undefined);
  const engine = new FlipbookEngine(config);

  // Try connecting for runtime state discovery
  try {
    await engine.connect();
  } catch {
    // Config-only listing is fine
  }

  const states = engine.listStates({
    group: flags.group as string | undefined,
    tag: flags.tag as string | undefined,
    screen: flags.screen as string | undefined,
  });

  if (flags.json) {
    console.log(JSON.stringify(states, null, 2));
  } else {
    for (const state of states) {
      const tags = state.tags?.length ? ` [${state.tags.join(', ')}]` : '';
      const subs = state.subStates?.length ? ` (${state.subStates.length} sub-states)` : '';
      console.log(`  ${state.id}${tags}${subs}`);
      if (state.subStates) {
        for (const sub of state.subStates) {
          const clipInfo = sub.captureClip === 'element'
            ? ` [clip: element +${sub.captureMargin ?? 16}px]`
            : '';
          console.log(`    .${sub.id} → ${sub.action} ${sub.selector}${clipInfo}`);
        }
      }
    }
    console.log(`\n${states.length} states`);
  }

  await engine.disconnect();
}

async function runDiff(positional: string[], flags: Record<string, string | boolean>): Promise<void> {
  const config = await loadConfig(flags.config as string | undefined);
  const engine = new FlipbookEngine(config);

  const baseline = positional[0] ?? 'baseline';
  const current = positional[1] ?? 'latest';

  let baselineId = baseline;
  let currentId = current;

  if (baseline === 'baseline') {
    const resolved = await engine.storage.getBaseline();
    if (!resolved) { console.error('No baseline set'); process.exit(1); }
    baselineId = resolved;
  }
  if (current === 'latest') {
    const resolved = await engine.storage.getLatest();
    if (!resolved) { console.error('No latest run'); process.exit(1); }
    currentId = resolved;
  }

  const result = await engine.diff(baselineId, currentId);

  if (flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Diff: ${result.baseline} vs ${result.current}`);
    console.log(`  Total: ${result.summary.total}`);
    console.log(`  Changed: ${result.summary.changed}`);
    console.log(`  Added: ${result.summary.added}`);
    console.log(`  Removed: ${result.summary.removed}`);

    if (result.pairs.some((p) => p.status !== 'unchanged')) {
      console.log('\nChanges:');
      for (const pair of result.pairs.filter((p) => p.status !== 'unchanged')) {
        console.log(`  [${pair.status}] ${pair.stateId} (${pair.viewport}) ${pair.diffPercent ? `${pair.diffPercent.toFixed(1)}%` : ''}`);
      }
    }
  }
}

async function runInit(): Promise<void> {
  const configPath = resolve(process.cwd(), 'flipbook.config.yaml');
  const template = `version: 1

app:
  url: "http://localhost:5173"
  # startCommand: "npm run dev"
  registrationTimeout: 10000

capture:
  defaultViewport: mobile
  deviceScaleFactor: 2
  defaultWaitStrategy: immediate
  defaultClip: page
  defaultMargin: 16

themes:
  - light
  - dark

states: []
  # - id: welcome.initial
  #   screen: welcome
  #   group: onboarding
  #   tags: [entry-point]
  #   subStates:
  #     - id: hover
  #       action: hover
  #       selector: ".cta-button"
  #       captureClip: element
  #       captureMargin: 24

presets:
  full-regression:
    viewports: [mobile, tablet, desktop]
    themes: [light, dark]
  mobile-quick:
    viewports: [mobile]
    themes: [light]
`;

  await writeFile(configPath, template);
  console.log(`Created ${configPath}`);
}

function printHelp(): void {
  console.log(`flipbook — LLM-driven UI state testing tool

Commands:
  serve                    Start MCP server (stdio, for Claude Code)
  capture --all            Capture all registered states
  capture --group <name>   Capture states in a group
  capture --state <id>     Capture a single state
  list [--json]            List registered states
  diff [baseline] [current] Compare two capture runs
  init                     Generate config template

Options:
  --config <path>          Config file path
  --json                   JSON output
  --sub-states             Include sub-state captures
  --name <name>            Name for the capture run
`);
}
