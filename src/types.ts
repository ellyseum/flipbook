/** Variable bag passed to state navigation — values or promises (async pipe style) */
export type StateVars = Record<string, unknown>;

/** Variable schema declaration — maps var names to type descriptions */
export type VariableSchema = Record<string, string>;

/** Viewport preset names or explicit WxH */
export type ViewportPreset = 'mobile' | 'tablet' | 'desktop';
export type ViewportSpec = ViewportPreset | `${number}x${number}`;

/** Wait strategy for render stability */
export type WaitStrategy = 'immediate' | 'network-idle' | 'animation-end' | number;

/** Test mode tiers */
export type TestMode = 'unit' | 'integration' | 'e2e';

/** Clip mode for element-level captures */
export type ClipMode = 'page' | 'element';

/** Viewport dimensions */
export interface ViewportSize {
  width: number;
  height: number;
}

/** Resolved viewport presets */
export const VIEWPORT_PRESETS: Record<ViewportPreset, ViewportSize> = {
  mobile: { width: 375, height: 812 },
  tablet: { width: 768, height: 1024 },
  desktop: { width: 1440, height: 900 },
};

/** Sub-state: element-level interactive micro-state */
export interface SubState {
  id: string;
  action: 'hover' | 'click' | 'focus' | 'mousedown' | 'custom';
  selector: string;
  captureTransition?: boolean;
  transitionFps?: number;
  /** Clip to element bounding box instead of full page */
  captureClip?: ClipMode;
  /** Margin around element when captureClip is 'element' (px, default 16) */
  captureMargin?: number;
}

/** A single state in the UI state machine */
export interface FlipbookState {
  id: string;
  screen?: string;
  group?: string;
  tags?: string[];
  variables?: VariableSchema;
  waitStrategy?: WaitStrategy;
  subStates?: SubState[];
}

/** A transition edge between two states */
export interface FlipbookTransition {
  from: string;
  to: string;
  trigger?: string;
  description?: string;
}

/** Capture metadata stored in manifests */
export interface CaptureEntry {
  stateId: string;
  subStateId?: string;
  viewport: ViewportSpec;
  theme?: string;
  timestamp: string;
  filename: string;
  byteSize: number;
  clip?: {
    mode: ClipMode;
    selector?: string;
    margin?: number;
  };
}

/** A capture run manifest */
export interface RunManifest {
  id: string;
  createdAt: string;
  mode: TestMode;
  captures: CaptureEntry[];
  totalDuration?: number;
}

/** Result from a single capture operation */
export interface CaptureResult {
  filename: string;
  path: string;
  stateId: string;
  subStateId?: string;
  viewport: ViewportSpec;
  theme?: string;
  byteSize: number;
  durationMs: number;
}

/** Result from a transition capture (multiple frames) */
export interface TransitionCaptureResult {
  from: string;
  to: string;
  frames: CaptureResult[];
  totalDurationMs: number;
}

/** Options for single-frame capture */
export interface CaptureOptions {
  viewport?: ViewportSpec;
  theme?: string;
  fullPage?: boolean;
  /** CSS selector to capture — clips to element bounding box */
  selector?: string;
  /** Clip mode: 'page' for full page, 'element' for element-level crop */
  clip?: ClipMode;
  /** Margin around element in pixels (default 16). Only used when clip is 'element' */
  margin?: number;
  /** CSS selectors to mask (fill with pink) for dynamic content */
  mask?: string[];
  waitStrategy?: WaitStrategy;
  deviceScaleFactor?: number;
}

/** Options for transition frame capture */
export interface TransitionCaptureOptions extends CaptureOptions {
  fps?: number;
  maxFrames?: number;
}

/** Flipbook engine status */
export interface FlipbookStatus {
  connected: boolean;
  appUrl?: string;
  mode: TestMode;
  stateCount: number;
  captureCount: number;
  storageLocation: string;
  currentRun?: string;
}

/** Diff result between two capture runs */
export interface DiffResult {
  baseline: string;
  current: string;
  pairs: DiffPair[];
  summary: {
    total: number;
    changed: number;
    added: number;
    removed: number;
  };
}

export interface DiffPair {
  stateId: string;
  viewport: ViewportSpec;
  theme?: string;
  baselineFile?: string;
  currentFile?: string;
  status: 'unchanged' | 'changed' | 'added' | 'removed';
  diffPercent?: number;
}

/** Bounding box with padding for element clips */
export interface ClipRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Resolve a viewport spec to actual dimensions */
export function resolveViewport(spec: ViewportSpec): ViewportSize {
  if (spec in VIEWPORT_PRESETS) {
    return VIEWPORT_PRESETS[spec as ViewportPreset];
  }
  const match = spec.match(/^(\d+)x(\d+)$/);
  if (!match) {
    throw new Error(`Invalid viewport spec: ${spec}. Use 'mobile', 'tablet', 'desktop', or 'WxH'.`);
  }
  return { width: parseInt(match[1], 10), height: parseInt(match[2], 10) };
}

/** Expand a bounding box by margin, clamping to viewport */
export function expandClipRect(
  rect: ClipRect,
  margin: number,
  viewport: ViewportSize,
): ClipRect {
  const x = Math.max(0, rect.x - margin);
  const y = Math.max(0, rect.y - margin);
  const right = Math.min(viewport.width, rect.x + rect.width + margin);
  const bottom = Math.min(viewport.height, rect.y + rect.height + margin);
  return {
    x,
    y,
    width: right - x,
    height: bottom - y,
  };
}
