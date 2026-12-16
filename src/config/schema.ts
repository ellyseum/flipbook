import { z } from 'zod';

const waitStrategySchema = z.union([
  z.literal('immediate'),
  z.literal('network-idle'),
  z.literal('animation-end'),
  z.number().int().positive(),
]);

const subStateSchema = z.object({
  id: z.string(),
  action: z.enum(['hover', 'click', 'focus', 'mousedown', 'custom']),
  selector: z.string(),
  captureTransition: z.boolean().optional(),
  transitionFps: z.number().int().min(1).max(60).optional(),
  captureClip: z.enum(['page', 'element']).optional(),
  captureMargin: z.number().int().min(0).optional(),
});

const stateSchema = z.object({
  id: z.string(),
  screen: z.string().optional(),
  group: z.string().optional(),
  tags: z.array(z.string()).optional(),
  waitStrategy: waitStrategySchema.optional(),
  subStates: z.array(subStateSchema).optional(),
  variables: z.record(z.string(), z.string()).optional(),
});

const presetSchema = z.object({
  viewports: z.array(z.string()),
  themes: z.array(z.string()).optional(),
});

export const flipbookConfigSchema = z.object({
  version: z.literal(1),
  app: z.object({
    url: z.string().url(),
    startCommand: z.string().optional(),
    registrationTimeout: z.number().int().positive().default(10000),
  }),
  capture: z.object({
    defaultViewport: z.string().default('mobile'),
    deviceScaleFactor: z.number().positive().default(2),
    defaultWaitStrategy: waitStrategySchema.default('immediate'),
    defaultClip: z.enum(['page', 'element']).default('page'),
    defaultMargin: z.number().int().min(0).default(16),
  }).prefault({}),
  themes: z.array(z.string()).default(['light']),
  states: z.array(stateSchema).default([]),
  presets: z.record(z.string(), presetSchema).default({}),
});

export type FlipbookConfig = z.infer<typeof flipbookConfigSchema>;
