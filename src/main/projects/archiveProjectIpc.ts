import type { IpcHandleTarget } from '../ipc';
import { IPC } from '../../shared/api';
import type { Db } from '../db/database';
import { archiveSession, type ArchiveFlowDeps } from '../sessions/archiveFlow';
import type { Session } from '../sessions/sessionStore';
import { archiveList } from './archiveList';
import { hardDeleteProject, projectCounts } from './hardDelete';
import type { ProjectStore } from './projectStore';

// Workspace soft delete and project hard delete over IPC (014). Sessions are stopped and their output stored first.
export interface ProjectArchiveDeps {
  db: Db;
  projects: Pick<ProjectStore, 'archiveWorkspace' | 'listWorkspaces' | 'getProject'>;
  // The live and archivable sessions of a workspace (not yet deleted).
  sessionsOf(workspaceId: string): Session[];
  flow: ArchiveFlowDeps;
  // The built-in kind of a harness profile ('cursor-agent', 'claude-code', ...), or null.
  profileBuiltIn(profileId: string): string | null;
  now(): string;
  // Drops a session's status-summary state once its row is removed with the project (011).
  forgetSession?(sessionId: string): void;
}

// The folders whose .cursor/hooks.json may hold the app's entries: the directory of every Cursor workspace or Cursor
// session of the project (014 step 1, taken before the rows are removed).
export function cursorDirectoriesOf(deps: ProjectArchiveDeps, projectId: string): string[] {
  const project = deps.projects.getProject(projectId);
  if (!project) return [];
  const dirs = new Set<string>();
  for (const w of deps.projects.listWorkspaces(projectId)) {
    const dir = w.directory ?? project.directory;
    const sessionsAreCursor = deps.sessionsOf(w.id).some((s) => deps.profileBuiltIn(s.harnessProfileId) === 'cursor-agent');
    if (dir && (deps.profileBuiltIn(w.harnessProfileId) === 'cursor-agent' || sessionsAreCursor)) dirs.add(dir);
  }
  return [...dirs];
}

export function registerProjectArchiveIpc(ipc: IpcHandleTarget, deps: ProjectArchiveDeps): void {
  ipc.handle(IPC.projectArchiveList, (_e, id: unknown) => {
    if (typeof id !== 'string' || id === '') throw new Error('A project id is required');
    return archiveList(deps.db, id);
  });

  ipc.handle(IPC.projectDeleteCounts, (_e, id: unknown) => {
    if (typeof id !== 'string' || id === '') throw new Error('A project id is required');
    return projectCounts(deps.db, id);
  });

  // Workspace (soft): its sessions move to the archive with it. A session that cannot be stopped stops the delete.
  ipc.handle(IPC.workspaceArchive, async (_e, id: unknown) => {
    if (typeof id !== 'string' || id === '') throw new Error('A workspace id is required');
    const at = deps.now();
    for (const session of deps.sessionsOf(id)) await archiveSession(deps.flow, session, at);
    if (!deps.projects.archiveWorkspace(id, at)) throw new Error(`Workspace ${id} does not exist`);
    return null;
  });

  // Project (hard): the name must match exactly (surrounding spaces ignored). Running sessions stop and store their
  // output first; then every row of the project is removed in one transaction.
  ipc.handle(IPC.projectDeleteHard, async (_e, id: unknown, typed: unknown) => {
    if (typeof id !== 'string' || id === '') throw new Error('A project id is required');
    const project = deps.projects.getProject(id);
    if (!project) throw new Error(`Project ${id} does not exist`);
    if (typeof typed !== 'string' || typed.trim() !== project.name.trim()) {
      throw new Error('The typed name does not match the project name');
    }
    const at = deps.now();
    const cursorDirectories = cursorDirectoriesOf(deps, id);
    const running = deps.projects
      .listWorkspaces(id)
      .flatMap((w) => deps.sessionsOf(w.id))
      .filter((s) => s.status === 'running');
    const failed: string[] = [];
    for (const session of running) {
      try {
        await archiveSession({ ...deps.flow, softDelete: () => true }, session, at);
      } catch (err) {
        failed.push(`${session.name}: ${(err as Error).message}`);
      }
    }
    if (failed.length > 0) {
      throw new Error(`Could not stop ${failed.length} of ${running.length} sessions. ${failed[0]}. The project was not deleted.`);
    }
    // The rows go with the project, so their unread marks go too (011). Running ones were soft-deleted above.
    for (const w of deps.projects.listWorkspaces(id)) for (const s of deps.sessionsOf(w.id)) deps.forgetSession?.(s.id);
    return { ...hardDeleteProject(deps.db, id), cursorDirectories };
  });
}
