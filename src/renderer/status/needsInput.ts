import type { ProjectDto, SessionDto, SessionHookStatusDto, StatusSummaryDto, WorkspaceDto } from '../../shared/api';
import { statusDisplay } from './display';

// Sessions that need input in any project (017), "maybe needs input" included: for the sidebar button and its list.

export interface NeedsInputEntry {
  sessionId: string;
  workspaceId: string;
  projectId: string;
  sessionName: string;
  // "project / workspace"
  place: string;
  statusText: string;
}

export interface NeedsInputSource {
  listWorkspaces(projectId: string): Promise<WorkspaceDto[]>;
  listSessions(workspaceId: string): Promise<SessionDto[]>;
  hookStatuses(): Promise<SessionHookStatusDto[]>;
}

export function needsInputCount(summary: StatusSummaryDto | null, projects: readonly ProjectDto[]): number {
  if (summary === null) return 0;
  return projects.reduce((total, p) => total + (summary.projects[p.id]?.counts.needsInput ?? 0), 0);
}

export function needsInputLabel(count: number): string {
  return count === 1 ? '1 needs input' : `${count} need input`;
}

// In tree order: projects, their workspaces, their sessions. Only the lists that hold such a session are read.
export async function collectNeedsInput(
  projects: readonly ProjectDto[],
  summary: StatusSummaryDto,
  source: NeedsInputSource,
): Promise<NeedsInputEntry[]> {
  const held = new Map((await source.hookStatuses()).map((s) => [s.sessionId, s]));
  const waiting = (id: string, of: Record<string, { counts: { needsInput: number } }>): boolean => Boolean(of[id]?.counts.needsInput);
  // Read side by side; Promise.all keeps the tree order.
  const found = await Promise.all(
    projects
      .filter((p) => waiting(p.id, summary.projects))
      .map(async (project) => {
        const workspaces = (await source.listWorkspaces(project.id)).filter((w) => waiting(w.id, summary.workspaces));
        const perWorkspace = await Promise.all(
          workspaces.map(async (workspace) =>
            (await source.listSessions(workspace.id)).flatMap((session): NeedsInputEntry[] => {
              const status = held.get(session.id);
              if (session.status !== 'running' || status?.status !== 'needs_input') return [];
              // The annotation on a needs-input status marks the weaker "maybe" variant (010).
              const display = statusDisplay(status.annotation === null ? 'needs_input' : 'maybe_needs_input');
              return [
                {
                  sessionId: session.id,
                  workspaceId: workspace.id,
                  projectId: project.id,
                  sessionName: session.name,
                  place: `${project.name} / ${workspace.name}`,
                  statusText: display.label,
                },
              ];
            }),
          ),
        );
        return perWorkspace.flat();
      }),
  );
  return found.flat();
}
