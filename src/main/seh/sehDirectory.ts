import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

// What a seh directory is (110): the rule of `locate` in `.seh/scripts/config.cjs`. File system only, so that the git
// runner can ask it.

export const REGISTRY = 'seh.workspace.json';

type Json = Record<string, unknown>;
export const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);

// A JSON file as last read. `missing` is the answer only for a file that does not exist.
export type JsonFile = { state: 'missing' } | { state: 'ok'; value: unknown } | { state: 'error'; reason: string };

const cache = new Map<string, { mark: string; file: JsonFile }>();

// Read again only when the time, size, mode or inode of the file changed. A rewrite of the same size within the
// resolution of the file time would be missed.
export async function readJsonFile(file: string): Promise<JsonFile> {
  let mark: string;
  try {
    const st = await stat(file);
    mark = `${st.mtimeMs}:${st.size}:${st.mode}:${st.ino}`;
  } catch (err) {
    cache.delete(file);
    const code = (err as NodeJS.ErrnoException).code;
    return code === 'ENOENT' || code === 'ENOTDIR' ? { state: 'missing' } : { state: 'error', reason: 'cannot be read.' };
  }
  const known = cache.get(file);
  if (known?.mark === mark) return known.file;
  let read: JsonFile;
  try {
    const text = await readFile(file, 'utf8');
    try {
      read = { state: 'ok', value: JSON.parse(text) as unknown };
    } catch {
      read = { state: 'error', reason: 'is not valid JSON.' };
    }
  } catch {
    // Not kept: a passing failure is tried again.
    return { state: 'error', reason: 'cannot be read.' };
  }
  cache.set(file, { mark, file: read });
  return read;
}

export async function exists(file: string): Promise<boolean> {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

// A directory with a registry: without a `.git` it always counts; a git repository counts with the `artifacts` key, and
// with a registry that cannot be read, because then it cannot be told.
export async function isSehDirectory(directory: string): Promise<boolean> {
  const registry = path.join(directory, REGISTRY);
  if (!(await exists(registry))) return false;
  if (!(await exists(path.join(directory, '.git')))) return true;
  const read = await readJsonFile(registry);
  if (read.state !== 'ok') return true;
  return isObject(read.value) && Object.prototype.hasOwnProperty.call(read.value, 'artifacts');
}

// The nearest seh directory from `directory` (a resolved path) upwards.
export async function findSehDirectory(directory: string): Promise<string | null> {
  for (let at = directory; ; at = path.dirname(at)) {
    if (await isSehDirectory(at)) return at;
    if (path.dirname(at) === at) return null;
  }
}

// Whether the repository that holds `directory` is a seh directory's own one, without asking git.
export async function inSehRepository(directory: string): Promise<boolean> {
  let at: string;
  try {
    at = await realpath(directory);
  } catch {
    return false;
  }
  for (; ; at = path.dirname(at)) {
    if (await exists(path.join(at, '.git'))) return isSehDirectory(at);
    if (path.dirname(at) === at) return false;
  }
}
