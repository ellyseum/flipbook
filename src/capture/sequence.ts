import type { Page } from 'playwright';
import type {
  TransitionCaptureOptions,
  TransitionCaptureResult,
  CaptureResult,
  ClipRect,
  ViewportSize,
} from '../types.js';
import { expandClipRect } from '../types.js';
import { writeFile } from 'node:fs/promises';

/**
 * Capture a rapid sequence of frames during a state transition.
 *
 * Starts the transition (via goTo), then captures screenshots at the
 * configured fps until the transition completes or maxFrames is reached.
 * Supports element-level clipping for sub-state transitions.
 */
export async function captureTransition(
  page: Page,
  outputDir: string,
  prefix: string,
  transitionFn: () => Promise<void>,
  opts: TransitionCaptureOptions = {},
): Promise<TransitionCaptureResult> {
  const fps = opts.fps ?? 10;
  const maxFrames = opts.maxFrames ?? 120;
  const interval = 1000 / fps;
  const frames: CaptureResult[] = [];
  const start = performance.now();
  let frameIndex = 0;
  let capturing = true;

  // Determine clip rect if element capture is requested
  let clipRect: { x: number; y: number; width: number; height: number } | undefined;
  if (opts.selector && opts.clip === 'element') {
    const viewport = page.viewportSize();
    if (!viewport) throw new Error('No viewport set on page');

    const rect = await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }, opts.selector);

    if (rect) {
      clipRect = expandClipRect(rect as ClipRect, opts.margin ?? 16, viewport as ViewportSize);
    }
  }

  // Start capturing frames in a loop
  const captureLoop = async () => {
    while (capturing && frameIndex < maxFrames) {
      const frameStart = performance.now();
      const filename = `${prefix}_frame${String(frameIndex).padStart(4, '0')}.png`;
      const framePath = `${outputDir}/${filename}`;

      const screenshotOpts: { type: 'png'; clip?: typeof clipRect } = { type: 'png' };
      if (clipRect) screenshotOpts.clip = clipRect;

      const buffer = await page.screenshot(screenshotOpts) as Buffer;
      await writeFile(framePath, buffer);

      frames.push({
        filename,
        path: framePath,
        stateId: prefix,
        viewport: opts.viewport ?? 'desktop',
        theme: opts.theme,
        byteSize: buffer.length,
        durationMs: performance.now() - frameStart,
      });

      frameIndex++;

      // Wait for next frame interval
      const elapsed = performance.now() - frameStart;
      const wait = Math.max(0, interval - elapsed);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    }
  };

  // Run capture loop and transition concurrently
  const [captureResult] = await Promise.allSettled([
    captureLoop(),
    transitionFn().then(() => {
      // Give a few extra frames after transition completes
      setTimeout(() => { capturing = false; }, interval * 3);
    }),
  ]);

  capturing = false;

  return {
    from: prefix.split('→')[0] ?? prefix,
    to: prefix.split('→')[1] ?? prefix,
    frames,
    totalDurationMs: performance.now() - start,
  };
}
