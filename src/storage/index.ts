import type { RunManifest, CaptureEntry } from '../types.js';

export interface StorageProvider {
  /** Create a new capture run, return its directory path */
  createRun(name?: string): Promise<{ runId: string; dir: string }>;

  /** Get the captures directory for a run */
  capturesDir(runId: string): string;

  /** Get the transitions directory for a run */
  transitionsDir(runId: string): string;

  /** Save a manifest for a completed run */
  saveManifest(runId: string, manifest: RunManifest): Promise<void>;

  /** Load a manifest by run ID */
  loadManifest(runId: string): Promise<RunManifest>;

  /** List all run IDs, most recent first */
  listRuns(): Promise<string[]>;

  /** Update the 'latest' symlink */
  setLatest(runId: string): Promise<void>;

  /** Update the 'baseline' symlink */
  setBaseline(runId: string): Promise<void>;

  /** Get the run ID pointed to by 'latest' */
  getLatest(): Promise<string | null>;

  /** Get the run ID pointed to by 'baseline' */
  getBaseline(): Promise<string | null>;

  /** Root storage directory */
  readonly rootDir: string;
}
