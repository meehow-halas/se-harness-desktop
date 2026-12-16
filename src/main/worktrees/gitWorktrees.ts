import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { EMPTY_WORKTREES, parseWorktreePorcelain, worktreeEntries, type WorktreeEntryDto, type WorktreesSnapshotDto } from '../../shared/worktrees';
import { repoRoot, runGit, type GitRunResult } from '../changes/gitChanges';

// The Worktrees pane (051): `git worktree list --porcelain` of the repository that contains a folder. Read-only: no
// add, remove, lock or prune. Git runs through runGit (argument list, timeout, no shell).

// The snapshot for a failed `worktree list`: git missing is a state; any other git error is the error state. The message is
// not user text (the renderer shows its own string); git's stderr is not sent to the window.
export function listFailureSnapshot(res: Extract<GitRunResult, { ok: false }>): WorktreesSnapshotDto {
  if (res.reason === 'missing') return { ...EMPTY_WORKTREES, state: 'no-git' };
  return { ...EMPTY_WORKTREES, state: 'error', message: null };
}

// realpath for the comparison only: a path that is gone (a missing worktree) keeps its text.
async function resolved(p: string): Promise<string> {
  try {
    return await realpath(p);
  } catch {
    return p;
  }
}

// The worktree that contains `dir`: the longest listed path that is `dir` or one of its parents. null when none does.
async function containingPath(dir: string, paths: readonly string[]): Promise<string | null> {
  const target = await resolved(dir);
  let best: string | null = null;
  for (const candidate of paths) {
    const real = await resolved(candidate);
    const inside = target === real || target.startsWith(real.endsWith(path.sep) ? real : real + path.sep);
    if (inside && (best === null || real.length > best.length)) best = candidate;
  }
  return best;
}

export async function readWorktrees(cwd: string): Promise<WorktreesSnapshotDto> {
  const root = await repoRoot(cwd);
  if (!root.ok) return { ...EMPTY_WORKTREES, state: root.state, message: root.message };
  const list = await runGit(root.top, ['worktree', 'list', '--porcelain']);
  if (!list.ok) return listFailureSnapshot(list);
  const records = parseWorktreePorcelain(list.stdout);
  const containing = await containingPath(cwd, records.map((r) => r.path));
  const entries: WorktreeEntryDto[] = worktreeEntries(records, containing);
  return { state: 'ok', message: null, entries };
}
