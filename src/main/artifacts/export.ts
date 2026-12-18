import path from 'node:path';
import { strToU8, zipSync } from 'fflate';
import type { ArtifactExportOwner, ArtifactExportResult } from '../../shared/artifacts';
import type { ExportFile } from './store';

// Export of artifacts (078): user only, through the native save dialog. One file is written as `.md` with its text
// unchanged; anything else as one `.zip` that keeps the tree paths. Nothing here reads or changes the tree.

export interface SaveDialog {
  showSaveDialog(options: { defaultPath: string; filters: { name: string; extensions: string[] }[] }): Promise<{ canceled: boolean; filePath?: string }>;
}

export interface ExportDeps {
  dialog: SaveDialog;
  writeFile(file: string, data: Uint8Array): Promise<void>;
}

export type ExportPlan = { kind: 'md'; name: string; content: string } | { kind: 'zip'; name: string; files: ExportFile[] };

// A name the save dialog can propose on every platform: no path separators or characters a file system refuses.
export function safeFileName(name: string, fallback: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = name.replace(/[\u0000-\u001f\\/:*?"<>|]/g, '-').trim();
  const trimmed = cleaned.replace(/[. ]+$/, '');
  return trimmed === '' || /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(trimmed) ? fallback : trimmed;
}

export function zipBytes(files: readonly ExportFile[]): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[f.path] = strToU8(f.content);
  return zipSync(entries);
}

// Asks where to save and writes. Cancelling writes nothing. A failure of the write rejects with its reason.
export async function saveExport(deps: ExportDeps, plan: ExportPlan): Promise<ArtifactExportResult> {
  const filters = plan.kind === 'md' ? [{ name: 'Markdown', extensions: ['md'] }] : [{ name: 'Zip archive', extensions: ['zip'] }];
  const picked = await deps.dialog.showSaveDialog({ defaultPath: plan.name, filters });
  if (picked.canceled || picked.filePath === undefined || picked.filePath === '') return { status: 'cancelled' };
  const data = plan.kind === 'md' ? Buffer.from(plan.content, 'utf8') : zipBytes(plan.files);
  await deps.writeFile(picked.filePath, data);
  return { status: 'saved', name: path.basename(picked.filePath) };
}

// What a selection exports: one file → `.md` named like the file; a folder, several nodes or the whole view → `.zip`.
export function planOfSelection(files: readonly ExportFile[], refs: readonly string[] | null, ownerName: string): ExportPlan {
  const only = refs !== null && refs.length === 1 ? (refs[0] as string) : null;
  if (only !== null && !only.endsWith('/') && files.length === 1) {
    const file = files[0] as ExportFile;
    return { kind: 'md', name: safeFileName(file.path.slice(file.path.lastIndexOf('/') + 1), 'artifact.md'), content: file.content };
  }
  if (only !== null && only.endsWith('/') && only !== 'artifact:/') {
    const folder = only.slice(0, -1);
    return { kind: 'zip', name: `${safeFileName(folder.slice(folder.lastIndexOf('/') + 1), 'artifacts')}.zip`, files: [...files] };
  }
  return { kind: 'zip', name: zipNameOf(ownerName), files: [...files] };
}

export function zipNameOf(ownerName: string): string {
  return `artifacts-${safeFileName(ownerName, 'export')}.zip`;
}

// Runs one export at a time app-wide (078): a second one while the dialog is open is refused.
export function oneAtATime<A extends unknown[], R>(run: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  let running = false;
  return async (...args) => {
    if (running) throw new Error('Another export is already running.');
    running = true;
    try {
      return await run(...args);
    } finally {
      running = false;
    }
  };
}

export function parseOwner(value: unknown): ArtifactExportOwner {
  const o = value as { kind?: unknown; id?: unknown } | null;
  if (o === null || typeof o !== 'object' || (o.kind !== 'project' && o.kind !== 'workspace' && o.kind !== 'session') || typeof o.id !== 'string' || o.id === '') {
    throw new Error('An owner is required');
  }
  return { kind: o.kind, id: o.id };
}

// `undefined` (an omitted argument) and null both mean the whole view.
export function parseRefs(value: unknown): string[] | null {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value) || value.some((r) => typeof r !== 'string')) throw new Error('References are required');
  return value as string[];
}
