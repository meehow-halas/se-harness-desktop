import type { WorktreeEntryDto } from '../../shared/worktrees';

// A row can be activated unless git lost its directory (051: a missing worktree is shown, not clickable).
export function isActivatable(entry: WorktreeEntryDto): boolean {
  return !entry.prunable;
}

// Click or Enter/Space on a row: the row's worktree is chosen for the session and its terminal opens (061). A missing row
// does nothing.
export function activateEntry(entry: WorktreeEntryDto, choose: (entry: WorktreeEntryDto) => void): void {
  if (!isActivatable(entry)) return;
  choose(entry);
}
