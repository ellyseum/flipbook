import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  readlink,
  symlink,
  unlink,
  stat,
} from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { StorageProvider } from './index.js';
import type { RunManifest } from '../types.js';

export class FilesystemStorage implements StorageProvider {
  readonly rootDir: string;

  constructor(baseDir: string = process.cwd()) {
    this.rootDir = resolve(baseDir, '.flipbook');
  }

  async createRun(name?: string): Promise<{ runId: string; dir: string }> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15);
    const runId = name ? `${timestamp}_${name}` : timestamp;
    const dir = this.runDir(runId);

    await mkdir(join(dir, 'captures'), { recursive: true });
    await mkdir(join(dir, 'transitions'), { recursive: true });

    return { runId, dir };
  }

  capturesDir(runId: string): string {
    return join(this.runDir(runId), 'captures');
  }

  transitionsDir(runId: string): string {
    return join(this.runDir(runId), 'transitions');
  }

  async saveManifest(runId: string, manifest: RunManifest): Promise<void> {
    const manifestPath = join(this.runDir(runId), 'manifest.json');
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2));
  }

  async loadManifest(runId: string): Promise<RunManifest> {
    const manifestPath = join(this.runDir(runId), 'manifest.json');
    const raw = await readFile(manifestPath, 'utf-8');
    return JSON.parse(raw) as RunManifest;
  }

  async listRuns(): Promise<string[]> {
    const runsDir = join(this.rootDir, 'runs');
    if (!existsSync(runsDir)) return [];

    const entries = await readdir(runsDir, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
      .sort()
      .reverse();
  }

  async setLatest(runId: string): Promise<void> {
    await this.setSymlink('latest', runId);
  }

  async setBaseline(runId: string): Promise<void> {
    await this.setSymlink('baseline', runId);
  }

  async getLatest(): Promise<string | null> {
    return this.readSymlink('latest');
  }

  async getBaseline(): Promise<string | null> {
    return this.readSymlink('baseline');
  }

  private runDir(runId: string): string {
    return join(this.rootDir, 'runs', runId);
  }

  private async setSymlink(name: string, runId: string): Promise<void> {
    const linkPath = join(this.rootDir, name);
    const target = join('runs', runId);

    if (existsSync(linkPath)) await unlink(linkPath);
    await symlink(target, linkPath);
  }

  private async readSymlink(name: string): Promise<string | null> {
    const linkPath = join(this.rootDir, name);
    try {
      const target = await readlink(linkPath);
      return target.replace(/^runs\//, '');
    } catch {
      return null;
    }
  }
}
