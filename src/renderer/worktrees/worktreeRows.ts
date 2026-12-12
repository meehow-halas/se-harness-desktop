import type { WorktreeEntryDto } from '../../shared/worktrees';

// A row can be activated unless git lost its directory (051: a missing worktree is shown, not clickable).
export function isActivatable(entry: WorktreeEntryDto): boolean {
  return !entry.prunable;
}

// Click or Enter/Space on a row: the directory goes to the Open in terminal path (046, `openInTerminal`). A missing row
// does nothing.
export function activateEntry(entry: WorktreeEntryDto, openInTerminal: (directory: string) => void): void {
  if (!isActivatable(entry)) return;
  openInTerminal(entry.path);
}
