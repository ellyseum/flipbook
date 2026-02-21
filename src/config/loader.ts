import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { flipbookConfigSchema, type FlipbookConfig } from './schema.js';

const CONFIG_FILENAMES = [
  'flipbook.config.yaml',
  'flipbook.config.yml',
  'flipbook.config.json',
  '.flipbookrc.yaml',
  '.flipbookrc.yml',
  '.flipbookrc.json',
];

export async function loadConfig(configPath?: string): Promise<FlipbookConfig> {
  const resolvedPath = configPath
    ? resolve(configPath)
    : findConfig(process.cwd());

  if (!resolvedPath) {
    throw new Error(
      `No flipbook config found. Create one of: ${CONFIG_FILENAMES.join(', ')}`
    );
  }

  const raw = await readFile(resolvedPath, 'utf-8');
  const parsed = resolvedPath.endsWith('.json') ? JSON.parse(raw) : parseYaml(raw);
  return flipbookConfigSchema.parse(parsed);
}

function findConfig(dir: string): string | null {
  for (const name of CONFIG_FILENAMES) {
    const candidate = resolve(dir, name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export { type FlipbookConfig };
