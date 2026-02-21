import { describe, it, expect } from 'vitest';
import { resolveViewport, expandClipRect } from './types.js';
import type { ClipRect, ViewportSize } from './types.js';

describe('resolveViewport', () => {
  it('resolves mobile preset', () => {
    expect(resolveViewport('mobile')).toEqual({ width: 375, height: 812 });
  });

  it('resolves tablet preset', () => {
    expect(resolveViewport('tablet')).toEqual({ width: 768, height: 1024 });
  });

  it('resolves desktop preset', () => {
    expect(resolveViewport('desktop')).toEqual({ width: 1440, height: 900 });
  });

  it('resolves custom WxH', () => {
    expect(resolveViewport('1920x1080')).toEqual({ width: 1920, height: 1080 });
  });

  it('throws on invalid spec', () => {
    expect(() => resolveViewport('invalid' as any)).toThrow('Invalid viewport spec');
  });
});

describe('expandClipRect', () => {
  const viewport: ViewportSize = { width: 1440, height: 900 };

  it('expands rect by margin', () => {
    const rect: ClipRect = { x: 100, y: 200, width: 50, height: 30 };
    const result = expandClipRect(rect, 16, viewport);
    expect(result).toEqual({ x: 84, y: 184, width: 82, height: 62 });
  });

  it('clamps to top-left viewport boundary', () => {
    const rect: ClipRect = { x: 5, y: 5, width: 50, height: 30 };
    const result = expandClipRect(rect, 16, viewport);
    expect(result.x).toBe(0);
    expect(result.y).toBe(0);
    expect(result.width).toBe(71); // 0 to 5+50+16 = 71
    expect(result.height).toBe(51); // 0 to 5+30+16 = 51
  });

  it('clamps to bottom-right viewport boundary', () => {
    const rect: ClipRect = { x: 1420, y: 880, width: 20, height: 20 };
    const result = expandClipRect(rect, 16, viewport);
    expect(result.x).toBe(1404);
    expect(result.y).toBe(864);
    expect(result.width).toBe(36); // 1404 to 1440 = 36
    expect(result.height).toBe(36); // 864 to 900 = 36
  });

  it('handles zero margin', () => {
    const rect: ClipRect = { x: 100, y: 200, width: 50, height: 30 };
    const result = expandClipRect(rect, 0, viewport);
    expect(result).toEqual(rect);
  });

  it('handles large margin that covers entire viewport', () => {
    const rect: ClipRect = { x: 100, y: 200, width: 50, height: 30 };
    const result = expandClipRect(rect, 9999, viewport);
    expect(result.x).toBe(0);
    expect(result.y).toBe(0);
    expect(result.width).toBe(1440);
    expect(result.height).toBe(900);
  });
});
