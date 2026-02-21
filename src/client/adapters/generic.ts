import type { IFlipbookApp } from '../contract.js';
import type { FlipbookState, FlipbookTransition, SubState, StateVars, TestMode } from '../../types.js';

export interface GenericAdapterConfig {
  /** Map state IDs to URL paths (e.g. { 'welcome.slide1': '/welcome#slide1' }) */
  routes: Record<string, string>;
  /** Map state IDs to CSS classes to toggle on <body> or root element */
  cssClasses?: Record<string, string[]>;
  /** Root element selector for CSS class toggling (default: 'body') */
  rootSelector?: string;
  /** State definitions with metadata */
  states: FlipbookState[];
  /** State transitions */
  transitions?: FlipbookTransition[];
  /** Theme CSS class map (e.g. { dark: 'theme-dark', light: 'theme-light' }) */
  themeClasses?: Record<string, string>;
}

/**
 * Generic adapter for URL-routed apps with CSS class state toggling.
 *
 * Designed for static wireframes (like VC onboarding) where each state
 * is a URL + optional CSS class combination.
 */
export function createGenericAdapter(config: GenericAdapterConfig): IFlipbookApp {
  let currentStateId: string | null = null;
  const rootSelector = config.rootSelector ?? 'body';

  return {
    getStates() {
      return config.states;
    },

    async goTo(stateId: string, vars?: StateVars) {
      const route = config.routes[stateId];
      if (!route) throw new Error(`No route for state: ${stateId}`);

      // Navigate if URL differs
      if (window.location.pathname + window.location.hash !== route) {
        window.location.href = route;
        // Wait for navigation
        await new Promise<void>((resolve) => {
          const check = () => {
            if (window.location.pathname + window.location.hash === route) {
              resolve();
            } else {
              requestAnimationFrame(check);
            }
          };
          requestAnimationFrame(check);
        });
      }

      // Apply CSS classes
      const root = document.querySelector(rootSelector);
      if (root && config.cssClasses) {
        // Remove all known state classes
        for (const classes of Object.values(config.cssClasses)) {
          root.classList.remove(...classes);
        }
        // Add classes for this state
        const classes = config.cssClasses[stateId];
        if (classes) root.classList.add(...classes);
      }

      // Apply variables as data attributes on root
      if (vars) {
        const root = document.querySelector(rootSelector);
        if (root) {
          for (const [key, value] of Object.entries(vars)) {
            const resolved = value instanceof Promise ? await value : value;
            (root as HTMLElement).dataset[key] = String(resolved);
          }
        }
      }

      currentStateId = stateId;
    },

    currentState() {
      return currentStateId;
    },

    getTransitions(from: string) {
      return (config.transitions ?? []).filter((t) => t.from === from);
    },

    async setTheme(theme: string) {
      if (!config.themeClasses) return;
      const root = document.querySelector(rootSelector);
      if (!root) return;

      // Remove all theme classes
      for (const classes of Object.values(config.themeClasses)) {
        root.classList.remove(classes);
      }
      // Add requested theme
      const cls = config.themeClasses[theme];
      if (cls) root.classList.add(cls);
    },

    getSubStates(stateId: string) {
      const state = config.states.find((s) => s.id === stateId);
      return state?.subStates ?? [];
    },
  };
}
