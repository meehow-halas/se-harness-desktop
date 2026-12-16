import { realpath } from 'node:fs/promises';
import { parseWorktreePorcelain } from '../../shared/worktrees';
import { repoRoot, runGit } from '../changes/gitChanges';

// The worktree a Files or Changes call reads (view root, 061). The renderer's path is never used as given: it is
// accepted only when its real path equals the real path of a worktree that `git worktree list` of the repository of
// the default root reports. The validated real path is the root and the key part of the cache, watcher and queue keys.

export const WORKTREE_NOT_AVAILABLE = 'Worktree not available';

export interface ViewRoot {
  // The directory the call reads: the default root, or the validated real path of the chosen worktree.
  root: string;
  // Appended to a scope key so that each root has its own cache, watcher and git queue. '' for the default root.
  keySuffix: string;
}

// The real paths git lists for the repository of `cwd`; null when git cannot list them (not a repo, git missing, error).
async function listedRealPaths(cwd: string): Promise<string[] | null> {
  const top = await repoRoot(cwd);
  if (!top.ok) return null;
  const list = await runGit(top.top, ['worktree', 'list', '--porcelain']);
  if (!list.ok) return null;
  const paths: string[] = [];
  for (const record of parseWorktreePorcelain(list.stdout)) {
    try {
      paths.push(await realpath(record.path));
    } catch {
      // A listed path that is gone cannot be chosen: it is not added.
    }
  }
  return paths;
}

// The key part that makes a worktree's scope key differ from the default one (per-root keys, 061).
export function worktreeKeySuffix(realRoot: string): string {
  return `\u0000wt:${realRoot}`;
}

// null / undefined: the default root (today's view). A string: it must name a listed worktree, or the call fails with
// WORKTREE_NOT_AVAILABLE and nothing is read or written.
export async function resolveViewRoot(defaultRoot: string, requested: unknown): Promise<ViewRoot> {
  if (requested === null || requested === undefined) return { root: defaultRoot, keySuffix: '' };
  if (typeof requested !== 'string' || requested === '') throw new Error(WORKTREE_NOT_AVAILABLE);
  let real: string;
  try {
    real = await realpath(requested);
  } catch {
    throw new Error(WORKTREE_NOT_AVAILABLE);
  }
  const listed = await listedRealPaths(defaultRoot);
  if (listed === null || !listed.includes(real)) throw new Error(WORKTREE_NOT_AVAILABLE);
  return { root: real, keySuffix: worktreeKeySuffix(real) };
}
