import { useRef } from 'react';
import type { ProjectDto, SessionDto, WorkspaceDto } from '../../shared/api';
import { reasonOf } from '../projects/reasonOf';
import { copyExpansion } from '../worktrees/viewState';
import { layoutJson, layoutKey, widthBounds, type SessionLayout } from './sessionLayout';
import { shellDirectoryOf, type ShellDirectoryRows } from './shellDirectory';

// A session created from an open session view takes over that view's side pane layout (091).
// `bodyPx` is the source view's body width: the new view has the same one.
export function takenOverLayout(source: SessionLayout, bodyPx: number): SessionLayout {
  if (!source.shellShown) return { ...source };
  // Too narrow for Split: the pane would cover the harness, so it starts hidden.
  if (widthBounds(bodyPx) === null) return { ...source, shellShown: false };
  // A full-view pane becomes Split, as the new session's own mode, so the harness is visible.
  return source.mode === 'replace' ? { ...source, mode: 'split', modeOwn: true } : { ...source };
}

// Two sessions work in the same directory only when both directories are known and equal.
export function sameDirectory(a: string | null | undefined, b: string | null | undefined): boolean {
  return typeof a === 'string' && a !== '' && a === b;
}

// The open session view a new session is created from (091).
export interface TakeoverSource {
  sessionId: string;
  layout: SessionLayout;
  bodyPx: number;
  directory: string | null | undefined;
}

// What the takeover needs from the view that holds the sessions.
export interface TakeoverView {
  openSession: SessionDto | null;
  layout: SessionLayout | null;
  bodyPx: number;
  // Something else is on screen instead of the session view.
  covered: boolean;
  projects: ProjectDto[];
  workspaces: WorkspaceDto[];
  readWorkspaces: Record<string, readonly WorkspaceDto[]>;
  rows: () => ShellDirectoryRows;
  reportError: (text: string) => void;
  // The new session's special focus handling stays in the view: `quietShellId` is a Terminal tab that must not take focus.
  onTakenOver: (createdId: string, quietShellId: string | null) => void;
}

// What a new session takes over from the session view that is open now; null when none is.
function takeoverSource(view: TakeoverView): TakeoverSource | null {
  const { openSession, layout, bodyPx, projects } = view;
  if (openSession === null || layout === null || view.covered) return null;
  // The source's project may no longer be the shown one (its workspace menu of another project): the workspaces read
  // for the tree still hold its row. The shown project's list is the freshest, so it comes first.
  const known = [...view.workspaces, ...Object.values(view.readWorkspaces).flat(), ...view.rows().workspaces];
  const directory = shellDirectoryOf({ kind: 'session', id: openSession.id }, { projects, workspaces: known, sessions: [openSession] });
  return { sessionId: openSession.id, layout, bodyPx, directory };
}

// Writes the new session's layout and expansion. Called before its view opens, so the view's load reads them.
function takeOver(view: TakeoverView, source: TakeoverSource | null, session: SessionDto, ws: WorkspaceDto): void {
  if (source === null) return;
  const layout = takenOverLayout(source.layout, source.bodyPx);
  window.seh.settings.set(layoutKey(session.id), layoutJson(layout)).catch((err: unknown) => {
    view.reportError(`Could not save the shell layout. ${reasonOf(err)}`);
  });
  const directory = shellDirectoryOf({ kind: 'session', id: session.id }, { projects: view.projects, workspaces: [ws], sessions: [session] });
  if (sameDirectory(source.directory, directory)) copyExpansion(`session:${source.sessionId}`, `session:${session.id}`);
  view.onTakenOver(session.id, layout.shellShown && layout.kind === 'shell' ? session.id : null);
}

export function useSessionTakeover(view: TakeoverView) {
  // Read through a ref: a session may be started from a callback made by an earlier render.
  const viewRef = useRef(view);
  viewRef.current = view;
  return {
    source: (): TakeoverSource | null => takeoverSource(viewRef.current),
    apply: (source: TakeoverSource | null, session: SessionDto, ws: WorkspaceDto): void => takeOver(view, source, session, ws),
  };
}
