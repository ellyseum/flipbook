import type { Page } from 'playwright';
import type { WaitStrategy } from '../types.js';

/**
 * Wait for render stability based on the configured strategy.
 */
export async function waitForStability(
  page: Page,
  strategy: WaitStrategy,
): Promise<void> {
  if (typeof strategy === 'number') {
    await page.waitForTimeout(strategy);
    return;
  }

  switch (strategy) {
    case 'immediate':
      // Double rAF flush — ensures paint is committed
      await page.evaluate(() =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        )
      );
      break;

    case 'network-idle':
      await page.waitForLoadState('networkidle');
      break;

    case 'animation-end':
      await page.evaluate(() =>
        new Promise<void>((resolve) => {
          const animations = document.getAnimations();
          if (animations.length === 0) {
            resolve();
            return;
          }
          Promise.all(animations.map((a) => a.finished)).then(() => resolve());
        })
      );
      break;
  }
}
