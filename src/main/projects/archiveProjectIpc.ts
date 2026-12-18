import type { IpcHandleTarget } from '../ipc';
import { IPC } from '../../shared/api';
import type { Db } from '../db/database';
import { archiveSession, type ArchiveFlowDeps } from '../sessions/archiveFlow';
import type { ShellScope } from '../shells/shellService';
import type { Session } from '../sessions/sessionStore';
import { archiveList } from './archiveList';
import { archiveProjectTree, listArchivedProjects, restoreProject, restoreWorkspace } from './archiveRestore';
import { hardDeleteProject, projectCounts } from './hardDelete';
import { hardDeleteWorkspace, workspaceCounts } from './workspaceHardDelete';
import type { ProjectStore } from './projectStore';
import type { ArtifactStore } from '../artifacts/store';

// Workspace soft delete, project archive/restore (019) and project hard delete over IPC (014). Sessions are stopped
// and their output stored first.
export interface ProjectArchiveDeps {
  db: Db;
  projects: Pick<ProjectStore, 'archiveWorkspace' | 'listWorkspaces' | 'listAllWorkspaces' | 'getProject' | 'findProject'>;
  // The live and archivable sessions of a workspace (not yet deleted).
  sessionsOf(workspaceId: string): Session[];
  flow: ArchiveFlowDeps;
  // The built-in kind of a harness profile ('cursor-agent', 'claude-code', ...), or null.
  profileBuiltIn(profileId: string): string | null;
  now(): string;
  // Drops a session's status-summary state once its row is removed with the project (011).
  forgetSession?(sessionId: string): void;
  // Drops a session's review notes (058) when its rows are deleted for good. Not called on archive: notes survive it.
  forgetNotes?(sessionId: string): void;
  // Ends the in-app shell of a workspace or project (029) before its rows move or go. Optional.
  endShell?(scope: ShellScope): Promise<void>;
  // Tells the renderer that sessions and costs changed (028: the workspace's rows and usage are gone).
  changed?(): void;
  // The artifact store (074): restore settles names, archive and delete emit the tree-changed event.
  artifacts?: Pick<ArtifactStore, 'withRestore' | 'projectOfWorkspace' | 'notify'>;
}

// The folders whose .cursor/hooks.json may hold the app's entries: the directory of every Cursor workspace or Cursor
// session of the project (014 step 1, taken before the rows are removed). Archived workspaces count too (019).
export function cursorDirectoriesOf(deps: ProjectArchiveDeps, projectId: string): string[] {
  const project = deps.projects.findProject(projectId);
  if (!project) return [];
  const dirs = new Set<string>();
  for (const w of deps.projects.listAllWorkspaces(projectId)) {
    const dir = w.directory ?? project.directory;
    const sessionsAreCursor = deps.sessionsOf(w.id).some((s) => deps.profileBuiltIn(s.harnessProfileId) === 'cursor-agent');
    if (dir && (deps.profileBuiltIn(w.harnessProfileId) === 'cursor-agent' || sessionsAreCursor)) dirs.add(dir);
  }
  return [...dirs];
}

function requireId(id: unknown, what: string): string {
  if (typeof id !== 'string' || id === '') throw new Error(`A ${what} id is required`);
  return id;
}

// Ends the shells of a project, of the given workspaces and of the given sessions (029). Sessions are included whatever
// their status: an exited or lost session can still have a shell. Any failure stops the action, as for sessions.
async function endShellsOf(deps: ProjectArchiveDeps, projectId: string, workspaceIds: string[], sessionIds: string[]): Promise<void> {
  for (const sessionId of sessionIds) await deps.endShell?.({ kind: 'session', id: sessionId });
  for (const workspaceId of workspaceIds) await deps.endShell?.({ kind: 'workspace', id: workspaceId });
  await deps.endShell?.({ kind: 'project', id: projectId });
}

// Stops the running sessions among `sessions` (output stored first, 014). Any failure stops the whole action, so the
// caller returns before its rows change; sessions already stopped keep their output.
async function stopRunning(deps: ProjectArchiveDeps, sessions: Session[], at: string, verb: 'archived' | 'deleted'): Promise<void> {
  const running = sessions.filter((s) => s.status === 'running');
  const failed: string[] = [];
  for (const session of running) {
    try {
      // The tree update marks the session with the same timestamp; the flow must not mark it on its own.
      await archiveSession({ ...deps.flow, softDelete: () => true }, session, at);
    } catch (err) {
      failed.push(`${session.name}: ${(err as Error).message}`);
    }
  }
  if (failed.length > 0) {
    throw new Error(`Could not stop ${failed.length} of ${running.length} sessions. ${failed[0]}. The project was not ${verb}.`);
  }
}

