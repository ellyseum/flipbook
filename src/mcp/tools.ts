import type { FlipbookEngine } from '../index.js';
import type { CaptureOptions, ViewportSpec, TestMode } from '../types.js';

/** MCP tool definitions for flipbook */
export const TOOLS = [
  {
    name: 'flipbook_list_states',
    description: 'List all registered UI states and their sub-states. Filterable by group, tag, or screen.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        group: { type: 'string', description: 'Filter by state group' },
        tag: { type: 'string', description: 'Filter by tag' },
        screen: { type: 'string', description: 'Filter by screen name' },
      },
    },
  },
  {
    name: 'flipbook_go_to',
    description: 'Navigate to a UI state with optional variables, theme, and viewport. Waits for render stability.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        stateId: { type: 'string', description: 'The state ID to navigate to' },
        variables: {
          type: 'object',
          description: 'Key-value variables to pass to the state',
        },
        theme: { type: 'string', description: 'Visual theme (e.g. light, dark)' },
        viewport: {
          type: 'string',
          description: 'Viewport: mobile, tablet, desktop, or WxH (e.g. 1920x1080)',
        },
      },
      required: ['stateId'],
    },
  },
  {
    name: 'flipbook_capture',
    description: 'Screenshot the current page state. Supports full-page, element selector capture, or element-level clip with margin.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        fullPage: { type: 'boolean', description: 'Capture full scrollable page (default: false)' },
        selector: { type: 'string', description: 'CSS selector to capture a specific element' },
        clip: {
          type: 'string',
          enum: ['page', 'element'],
          description: 'Clip mode: "page" for full page, "element" to crop to element bounding box + margin',
        },
        margin: {
          type: 'number',
          description: 'Margin in pixels around the element when clip is "element" (default: 16)',
        },
        mask: {
          type: 'array',
          items: { type: 'string' },
          description: 'CSS selectors to mask with pink overlay (for dynamic content)',
        },
        viewport: { type: 'string', description: 'Viewport override' },
        theme: { type: 'string', description: 'Theme override' },
        waitStrategy: {
          description: 'Wait strategy: "immediate", "network-idle", "animation-end", or milliseconds',
        },
      },
    },
  },
  {
    name: 'flipbook_capture_transition',
    description: 'Capture rapid-fire frames during a state-to-state transition. Produces numbered frame sequence.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        from: { type: 'string', description: 'Source state ID' },
        to: { type: 'string', description: 'Target state ID' },
        fps: { type: 'number', description: 'Frames per second (default: 10, max: 60)' },
        maxFrames: { type: 'number', description: 'Maximum frames to capture (default: 120)' },
        selector: { type: 'string', description: 'CSS selector to focus capture on a specific element' },
        clip: {
          type: 'string',
          enum: ['page', 'element'],
          description: 'Clip mode for transition frames',
        },
        margin: { type: 'number', description: 'Margin around element when clip is "element"' },
      },
      required: ['from', 'to'],
    },
  },
  {
    name: 'flipbook_capture_sub_state',
    description: 'Drive an element interaction (hover, click, focus, mousedown) and capture. Supports element-level clip to crop just the interacted element with margin.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        stateId: { type: 'string', description: 'Parent state ID' },
        subStateId: { type: 'string', description: 'Sub-state ID (e.g. hover, active, focus)' },
        clip: {
          type: 'string',
          enum: ['page', 'element'],
          description: 'Clip mode: "element" to crop to the interacted element + margin (default from sub-state definition or config)',
        },
        margin: {
          type: 'number',
          description: 'Margin in pixels around the element (default: from sub-state definition or config default)',
        },
        viewport: { type: 'string', description: 'Viewport override' },
        theme: { type: 'string', description: 'Theme override' },
      },
      required: ['stateId', 'subStateId'],
    },
  },
  {
    name: 'flipbook_capture_matrix',
    description: 'Batch capture: all combinations of states × viewports × themes. Optionally include sub-states.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        states: {
          type: 'array',
          items: { type: 'string' },
          description: 'State IDs to capture (default: all)',
        },
        viewports: {
          type: 'array',
          items: { type: 'string' },
          description: 'Viewports (default: config default)',
        },
        themes: {
          type: 'array',
          items: { type: 'string' },
          description: 'Themes (default: config themes)',
        },
        includeSubStates: {
          type: 'boolean',
          description: 'Also capture all sub-states for each state (default: false)',
        },
        preset: { type: 'string', description: 'Use a named preset from config (overrides viewports/themes)' },
        clip: {
          type: 'string',
          enum: ['page', 'element'],
          description: 'Default clip mode for sub-state captures in the matrix',
        },
        margin: { type: 'number', description: 'Default margin for element clips' },
      },
    },
  },
  {
    name: 'flipbook_get_transitions',
    description: 'Query the state graph: what transitions exist from a given state.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        stateId: { type: 'string', description: 'State ID to query transitions from' },
      },
      required: ['stateId'],
    },
  },
  {
    name: 'flipbook_set_mode',
    description: 'Switch test mode: unit (mocked, no browser), integration (mocked, browser), or e2e (real APIs).',
    inputSchema: {
      type: 'object' as const,
      properties: {
        mode: {
          type: 'string',
          enum: ['unit', 'integration', 'e2e'],
          description: 'Test mode to switch to',
        },
      },
      required: ['mode'],
    },
  },
  {
    name: 'flipbook_status',
    description: 'Get Flipbook connection status, capture count, storage location, and current test mode.',
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'flipbook_diff',
    description: 'Compare two capture runs. Returns pixel diff percentage for each capture pair. NOT visual evaluation — just raw diff.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        baseline: { type: 'string', description: 'Baseline run ID (or "baseline" for symlink)' },
        current: { type: 'string', description: 'Current run ID (or "latest" for symlink)' },
      },
      required: ['baseline', 'current'],
    },
  },
];

