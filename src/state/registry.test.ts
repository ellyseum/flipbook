import { describe, it, expect, beforeEach } from 'vitest';
import { StateRegistry } from './registry.js';
import type { FlipbookState, FlipbookTransition } from '../types.js';
import type { FlipbookConfig } from '../config/schema.js';

function makeConfig(states: FlipbookState[]): FlipbookConfig {
  return {
    version: 1,
    app: { url: 'http://localhost:5173', registrationTimeout: 10000 },
    capture: {
      defaultViewport: 'mobile',
      deviceScaleFactor: 2,
      defaultWaitStrategy: 'immediate',
      defaultClip: 'page',
      defaultMargin: 16,
    },
    themes: ['light'],
    states,
    presets: {},
  };
}

describe('StateRegistry', () => {
  let registry: StateRegistry;

  beforeEach(() => {
    registry = new StateRegistry();
  });

  it('loads states from config', () => {
    registry.loadFromConfig(makeConfig([
      { id: 'welcome', screen: 'welcome', group: 'onboarding' },
      { id: 'login', screen: 'login', group: 'auth' },
    ]));
    expect(registry.size).toBe(2);
    expect(registry.getState('welcome')).toBeDefined();
  });

  it('merges runtime states (config takes precedence)', () => {
    registry.loadFromConfig(makeConfig([
      { id: 'welcome', screen: 'welcome', group: 'onboarding', tags: ['entry'] },
    ]));
    registry.mergeRuntime([
      { id: 'welcome', screen: 'welcome-override', group: 'runtime-group', tags: ['runtime-tag'] },
      { id: 'new-state', screen: 'dynamic' },
    ]);

    expect(registry.size).toBe(2);
    const welcome = registry.getState('welcome')!;
    // Config wins for group
    expect(welcome.group).toBe('onboarding');
    // Tags are unioned
    expect(welcome.tags).toContain('entry');
    expect(welcome.tags).toContain('runtime-tag');
    // New runtime state is added
    expect(registry.getState('new-state')).toBeDefined();
  });

  it('merges sub-states (config overrides by id)', () => {
    registry.loadFromConfig(makeConfig([
      {
        id: 'button',
        subStates: [
          { id: 'hover', action: 'hover', selector: '.btn', captureClip: 'element', captureMargin: 24 },
        ],
      },
    ]));
    registry.mergeRuntime([
      {
        id: 'button',
        subStates: [
          { id: 'hover', action: 'hover', selector: '.btn-runtime', captureMargin: 8 },
          { id: 'focus', action: 'focus', selector: '.btn' },
        ],
      },
    ]);

    const state = registry.getState('button')!;
    expect(state.subStates).toHaveLength(2);
    const hover = state.subStates!.find((s) => s.id === 'hover')!;
    // Config wins
    expect(hover.captureClip).toBe('element');
    expect(hover.captureMargin).toBe(24);
    // Runtime-only sub-state is kept
    expect(state.subStates!.find((s) => s.id === 'focus')).toBeDefined();
  });

  it('filters by group', () => {
    registry.loadFromConfig(makeConfig([
      { id: 'a', group: 'onboarding' },
      { id: 'b', group: 'auth' },
      { id: 'c', group: 'onboarding' },
    ]));
    const filtered = registry.filterStates({ group: 'onboarding' });
    expect(filtered).toHaveLength(2);
    expect(filtered.map((s) => s.id)).toEqual(['a', 'c']);
  });

  it('filters by tag', () => {
    registry.loadFromConfig(makeConfig([
      { id: 'a', tags: ['form', 'entry'] },
      { id: 'b', tags: ['form'] },
      { id: 'c', tags: ['entry'] },
    ]));
    const filtered = registry.filterStates({ tag: 'entry' });
    expect(filtered).toHaveLength(2);
  });

  it('filters by screen', () => {
    registry.loadFromConfig(makeConfig([
      { id: 'a', screen: 'welcome' },
      { id: 'b', screen: 'login' },
    ]));
    const filtered = registry.filterStates({ screen: 'welcome' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('a');
  });

  it('tracks transitions', () => {
    registry.addTransitions([
      { from: 'welcome', to: 'login', trigger: 'click' },
      { from: 'welcome', to: 'register' },
      { from: 'login', to: 'dashboard' },
    ]);
    expect(registry.getTransitionsFrom('welcome')).toHaveLength(2);
    expect(registry.getTransitionsFrom('login')).toHaveLength(1);
    expect(registry.getTransitionsFrom('dashboard')).toHaveLength(0);
  });
});
