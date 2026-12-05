import type { ProjectDto, SessionDto, WorkspaceDto } from '../../shared/api';
import { frameOrder } from './shortcutTargets';

// The whole tree for the palette and "next session needing input" (018): every project, its workspaces and sessions in
// tree order, and which sessions wait for input.
export interface TreeSession {
  session: SessionDto;
  workspace: WorkspaceDto;
  project: ProjectDto;
  needsInput: boolean;
}

export interface TreeData {
  projects: ProjectDto[];
  workspaces: WorkspaceDto[];
  sessions: TreeSession[];
}

export interface TreeSource {
  listWorkspaces(projectId: string): Promise<WorkspaceDto[]>;
  listSessions(workspaceId: string): Promise<SessionDto[]>;
  // Hook status per session id; "needs_input" covers the "maybe" variant too (010).
  waitingIds(): Promise<ReadonlySet<string>>;
}

// Reads all projects at once. Any failed read fails the whole load, so the caller can show one error with Retry.
export async function loadTree(projects: readonly ProjectDto[], source: TreeSource): Promise<TreeData> {
  const perProject = await Promise.all(
    projects.map(async (project) => {
      const workspaces = frameOrder(await source.listWorkspaces(project.id));
      const sessions = await Promise.all(workspaces.map((workspace) => source.listSessions(workspace.id).then((list) => ({ workspace, list }))));
      return { project, workspaces, sessions };
    }),
  );
  const waiting = await source.waitingIds();
  const all: TreeSession[] = [];
  const allWorkspaces: WorkspaceDto[] = [];
  for (const entry of perProject) {
    allWorkspaces.push(...entry.workspaces);
    for (const { workspace, list } of entry.sessions) {
      for (const session of list) {
        all.push({ session, workspace, project: entry.project, needsInput: session.status === 'running' && waiting.has(session.id) });
      }
    }
  }
  return { projects: [...projects], workspaces: allWorkspaces, sessions: all };
}
