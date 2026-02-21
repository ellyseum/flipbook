import type { IFlipbookApp } from './contract.js';

/**
 * Register a Flipbook app implementation on the window.
 * Call this from your app's entry point.
 *
 * @example
 * ```ts
 * import { registerFlipbook } from '@ellyseum/flipbook/client';
 *
 * registerFlipbook({
 *   getStates: () => [...],
 *   goTo: async (id, vars) => { ... },
 * });
 * ```
 */
export function registerFlipbook(app: IFlipbookApp): void {
  if (typeof window === 'undefined') {
    throw new Error('registerFlipbook() must be called in a browser environment');
  }
  (window as Window).__flipbook__ = app;
}

export type { IFlipbookApp } from './contract.js';
