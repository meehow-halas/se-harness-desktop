// Pure scope and visibility rules of the artifact tree (074). No database here: the caller says which workspace a
// session belongs to.
export type ScopeKind = 'project' | 'workspace' | 'session';

export interface Scope {
  kind: ScopeKind;
  // The owner's id; for the project scope, the project id.
  id: string;
}

// What a caller sees: a session view (project, workspace, session), a workspace view (project, workspace) or a
// project view (project only).
export interface View {
  projectId: string;
  workspaceId: string | null;
  sessionId: string | null;
}

// Which workspace a session of the project belongs to; undefined for an unknown session.
export type WorkspaceOf = (sessionId: string) => string | undefined;

export function sameScope(a: Scope, b: Scope): boolean {
  return a.kind === b.kind && a.id === b.id;
}

// `project`, `workspace(<id>)`, `session(<id>)`: how a scope is printed.
export function formatScope(scope: Scope): string {
  return scope.kind === 'project' ? 'project' : `${scope.kind}(${scope.id})`;
}

// A child's scope may be the same as or narrower than its folder's, in the same owner chain (074 scope rule).
export function fitsUnder(folder: Scope, child: Scope, workspaceOf: WorkspaceOf): boolean {
  if (folder.kind === 'project') return true;
  if (folder.kind === 'workspace') {
    if (child.kind === 'workspace') return child.id === folder.id;
    return child.kind === 'session' && workspaceOf(child.id) === folder.id;
  }
  return child.kind === 'session' && child.id === folder.id;
}

// The scope a view can see and use: its project, its workspace and its session.
export function inView(view: View, scope: Scope): boolean {
  if (scope.kind === 'project') return scope.id === view.projectId;
  if (scope.kind === 'workspace') return view.workspaceId !== null && scope.id === view.workspaceId;
  return view.sessionId !== null && scope.id === view.sessionId;
}

// The scope a view names with the words project, workspace and session; null when the view has no such level.
export function scopeOfWord(view: View, word: string): Scope | null {
  if (word === 'project') return { kind: 'project', id: view.projectId };
  if (word === 'workspace') return view.workspaceId === null ? null : { kind: 'workspace', id: view.workspaceId };
  if (word === 'session') return view.sessionId === null ? null : { kind: 'session', id: view.sessionId };
  return null;
}

// The narrowest scope of a view.
export function narrowestScope(view: View): Scope {
  return scopeOfWord(view, 'session') ?? scopeOfWord(view, 'workspace') ?? { kind: 'project', id: view.projectId };
}
