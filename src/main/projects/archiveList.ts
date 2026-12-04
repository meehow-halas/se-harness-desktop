import type { Db } from '../db/database';

// The Archive list of a project (014): archived workspaces with their sessions (archived or ended and not yet archived),
// grouped by workspace. Pure reads.
export interface ArchiveListSession {
  id: string;
  name: string;
  harnessProfileId: string;
  harnessName: string;
  status: 'running' | 'exited' | 'killed' | 'lost';
  exitCode: number | null;
  archived: boolean;
  deletedAt: string | null;
  endedAt: string | null;
}

export interface ArchiveListGroup {
  workspaceId: string;
  workspaceName: string;
  workspaceArchived: boolean;
  workspaceDeletedAt: string | null;
  sessions: ArchiveListSession[];
}

interface Row {
  workspaceId: string;
  workspaceName: string;
  workspaceDeletedAt: string | null;
  sessionId: string | null;
  sessionName: string | null;
  harnessProfileId: string | null;
  harnessName: string | null;
  status: 'running' | 'exited' | 'killed' | 'lost' | null;
  exitCode: number | null;
  sessionDeletedAt: string | null;
  sessionEndedAt: string | null;
}

export function archiveList(db: Db, projectId: string): ArchiveListGroup[] {
  const rows = db
    .prepare(
      `SELECT w.id AS workspaceId, w.name AS workspaceName, w.deleted_at AS workspaceDeletedAt,
              s.id AS sessionId, s.name AS sessionName, s.harness_profile_id AS harnessProfileId,
              h.name AS harnessName, s.status AS status, s.exit_code AS exitCode, s.deleted_at AS sessionDeletedAt,
              s.ended_at AS sessionEndedAt
         FROM workspaces w
         LEFT JOIN sessions s ON s.workspace_id = w.id AND (s.deleted_at IS NOT NULL OR s.status != 'running')
         LEFT JOIN harness_profiles h ON h.id = s.harness_profile_id
        WHERE w.project_id = ? AND (w.deleted_at IS NOT NULL OR s.id IS NOT NULL)
        ORDER BY w.rowid, s.created_at, s.id`,
    )
    .all(projectId) as Row[];
  const groups = new Map<string, ArchiveListGroup>();
  for (const r of rows) {
    let group = groups.get(r.workspaceId);
    if (!group) {
      group = {
        workspaceId: r.workspaceId,
        workspaceName: r.workspaceName,
        workspaceArchived: r.workspaceDeletedAt !== null,
        workspaceDeletedAt: r.workspaceDeletedAt,
        sessions: [],
      };
      groups.set(r.workspaceId, group);
    }
    if (r.sessionId !== null && r.sessionName !== null && r.status !== null) {
      group.sessions.push({
        id: r.sessionId,
        name: r.sessionName,
        harnessProfileId: r.harnessProfileId ?? '',
        harnessName: r.harnessName ?? 'Unknown harness',
        status: r.status,
        exitCode: r.exitCode,
        archived: r.sessionDeletedAt !== null,
        deletedAt: r.sessionDeletedAt,
        endedAt: r.sessionEndedAt,
      });
    }
  }
  return [...groups.values()];
}