export function registerProjectArchiveIpc(ipc: IpcHandleTarget, deps: ProjectArchiveDeps): void {
  ipc.handle(IPC.projectArchiveList, (_e, id: unknown) => {
    return archiveList(deps.db, requireId(id, 'project'));
  });

  ipc.handle(IPC.projectDeleteCounts, (_e, id: unknown) => {
    return projectCounts(deps.db, requireId(id, 'project'));
  });

  // Workspace (soft): its sessions move to the archive with it. A session that cannot be stopped stops the delete.
  ipc.handle(IPC.workspaceArchive, async (_e, id: unknown) => {
    const workspaceId = requireId(id, 'workspace');
    const at = deps.now();
    await deps.endShell?.({ kind: 'workspace', id: workspaceId });
    for (const session of deps.sessionsOf(workspaceId)) await archiveSession(deps.flow, session, at);
    const projectId = deps.artifacts?.projectOfWorkspace(workspaceId) ?? null;
    if (!deps.projects.archiveWorkspace(workspaceId, at)) throw new Error(`Workspace ${workspaceId} does not exist`);
    deps.artifacts?.notify(projectId);
    return null;
  });

  // Project (soft, 019): running sessions stop and store their output first; then the project, its live workspaces
  // and their live sessions move to the archive with one timestamp. Usage records stay.
  ipc.handle(IPC.projectArchive, async (_e, id: unknown) => {
    const projectId = requireId(id, 'project');
    const project = deps.projects.findProject(projectId);
    if (!project) throw new Error(`Project ${projectId} does not exist`);
    if (project.deletedAt !== null) throw new Error(`Project ${project.name} is already archived`);
    const at = deps.now();
    const sessions = deps.projects.listWorkspaces(projectId).flatMap((w) => deps.sessionsOf(w.id));
    await endShellsOf(deps, projectId, deps.projects.listWorkspaces(projectId).map((w) => w.id), sessions.map((s) => s.id));
    await stopRunning(deps, sessions, at, 'archived');
    for (const s of sessions) deps.forgetSession?.(s.id);
    const archived = archiveProjectTree(deps.db, projectId, at);
    deps.artifacts?.notify(projectId);
    return archived;
  });

  // Restore (019): clears the timestamp of the project / workspace and of the sessions archived with it. No process starts.
  ipc.handle(IPC.projectRestore, (_e, id: unknown) => {
    const projectId = requireId(id, 'project');
    return deps.artifacts ? deps.artifacts.withRestore(projectId, () => restoreProject(deps.db, projectId)) : restoreProject(deps.db, projectId);
  });
  ipc.handle(IPC.workspaceRestore, (_e, id: unknown) => {
    const workspaceId = requireId(id, 'workspace');
    const projectId = deps.artifacts?.projectOfWorkspace(workspaceId) ?? null;
    return deps.artifacts && projectId !== null
      ? deps.artifacts.withRestore(projectId, () => restoreWorkspace(deps.db, workspaceId))
      : restoreWorkspace(deps.db, workspaceId);
  });
  ipc.handle(IPC.projectArchivedList, () => listArchivedProjects(deps.db));

  // Project (hard): the name must match exactly (surrounding spaces ignored). Running sessions stop and store their
  // output first; then every row of the project is removed in one transaction. Works on archived projects (019).
  ipc.handle(IPC.projectDeleteHard, async (_e, id: unknown, typed: unknown) => {
    const projectId = requireId(id, 'project');
    const project = deps.projects.findProject(projectId);
    if (!project) throw new Error(`Project ${projectId} does not exist`);
    if (typeof typed !== 'string' || typed.trim() !== project.name.trim()) {
      throw new Error('The typed name does not match the project name');
    }
    const at = deps.now();
    const cursorDirectories = cursorDirectoriesOf(deps, projectId);
    const sessions = deps.projects.listAllWorkspaces(projectId).flatMap((w) => deps.sessionsOf(w.id));
    await endShellsOf(deps, projectId, deps.projects.listAllWorkspaces(projectId).map((w) => w.id), sessions.map((s) => s.id));
    await stopRunning(deps, sessions, at, 'deleted');
    // The rows go with the project, so their unread marks go too (011). Running ones were soft-deleted above.
    for (const w of deps.projects.listAllWorkspaces(projectId)) for (const s of deps.sessionsOf(w.id)) deps.forgetSession?.(s.id);
    for (const w of deps.projects.listAllWorkspaces(projectId)) for (const s of deps.sessionsOf(w.id)) deps.forgetNotes?.(s.id);
    const counts = hardDeleteProject(deps.db, projectId);
    deps.artifacts?.notify(projectId);
    return { ...counts, cursorDirectories };
  });

  // Workspace (hard, 028): only an archived workspace with no running session; refusals remove nothing. The ids are
  // read before the rows go, so their per-session state is dropped only after the delete succeeded.
  ipc.handle(IPC.workspaceDeleteCounts, (_e, id: unknown) => workspaceCounts(deps.db, requireId(id, 'workspace')));
  ipc.handle(IPC.workspaceDeleteHard, async (_e, id: unknown) => {
    const workspaceId = requireId(id, 'workspace');
    // Shells are ended in the archive step; a stray one is ended here too, before the rows go (029). A failure stops it.
    await deps.endShell?.({ kind: 'workspace', id: workspaceId });
    const artifactProject = deps.artifacts?.projectOfWorkspace(workspaceId) ?? null;
    const { counts, sessionIds } = hardDeleteWorkspace(deps.db, workspaceId);
    deps.artifacts?.notify(artifactProject);
    for (const sessionId of sessionIds) {
      deps.forgetSession?.(sessionId);
      deps.forgetNotes?.(sessionId);
    }
    deps.changed?.();
    return counts;
  });
}
