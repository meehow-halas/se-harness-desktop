// The renderer's and the main process's key for a shell (029, 061). A session's own shell has the scope key; a shell in a
// worktree (061, Terminal) has its own key, so each worktree's terminal is a separate shell.
export function shellScopeKey(scope: { kind: string; id: string; worktree?: string | null }): string {
  return scope.worktree ? `${scope.kind}:${scope.id}#${scope.worktree}` : `${scope.kind}:${scope.id}`;
}
