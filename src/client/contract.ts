import type {
  FlipbookState,
  FlipbookTransition,
  SubState,
  StateVars,
  TestMode,
} from '../types.js';

/**
 * IFlipbookApp — the contract apps implement to be testable by Flipbook.
 *
 * 2 required methods, 5 optional. Apps register this via registerFlipbook().
 * Flipbook discovers it at runtime through window.__flipbook__.
 */
export interface IFlipbookApp {
  /** What states exist in this app */
  getStates(): FlipbookState[];

  /** Navigate to a state with optional variables (sync values or promises) */
  goTo(stateId: string, vars?: StateVars): Promise<void>;

  /** Current state ID (if trackable) */
  currentState?(): string | null;

  /** State graph edges from a given state */
  getTransitions?(from: string): FlipbookTransition[];

  /** Switch visual theme */
  setTheme?(theme: string): Promise<void>;

  /** Element-level interactive sub-states for a state */
  getSubStates?(stateId: string): SubState[];

  /** Switch test mode (controls how variables resolve) */
  setMode?(mode: TestMode): void;
}

/** Augment the Window interface for TypeScript consumers */
declare global {
  interface Window {
    __flipbook__?: IFlipbookApp;
  }
}
