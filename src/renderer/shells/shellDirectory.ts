import type { ProjectDto, SessionDto, ShellScopeDto, WorkspaceDto } from '../../shared/api';

// The rows a shell's directory is read from (029 D5). A row that is not loaded is unknown, not missing.
export interface ShellDirectoryRows {
  projects: readonly ProjectDto[];
  workspaces: readonly WorkspaceDto[];
  sessions: readonly SessionDto[];
}

// The directory the scope's shell starts in, with the same rule as the main process (ShellService.cwdFor in
// src/main/shells/shellService.ts; change both together): session → its directory, else
// its workspace's, else its project's. null: the scope has no directory. undefined: a row is not loaded, so the caller
// does not disable the entry; the main process still decides when the shell starts.
export function shellDirectoryOf(scope: ShellScopeDto, rows: ShellDirectoryRows): string | null | undefined {
  if (scope.kind === 'project') {
    const project = rows.projects.find((p) => p.id === scope.id);
    return project === undefined ? undefined : project.directory;
  }
  if (scope.kind === 'workspace') {
    const workspace = rows.workspaces.find((w) => w.id === scope.id);
    if (workspace === undefined) return undefined;
    if (workspace.directory !== null) return workspace.directory;
    return shellDirectoryOf({ kind: 'project', id: workspace.projectId }, rows);
  }
  const session = rows.sessions.find((s) => s.id === scope.id);
  if (session === undefined) return undefined;
  if (session.directory !== undefined && session.directory !== null) return session.directory;
  return shellDirectoryOf({ kind: 'workspace', id: session.workspaceId }, rows);
}

export function hasShellDirectory(scope: ShellScopeDto, rows: ShellDirectoryRows): boolean {
  return shellDirectoryOf(scope, rows) !== null;
}
