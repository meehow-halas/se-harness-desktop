import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { IPC } from '../../shared/api';
import { fileReference, joinInserted } from '../../shared/fileReference';
import { relativeUnder } from '../../shared/revealPath';
import { quotePathForShell } from '../../shared/shellQuote';
import type { BuiltInKind } from '../harness/profiles';
import type { IpcHandleTarget } from '../ipc';

// The text sehd inserts into a session for files (105): `@` references for Claude Code and omp, shell paths for the rest.

// The path below the harness's current directory, both by their real paths; null outside it or when either cannot be
// read. The last segment stays as named: a link is attached under its own name, not its target's.
async function relativeTo(directory: string, absolutePath: string): Promise<string | null> {
  const named = path.resolve(absolutePath);
  try {
    const [root, parent] = await Promise.all([realpath(directory), realpath(path.dirname(named))]);
    return relativeUnder(root, path.join(parent, path.basename(named)));
  } catch {
    return null;
  }
}

// `directory`: where the harness works now, or null while that is not known.
export async function insertedPathText(builtIn: BuiltInKind | null, directory: string | null, absolutePaths: readonly string[]): Promise<string> {
  if (builtIn !== 'claude-code' && builtIn !== 'omp') return joinInserted(absolutePaths.map(quotePathForShell));
  return joinInserted(
    await Promise.all(absolutePaths.map(async (file) => fileReference(file, directory === null ? null : await relativeTo(directory, file)))),
  );
}

export interface InsertedPathsDeps {
  // The kind of the session's harness, null for a custom one. Throws for a session that does not exist.
  builtInOf(sessionId: string): BuiltInKind | null;
  directoryOf(sessionId: string): string | null;
}

export function registerInsertedPathsIpc(ipc: IpcHandleTarget, deps: InsertedPathsDeps): void {
  ipc.handle(IPC.sessionInsertedPathText, (_e, id: unknown, paths: unknown): Promise<string> => {
    if (typeof id !== 'string' || id === '') throw new Error('A session id is required');
    if (!Array.isArray(paths) || paths.length === 0 || !paths.every((p): p is string => typeof p === 'string' && p.startsWith('/'))) {
      throw new Error('A list of absolute paths is required');
    }
    return insertedPathText(deps.builtInOf(id), deps.directoryOf(id), paths);
  });
}
