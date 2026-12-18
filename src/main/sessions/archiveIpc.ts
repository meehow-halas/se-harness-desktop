import type { IpcHandleTarget } from '../ipc';
import { IPC } from '../../shared/api';
import type { SessionOutputStore } from './outputStore';
import type { Session } from './sessionStore';
import type { Db } from '../db/database';
import type { ShellScope } from '../shells/shellService';
import type { ArtifactStore } from '../artifacts/store';
import { assertDeletableArchivedSession, hardDeleteArchivedSession, restoreSession } from './sessionArchiveRestore';

// Restore and permanent delete of one archived session (048). No process starts on restore. The shell of the session
// (029) ends before its rows go. `changed` tells the renderer (sessions:changed).
export interface SessionRestoreDeps {
  db: Db;
  endShell?(scope: ShellScope): Promise<void>;
  changed?(): void;
  // Drops what the renderer keeps per session (the review notes, 058) once the session is gone for good.
  forgetSession?(id: string): void;
  // The artifact store (074): restore settles names, and every change emits the tree-changed event.
  artifacts?: Pick<ArtifactStore, 'withRestore' | 'projectOfSession' | 'notify'>;
}

function sessionIdArg(id: unknown): string {
  if (typeof id !== 'string' || id === '') throw new Error('A session id is required');
  return id;
}

export function registerSessionRestoreIpc(ipc: IpcHandleTarget, deps: SessionRestoreDeps): void {
  ipc.handle(IPC.sessionRestore, (_e, id: unknown) => {
    const sessionId = sessionIdArg(id);
    const projectId = deps.artifacts?.projectOfSession(sessionId) ?? null;
    const outcome =
      deps.artifacts !== undefined && projectId !== null
        ? deps.artifacts.withRestore(projectId, () => restoreSession(deps.db, sessionId))
        : restoreSession(deps.db, sessionId);
    deps.changed?.();
    return outcome;
  });
  ipc.handle(IPC.sessionDeleteHard, async (_e, id: unknown) => {
    const sessionId = sessionIdArg(id);
    assertDeletableArchivedSession(deps.db, sessionId);
    const projectId = deps.artifacts?.projectOfSession(sessionId) ?? null;
    await deps.endShell?.({ kind: 'session', id: sessionId });
    const removed = hardDeleteArchivedSession(deps.db, sessionId);
    deps.artifacts?.notify(projectId);
    deps.forgetSession?.(sessionId);
    deps.changed?.();
    return removed;
  });
}

// Soft delete of a session (014): store its scrollback, end the process if it runs, remove the tmux session, then
// mark it deleted. The order is the spec's: the scrollback is stored before the tmux session goes away.
export interface ArchiveDeps {
  get(id: string): Session | null;
  end(id: string): Promise<Session>;
  softDelete(id: string, at: string): boolean;
  output: Pick<SessionOutputStore, 'save'>;
  // The pane's history as text, or null when the pane no longer exists.
  capture(tmuxName: string): Promise<string | null>;
  removeTmux(tmuxName: string): Promise<void>;
  now(): string;
  // Tells the artifact store that a session was archived: its nodes are hidden (074).
  artifactsChanged?(sessionId: string): void;
}

export function registerArchiveIpc(ipc: IpcHandleTarget, deps: ArchiveDeps): void {
  ipc.handle(IPC.sessionArchive, async (_e, id: unknown) => {
    if (typeof id !== 'string' || id === '') throw new Error('A session id is required');
    const session = deps.get(id);
    if (!session) throw new Error(`Session ${id} does not exist`);
    if (session.deletedAt !== null) throw new Error('This session is already deleted');
    const at = deps.now();
    const text = await deps.capture(session.tmuxName);
    if (text !== null) deps.output.save(id, text, at);
    if (session.status === 'running') await deps.end(id);
    await deps.removeTmux(session.tmuxName);
    deps.softDelete(id, at);
    deps.artifactsChanged?.(id);
    return null;
  });
}

// Stored scrollback of a session (014): read-only. null when none was stored.
export function registerStoredOutputIpc(ipc: IpcHandleTarget, output: Pick<SessionOutputStore, 'get'>): void {
  ipc.handle(IPC.sessionStoredOutput, (_e, id: unknown) => {
    if (typeof id !== 'string' || id === '') throw new Error('A session id is required');
    return output.get(id);
  });
}
