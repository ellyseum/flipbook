import type { Page } from 'playwright';
import type {
  CaptureOptions,
  CaptureResult,
  ClipRect,
  ViewportSize,
} from '../types.js';
import { resolveViewport, expandClipRect } from '../types.js';
import { waitForStability } from './stability.js';

/**
 * Capture a single screenshot of the current page state.
 *
 * Supports three capture modes:
 * 1. Full page — default, captures entire viewport
 * 2. Selector + page clip — captures full page but masks/highlights element
 * 3. Selector + element clip — crops to element bounding box + margin
 */
export async function captureScreenshot(
  page: Page,
  outputPath: string,
  stateId: string,
  opts: CaptureOptions = {},
): Promise<CaptureResult> {
  const start = performance.now();

  // Apply wait strategy
  await waitForStability(page, opts.waitStrategy ?? 'immediate');

  // Mask dynamic content by overlaying pink rectangles
  if (opts.mask?.length) {
    await applyMasks(page, opts.mask);
  }

  let buffer: Buffer;

  if (opts.selector && opts.clip === 'element') {
    // Element-level clip: crop to element bounding box + margin
    buffer = await captureElement(page, opts.selector, opts.margin ?? 16);
  } else if (opts.selector && opts.clip !== 'element') {
    // Selector without element clip — use Playwright's element screenshot
    const el = page.locator(opts.selector).first();
    buffer = await el.screenshot({ type: 'png' }) as Buffer;
  } else {
    // Full page capture
    buffer = await page.screenshot({
      type: 'png',
      fullPage: opts.fullPage ?? false,
    }) as Buffer;
  }

  // Clean up masks
  if (opts.mask?.length) {
    await removeMasks(page);
  }

  const { writeFile } = await import('node:fs/promises');
  await writeFile(outputPath, buffer);

  const durationMs = performance.now() - start;
  return {
    filename: outputPath.split('/').pop()!,
    path: outputPath,
    stateId,
    viewport: opts.viewport ?? 'desktop',
    theme: opts.theme,
    byteSize: buffer.length,
    durationMs,
  };
}

/**
 * Capture an element with margin.
 *
 * Gets the element's bounding box via page.evaluate, expands it by margin,
 * clamps to viewport bounds, and takes a clipped screenshot.
 */
async function captureElement(
  page: Page,
  selector: string,
  margin: number,
): Promise<Buffer> {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('No viewport set on page');

  const rect = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, selector);

  if (!rect) {
    throw new Error(`Element not found: ${selector}`);
  }

  const clip = expandClipRect(rect as ClipRect, margin, viewport as ViewportSize);

  return await page.screenshot({
    type: 'png',
    clip,
  }) as Buffer;
}

async function applyMasks(page: Page, selectors: string[]): Promise<void> {
  await page.evaluate((sels) => {
    for (const sel of sels) {
      const els = document.querySelectorAll(sel);
      els.forEach((el) => {
        const overlay = document.createElement('div');
        overlay.className = '__flipbook_mask__';
        overlay.style.cssText = `
          position: absolute;
          background: #FF69B4;
          pointer-events: none;
          z-index: 999999;
        `;
        const rect = el.getBoundingClientRect();
        overlay.style.left = `${rect.left + window.scrollX}px`;
        overlay.style.top = `${rect.top + window.scrollY}px`;
        overlay.style.width = `${rect.width}px`;
        overlay.style.height = `${rect.height}px`;
        document.body.appendChild(overlay);
      });
    }
  }, selectors);
}

async function removeMasks(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelectorAll('.__flipbook_mask__').forEach((el) => el.remove());
  });
}
