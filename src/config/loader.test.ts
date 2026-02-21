import { describe, it, expect } from 'vitest';
import { flipbookConfigSchema } from './schema.js';

describe('flipbookConfigSchema', () => {
  it('parses minimal valid config', () => {
    const result = flipbookConfigSchema.parse({
      version: 1,
      app: { url: 'http://localhost:5173' },
    });
    expect(result.version).toBe(1);
    expect(result.app.url).toBe('http://localhost:5173');
    expect(result.app.registrationTimeout).toBe(10000);
    expect(result.capture.defaultViewport).toBe('mobile');
    expect(result.capture.deviceScaleFactor).toBe(2);
    expect(result.capture.defaultWaitStrategy).toBe('immediate');
    expect(result.capture.defaultClip).toBe('page');
    expect(result.capture.defaultMargin).toBe(16);
    expect(result.themes).toEqual(['light']);
    expect(result.states).toEqual([]);
    expect(result.presets).toEqual({});
  });

  it('parses full config with states and sub-states', () => {
    const result = flipbookConfigSchema.parse({
      version: 1,
      app: {
        url: 'http://localhost:5173',
        startCommand: 'npm run dev',
        registrationTimeout: 5000,
      },
      capture: {
        defaultViewport: 'desktop',
        deviceScaleFactor: 1,
        defaultWaitStrategy: 200,
        defaultClip: 'element',
        defaultMargin: 24,
      },
      themes: ['light', 'dark'],
      states: [
        {
          id: 'welcome.slide1',
          screen: 'welcome',
          group: 'onboarding',
          tags: ['entry-point'],
          waitStrategy: 'network-idle',
          subStates: [
            {
              id: 'hover',
              action: 'hover',
              selector: '.cta-button',
              captureClip: 'element',
              captureMargin: 16,
            },
            {
              id: 'focus',
              action: 'focus',
              selector: '.cta-button',
              captureTransition: true,
              transitionFps: 30,
            },
          ],
        },
      ],
      presets: {
        'full-regression': {
          viewports: ['mobile', 'tablet', 'desktop'],
          themes: ['light', 'dark'],
        },
      },
    });

    expect(result.capture.defaultClip).toBe('element');
    expect(result.capture.defaultMargin).toBe(24);
    expect(result.states).toHaveLength(1);
    expect(result.states[0].subStates).toHaveLength(2);
    expect(result.states[0].subStates![0].captureClip).toBe('element');
    expect(result.states[0].subStates![0].captureMargin).toBe(16);
  });

  it('rejects invalid version', () => {
    expect(() =>
      flipbookConfigSchema.parse({
        version: 2,
        app: { url: 'http://localhost:5173' },
      })
    ).toThrow();
  });

  it('rejects invalid URL', () => {
    expect(() =>
      flipbookConfigSchema.parse({
        version: 1,
        app: { url: 'not-a-url' },
      })
    ).toThrow();
  });

  it('rejects invalid sub-state action', () => {
    expect(() =>
      flipbookConfigSchema.parse({
        version: 1,
        app: { url: 'http://localhost:5173' },
        states: [{
          id: 'test',
          subStates: [{
            id: 'bad',
            action: 'invalid-action',
            selector: '.btn',
          }],
        }],
      })
    ).toThrow();
  });

  it('rejects negative captureMargin', () => {
    expect(() =>
      flipbookConfigSchema.parse({
        version: 1,
        app: { url: 'http://localhost:5173' },
        states: [{
          id: 'test',
          subStates: [{
            id: 'hover',
            action: 'hover',
            selector: '.btn',
            captureMargin: -5,
          }],
        }],
      })
    ).toThrow();
  });
});
