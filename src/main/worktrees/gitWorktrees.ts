import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { EMPTY_WORKTREES, parseWorktreePorcelain, worktreeEntries, type WorktreesSnapshotDto } from '../../shared/worktrees';
import { repoRoot, runGit, type GitRunResult } from '../changes/gitChanges';
import type { ViewProject } from './viewProject';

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

// The listed worktrees of the repository that holds `directory`, with the one that contains `of` marked; else the
// snapshot that says why there is no list.
async function listWorktrees(directory: string, of: string): Promise<{ ok: true; snapshot: WorktreesSnapshotDto } | { ok: false; snapshot: WorktreesSnapshotDto; failure: string | null }> {
  const root = await repoRoot(directory);
  if (!root.ok) return { ok: false, snapshot: { ...EMPTY_WORKTREES, state: root.state, message: root.message }, failure: root.message };
  const list = await runGit(root.top, ['worktree', 'list', '--porcelain']);
  if (!list.ok) return { ok: false, snapshot: listFailureSnapshot(list), failure: list.reason === 'timeout' ? 'git timed out' : list.stderr || null };
  const records = parseWorktreePorcelain(list.stdout);
  const containing = await containingPath(of, records.map((r) => r.path));
  return { ok: true, snapshot: { state: 'ok', message: null, entries: worktreeEntries(records, containing) } };
}

export async function readWorktrees(cwd: string): Promise<WorktreesSnapshotDto> {
  return (await listWorktrees(cwd, cwd)).snapshot;
}

// The worktrees of the named seh project (113), with the places the selects need. git's message is sent here: the
// Terminal names a project that cannot be read with its reason.
export async function readProjectWorktrees(view: ViewProject): Promise<WorktreesSnapshotDto> {
  const seh = { own: view.own, start: null as string | null, dir: null as string | null };
  if (view.problem !== null) {
    return { ...EMPTY_WORKTREES, state: view.problem.why === 'missing' ? 'project-missing' : 'project-not-repo', message: view.relative, problem: view.problem, seh };
  }
  // Without git the project's directory is still a place (124).
  if (view.noRepo) return { ...EMPTY_WORKTREES, state: 'project-plain', message: view.rootRepo ? null : `${view.relative}/`, seh: { ...seh, dir: view.entry.dir } };
  const listed = await listWorktrees(view.entry.dir, view.own);
  if (!listed.ok) return { ...listed.snapshot, message: listed.failure, seh };
  for (const { path: p } of listed.snapshot.entries) {
    const real = await resolved(p);
    if (real === view.start) seh.start = p;
    if (real === view.entry.dir) seh.dir = p;
  }
  return { ...listed.snapshot, seh };
}
