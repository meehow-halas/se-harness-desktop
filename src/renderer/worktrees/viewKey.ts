import type { ShellScopeDto } from '../../shared/api';

// The key of a Files or Changes view: the scope, plus the chosen worktree's path when one is chosen (061). The main
// process keys its watchers and git queue the same way, with the validated real path; an unchosen worktree keeps the
// scope's plain key, as before.
export function viewScopeKey(scope: ShellScopeDto, worktree: string | null | undefined): string {
  // The project comes first, as in the main process (113).
  const base = `${scope.kind}:${scope.id}${scope.project === undefined ? '' : `\u0000p:${scope.project}`}`;
  return worktree ? `${base}\u0000wt:${worktree}` : base;
}

// A focus request for the view's "Worktree" select (061, D12): set by a Worktrees row action before the pane switches;
// the select that mounts next takes it once.
const pendingSelectFocus = new Set<string>();
export function requestViewSelectFocus(sessionId: string): void {
  pendingSelectFocus.add(sessionId);
}
export function takeViewSelectFocus(sessionId: string): boolean {
  return pendingSelectFocus.delete(sessionId);
}
