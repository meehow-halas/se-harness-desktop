import { useSyncExternalStore } from 'react';
import type { ArtifactExportResult } from '../../shared/artifacts';
import { reasonOf } from '../projects/reasonOf';

// One export runs at a time app-wide (078 D5a). The key says which control started it, so only that control shows
// "Exporting…"; the others wait. The native save dialog is part of the run: it ends when the dialog closes.
let running: string | null = null;
const listeners = new Set<() => void>();
const setRunning = (key: string | null): void => {
  running = key;
  listeners.forEach((l) => l());
};

export function useExportRunning(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => running,
    () => null,
  );
}

export type ExportOutcome = ArtifactExportResult | { status: 'failed'; reason: string } | { status: 'busy' };

export async function runExport(key: string, run: () => Promise<ArtifactExportResult>): Promise<ExportOutcome> {
  if (running !== null) return { status: 'busy' };
  setRunning(key);
  try {
    return await run();
  } catch (err) {
    return { status: 'failed', reason: reasonOf(err) };
  } finally {
    setRunning(null);
  }
}
