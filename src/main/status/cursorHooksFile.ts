import fs from 'node:fs';
import path from 'node:path';
import { CursorHooksFileError, planCursorHooksAdd, planCursorHooksRemove, type CursorHooksPlan } from './cursorHooks';

// Reads and writes `<project directory>/.cursor/hooks.json` for Cursor status tracking (010 D1–D6). The planner is pure
// (cursorHooks.ts); this module does the file I/O and turns failures into the reasons the dialog shows.

export type CursorHooksOffer =
  | { kind: 'unchanged' }
  | { kind: 'plan'; path: string; plan: CursorHooksPlan }
  | { kind: 'error'; path: string; reason: string; line: number | null };

export function cursorHooksPath(directory: string): string {
  return path.join(directory, '.cursor', 'hooks.json');
}

// The consent offer for a directory: a diff preview when the file would change, or the error to show (D6).
export function offerCursorHooks(directory: string): CursorHooksOffer {
  const file = cursorHooksPath(directory);
  const read = readExisting(file);
  if (read.kind === 'error') return read;
  try {
    const plan = planCursorHooksAdd(read.text);
    return plan.kind === 'unchanged' ? { kind: 'unchanged' } : { kind: 'plan', path: file, plan };
  } catch (err) {
    if (err instanceof CursorHooksFileError) {
      return { kind: 'error', path: file, reason: err.message, line: err.line };
    }
    throw err;
  }
}

// Writes the planned file (D4). The write is atomic: a temporary file in the same folder, then a rename. Returns the
// error text the dialog shows (D6) instead of throwing, so the dialog stays open.
export function applyCursorHooks(directory: string): { ok: true } | { ok: false; message: string } {
  const file = cursorHooksPath(directory);
  const offer = offerCursorHooks(directory);
  if (offer.kind === 'error') return { ok: false, message: `Could not read ${file}. ${offer.reason}` };
  if (offer.kind === 'unchanged') return { ok: true };
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, offer.plan.text, 'utf8');
    fs.renameSync(tmp, file);
    return { ok: true };
  } catch (err) {
    safeUnlink(tmp);
    return { ok: false, message: `Could not write ${file}. ${describeFsError(err)} The file was not changed.` };
  }
}

type ExistingRead = { kind: 'ok'; text: string | null } | { kind: 'error'; path: string; reason: string; line: number | null };

function readExisting(file: string): ExistingRead {
  try {
    return { kind: 'ok', text: fs.readFileSync(file, 'utf8') };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return { kind: 'ok', text: null };
    return { kind: 'error', path: file, reason: describeFsError(err), line: null };
  }
}

function describeFsError(err: unknown): string {
  const code = (err as NodeJS.ErrnoException).code;
  if (code === 'EACCES' || code === 'EPERM') return 'Permission denied.';
  if (code === 'EROFS') return 'The file is read-only.';
  return 'The file could not be accessed.';
}

function safeUnlink(file: string): void {
  try {
    fs.unlinkSync(file);
  } catch {
    // The temporary file may not exist; nothing else to clean.
  }
}

// Removal of the app's entries (010 D11, 014 step 5). Only the app's own entries go; other entries stay.
export type CursorRemovalOffer =
  | { kind: 'none' }
  | { kind: 'plan'; path: string; plan: CursorHooksPlan }
  | { kind: 'error'; path: string; reason: string; line: number | null };

export function offerCursorRemoval(directory: string): CursorRemovalOffer {
  const file = cursorHooksPath(directory);
  const read = readExisting(file);
  if (read.kind === 'error') return read;
  if (read.text === null) return { kind: 'none' };
  try {
    const plan = planCursorHooksRemove(read.text);
    return plan === null ? { kind: 'none' } : { kind: 'plan', path: file, plan };
  } catch (err) {
    if (err instanceof CursorHooksFileError) return { kind: 'error', path: file, reason: err.message, line: err.line };
    throw err;
  }
}

// Writes the file without the app's entries. The write is atomic; a failure returns the message and changes nothing.
export function applyCursorRemoval(directory: string): { ok: true } | { ok: false; message: string } {
  const file = cursorHooksPath(directory);
  const offer = offerCursorRemoval(directory);
  if (offer.kind === 'error') return { ok: false, message: `Could not update ${file}. ${offer.reason} The file was not changed.` };
  if (offer.kind === 'none') return { ok: true };
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, offer.plan.text, 'utf8');
    fs.renameSync(tmp, file);
    return { ok: true };
  } catch (err) {
    safeUnlink(tmp);
    return { ok: false, message: `Could not update ${file}. ${describeFsError(err)} The file was not changed.` };
  }
}
