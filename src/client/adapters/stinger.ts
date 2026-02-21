import type { IFlipbookApp } from '../contract.js';
import type { FlipbookState, FlipbookTransition, SubState, StateVars, TestMode } from '../../types.js';

/**
 * Honeybee Stinger adapter.
 *
 * Stinger uses JSONL render commands and HiveRender for UI.
 * This adapter bridges Stinger's render engine to Flipbook's state model.
 *
 * Expects window.__stinger__ to be available (Stinger's own global).
 */
export interface StingerBridge {
  /** Apply a JSONL render command */
  apply(jsonl: string): Promise<void>;
  /** Get current render state */
  getState(): Record<string, unknown>;
  /** Reset render state */
  reset(): Promise<void>;
  /** List available archetypes */
  listArchetypes(): string[];
}

export interface StingerAdapterConfig {
  /** Map Flipbook state IDs to JSONL render commands */
  stateCommands: Record<string, string>;
  /** State definitions */
  states: FlipbookState[];
  /** State transitions */
  transitions?: FlipbookTransition[];
}

export function createStingerAdapter(config: StingerAdapterConfig): IFlipbookApp {
  let currentStateId: string | null = null;

  function getBridge(): StingerBridge {
    const bridge = (window as Window & { __stinger__?: StingerBridge }).__stinger__;
    if (!bridge) throw new Error('Stinger bridge not found. Is Stinger loaded?');
    return bridge;
  }

  return {
    getStates() {
      return config.states;
    },

    async goTo(stateId: string, vars?: StateVars) {
      const command = config.stateCommands[stateId];
      if (!command) throw new Error(`No JSONL command for state: ${stateId}`);

      const bridge = getBridge();

      // Reset before applying new state
      await bridge.reset();

      // If variables provided, interpolate into command
      let resolvedCommand = command;
      if (vars) {
        for (const [key, value] of Object.entries(vars)) {
          const resolved = value instanceof Promise ? await value : value;
          resolvedCommand = resolvedCommand.replace(
            new RegExp(`\\$\\{${key}\\}`, 'g'),
            JSON.stringify(resolved),
          );
        }
      }

      await bridge.apply(resolvedCommand);
      currentStateId = stateId;
    },

    currentState() {
      return currentStateId;
    },

    getTransitions(from: string) {
      return (config.transitions ?? []).filter((t) => t.from === from);
    },

    getSubStates(stateId: string) {
      const state = config.states.find((s) => s.id === stateId);
      return state?.subStates ?? [];
    },
  };
}
