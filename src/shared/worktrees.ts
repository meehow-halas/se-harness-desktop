// The Worktrees pane (051): the git worktrees of a session's repository. Shared by the main process (git), the renderer
// (panel) and the tests. Pure functions only.

import type { SehDirectoryErrorDto } from './sehTasks';

// `seh-dir`: as for Changes (110).
// `project-missing`, `project-not-repo`: the directory of the named seh project (113); `message` is its path from the
// seh directory, and `problem` says what is wrong with it.
// `project-plain` (123): that project has no git repository; `message` is its path with a slash, null when the seh
// directory has a repository.
export type WorktreesStateDto = 'ok' | 'no-repo' | 'no-git' | 'error' | 'seh-dir' | 'project-missing' | 'project-not-repo' | 'project-plain';

export interface WorktreeEntryDto {
  // The worktree's absolute directory, as git lists it.
  path: string;
  // The branch short name; null when detached.
  branch: string | null;
  // The full HEAD commit id; null when git gave none.
  head: string | null;
  detached: boolean;
  locked: boolean;
  // Git could not find the directory any more (its metadata is kept): shown as missing, not activatable.
  prunable: boolean;
  // The first worktree git lists: the repository's main working tree.
  main: boolean;
  // The worktree that contains the session's directory.
  current: boolean;
}

export interface WorktreesSnapshotDto {
  state: WorktreesStateDto;
  // The git error text for the error state; null otherwise.
  message: string | null;
  entries: WorktreeEntryDto[];
  problem?: SehDirectoryErrorDto;
  // For a named seh project (113): the view's own directory, and the listed paths of the entry that is the starting
  // place of Changes and of the one that is the project's directory.
  seh?: { own: string; start: string | null; dir: string | null };
}

export const EMPTY_WORKTREES: WorktreesSnapshotDto = { state: 'ok', message: null, entries: [] };

// One record of `git worktree list --porcelain`, before the main / current marks are set. Bare records are kept here
// so that the first record stays the main one; the list drops them.
export interface WorktreeRecord {
  path: string;
  head: string | null;
  branch: string | null;
  detached: boolean;
  bare: boolean;
  locked: boolean;
  prunable: boolean;
}

const BRANCH_PREFIX = 'refs/heads/';

// Parses `git worktree list --porcelain` output. Records are blocks separated by a blank line; a path is the rest of its
// `worktree ` line, so spaces and apostrophes survive. Unknown attribute lines are ignored. Empty output has no records.
export function parseWorktreePorcelain(text: string): WorktreeRecord[] {
  const records: WorktreeRecord[] = [];
  let current: WorktreeRecord | null = null;
  for (const line of text.split('\n')) {
    if (line === '') {
      current = null;
      continue;
    }
    if (line.startsWith('worktree ')) {
      current = { path: line.slice('worktree '.length), head: null, branch: null, detached: false, bare: false, locked: false, prunable: false };
      records.push(current);
      continue;
    }
    if (current === null) continue;
    if (line.startsWith('HEAD ')) current.head = line.slice('HEAD '.length);
    else if (line.startsWith('branch ')) {
      const ref = line.slice('branch '.length);
      current.branch = ref.startsWith(BRANCH_PREFIX) ? ref.slice(BRANCH_PREFIX.length) : ref;
    } else if (line === 'detached') current.detached = true;
    else if (line === 'bare') current.bare = true;
    else if (line === 'locked' || line.startsWith('locked ')) current.locked = true;
    else if (line === 'prunable' || line.startsWith('prunable ')) current.prunable = true;
  }
  return records;
}

// The list the pane shows: bare records are skipped, the first record is the main worktree, and `currentPath` (the
// worktree containing the session's directory, chosen by the caller) is marked. The order of git is kept.
export function worktreeEntries(records: readonly WorktreeRecord[], currentPath: string | null): WorktreeEntryDto[] {
  const entries: WorktreeEntryDto[] = [];
  records.forEach((record, index) => {
    if (record.bare) return;
    entries.push({
      path: record.path,
      branch: record.branch,
      head: record.head,
      detached: record.detached,
      locked: record.locked,
      prunable: record.prunable,
      main: index === 0,
      current: currentPath !== null && record.path === currentPath,
    });
  });
  return entries;
}

// The short form of a commit id shown for a detached worktree.
export function shortHead(head: string | null): string {
  return head === null ? '' : head.slice(0, 7);
}
