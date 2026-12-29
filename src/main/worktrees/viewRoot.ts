import { realpath } from 'node:fs/promises';
import { listedRealPaths, viewProject, type ViewProject } from './viewProject';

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

export interface View extends ViewRoot {
  // The named seh project (113); null without one.
  project: ViewProject | null;
}

// The directory of a project without git is the one place of it that can be asked for (124): nothing else of it, and
// only while it has no repository of its own. The path is checked as a worktree's is.
async function resolveProjectDirectory(directory: string, requested: unknown): Promise<{ root: string }> {
  const real = typeof requested === 'string' && requested !== '' ? await realpath(requested).catch(() => null) : null;
  if (real !== directory) throw new Error(WORKTREE_NOT_AVAILABLE);
  return { root: real };
}

// The key part of a named project, before the worktree's. The renderer builds the same one (viewScopeKey).
export function projectKeySuffix(name: string | undefined): string {
  return name === undefined ? '' : `\u0000p:${name}`;
}

// The root a call reads. Without a project this is resolveViewRoot. With one, a worktree must be listed by that
// project's repository, and without a worktree the root is the project's starting place: for Changes (`repo`) or for
// Files (`files`).
export async function resolveView(directory: string, project: string | undefined, requested: unknown, kind: 'repo' | 'files'): Promise<View> {
  if (project === undefined) return { ...(await resolveViewRoot(directory, requested)), project: null };
  const view = await viewProject(directory, project);
  const prefix = projectKeySuffix(project);
  if (requested === null || requested === undefined) {
    const root = kind === 'repo' ? view.start : view.filesOwn ? view.own : view.entry.dir;
    return { root, keySuffix: prefix, project: view };
  }
  if (view.problem !== null) throw new Error(WORKTREE_NOT_AVAILABLE);
  if (view.noRepo) return { ...(await resolveProjectDirectory(view.entry.dir, requested)), keySuffix: prefix + worktreeKeySuffix(view.entry.dir), project: view };
  const chosen = await resolveViewRoot(view.entry.dir, requested);
  return { root: chosen.root, keySuffix: prefix + chosen.keySuffix, project: view };
}
