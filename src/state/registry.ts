import type { FlipbookState, FlipbookTransition } from '../types.js';
import type { FlipbookConfig } from '../config/schema.js';

/**
 * State registry — merges static config with runtime-discovered states.
 * Static config takes precedence for metadata overrides.
 */
export class StateRegistry {
  private states = new Map<string, FlipbookState>();
  private transitions = new Map<string, FlipbookTransition[]>();

  /** Load states from static config */
  loadFromConfig(config: FlipbookConfig): void {
    for (const state of config.states) {
      this.states.set(state.id, state);
    }
  }

  /** Merge runtime-discovered states (config takes precedence for shared keys) */
  mergeRuntime(runtimeStates: FlipbookState[]): void {
    for (const state of runtimeStates) {
      const existing = this.states.get(state.id);
      if (existing) {
        // Config wins for metadata, runtime fills gaps
        this.states.set(state.id, {
          ...state,
          ...existing,
          // Merge sub-states: config overrides by id, runtime adds new ones
          subStates: mergeSubStates(existing.subStates, state.subStates),
          // Merge tags: union
          tags: [...new Set([...(existing.tags ?? []), ...(state.tags ?? [])])],
        });
      } else {
        this.states.set(state.id, state);
      }
    }
  }

  /** Register transitions (from runtime or config) */
  addTransitions(transitions: FlipbookTransition[]): void {
    for (const t of transitions) {
      const existing = this.transitions.get(t.from) ?? [];
      existing.push(t);
      this.transitions.set(t.from, existing);
    }
  }

  getState(id: string): FlipbookState | undefined {
    return this.states.get(id);
  }

  getAllStates(): FlipbookState[] {
    return [...this.states.values()];
  }

  getTransitionsFrom(stateId: string): FlipbookTransition[] {
    return this.transitions.get(stateId) ?? [];
  }

  /** Filter states by group, tags, or screen */
  filterStates(opts: {
    group?: string;
    tag?: string;
    screen?: string;
  }): FlipbookState[] {
    return this.getAllStates().filter((s) => {
      if (opts.group && s.group !== opts.group) return false;
      if (opts.tag && !(s.tags ?? []).includes(opts.tag)) return false;
      if (opts.screen && s.screen !== opts.screen) return false;
      return true;
    });
  }

  get size(): number {
    return this.states.size;
  }

  clear(): void {
    this.states.clear();
    this.transitions.clear();
  }
}

function mergeSubStates(
  configSubs?: FlipbookState['subStates'],
  runtimeSubs?: FlipbookState['subStates'],
): FlipbookState['subStates'] {
  if (!configSubs && !runtimeSubs) return undefined;
  if (!runtimeSubs) return configSubs;
  if (!configSubs) return runtimeSubs;

  const merged = new Map(runtimeSubs.map((s) => [s.id, s]));
  for (const s of configSubs) {
    merged.set(s.id, { ...merged.get(s.id), ...s });
  }
  return [...merged.values()];
}