/** Text helper for MCP responses */
function text(msg: string) {
  return { content: [{ type: 'text' as const, text: msg }] };
}

function json(data: unknown) {
  return text(JSON.stringify(data, null, 2));
}

function error(msg: string) {
  return { isError: true as const, ...text(msg) };
}

/** Handle a tool call and return the MCP response */
export async function handleToolCall(
  engine: FlipbookEngine,
  name: string,
  args: Record<string, unknown>,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
  try {
    switch (name) {
      case 'flipbook_list_states': {
        const states = engine.listStates({
          group: args.group as string | undefined,
          tag: args.tag as string | undefined,
          screen: args.screen as string | undefined,
        });
        return json(states.map((s) => ({
          id: s.id,
          screen: s.screen,
          group: s.group,
          tags: s.tags,
          variables: s.variables,
          subStates: s.subStates?.map((sub) => ({
            id: sub.id,
            action: sub.action,
            selector: sub.selector,
            captureClip: sub.captureClip,
            captureMargin: sub.captureMargin,
          })),
        })));
      }

      case 'flipbook_go_to': {
        const stateId = args.stateId as string;
        if (args.viewport) {
          await engine.setViewport(args.viewport as ViewportSpec);
        }
        await engine.goTo(stateId, args.variables as Record<string, unknown>, args.theme as string);
        return text(`Navigated to state: ${stateId}`);
      }

      case 'flipbook_capture': {
        const opts: CaptureOptions = {};
        if (args.fullPage !== undefined) opts.fullPage = args.fullPage as boolean;
        if (args.selector) opts.selector = args.selector as string;
        if (args.clip) opts.clip = args.clip as CaptureOptions['clip'];
        if (args.margin !== undefined) opts.margin = args.margin as number;
        if (args.mask) opts.mask = args.mask as string[];
        if (args.viewport) opts.viewport = args.viewport as ViewportSpec;
        if (args.theme) opts.theme = args.theme as string;
        if (args.waitStrategy !== undefined) opts.waitStrategy = args.waitStrategy as CaptureOptions['waitStrategy'];

        const result = await engine.capture(opts);
        return json(result);
      }

      case 'flipbook_capture_transition': {
        const result = await engine.captureStateTransition(
          args.from as string,
          args.to as string,
          {
            fps: args.fps as number | undefined,
            maxFrames: args.maxFrames as number | undefined,
            selector: args.selector as string | undefined,
            clip: args.clip as CaptureOptions['clip'],
            margin: args.margin as number | undefined,
          },
        );
        return json({
          from: result.from,
          to: result.to,
          frameCount: result.frames.length,
          totalDurationMs: result.totalDurationMs,
          frames: result.frames.map((f) => f.filename),
        });
      }

      case 'flipbook_capture_sub_state': {
        const result = await engine.captureSubState(
          args.stateId as string,
          args.subStateId as string,
          {
            clip: args.clip as CaptureOptions['clip'],
            margin: args.margin as number | undefined,
            viewport: args.viewport as ViewportSpec | undefined,
            theme: args.theme as string | undefined,
          },
        );

        if ('frames' in result) {
          return json({
            stateId: args.stateId,
            subStateId: args.subStateId,
            type: 'transition',
            frameCount: result.frames.length,
            totalDurationMs: result.totalDurationMs,
            frames: result.frames.map((f) => f.filename),
          });
        }

        return json(result);
      }

      case 'flipbook_capture_matrix': {
        // Resolve preset if specified
        let viewports = args.viewports as ViewportSpec[] | undefined;
        let themes = args.themes as string[] | undefined;

        if (args.preset) {
          const status = engine.status();
          // Presets are in config — engine doesn't expose them directly,
          // so we pass through from args
        }

        const results = await engine.captureMatrix({
          states: args.states as string[] | undefined,
          viewports,
          themes,
          includeSubStates: args.includeSubStates as boolean | undefined,
          clip: args.clip as CaptureOptions['clip'],
          margin: args.margin as number | undefined,
        });

        return json({
          totalCaptures: results.length,
          captures: results.map((r) => ({
            stateId: r.stateId,
            subStateId: r.subStateId,
            viewport: r.viewport,
            theme: r.theme,
            filename: r.filename,
          })),
        });
      }

      case 'flipbook_get_transitions': {
        const transitions = engine.getTransitions(args.stateId as string);
        return json(transitions);
      }

      case 'flipbook_set_mode': {
        await engine.setMode(args.mode as TestMode);
        return text(`Test mode set to: ${args.mode}`);
      }

      case 'flipbook_status': {
        return json(engine.status());
      }

      case 'flipbook_diff': {
        let baseline = args.baseline as string;
        let current = args.current as string;

        // Resolve symlink names
        if (baseline === 'baseline') {
          const resolved = await engine.storage.getBaseline();
          if (!resolved) return error('No baseline run set');
          baseline = resolved;
        }
        if (current === 'latest') {
          const resolved = await engine.storage.getLatest();
          if (!resolved) return error('No latest run found');
          current = resolved;
        }

        const result = await engine.diff(baseline, current);
        return json(result);
      }

      default:
        return error(`Unknown tool: ${name}`);
    }
  } catch (err: unknown) {
    return error(err instanceof Error ? err.message : String(err));
  }
}
