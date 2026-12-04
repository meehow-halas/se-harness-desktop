import type { Db } from '../db/database';
import type { UsageAggregate, UsageStore } from './usageStore';

// Cost reads for the 015 cost UX. All sums come from the 013 aggregates; the renderer does no cost math.

export interface CostSummary {
  // Tree and frame header: active (not archived) workspaces, and the project total without archived items.
  workspaces: Record<string, UsageAggregate>;
  project: UsageAggregate;
  // Tile, open-view bar and archive rows: every session of the project, archived ones included.
  sessions: Record<string, UsageAggregate>;
}

export interface CostBreakdownRow {
  kind: 'workspace' | 'session';
  id: string;
  name: string;
  workspaceId: string;
  // Archived by the 014 archive: a workspace deleted, or a session deleted (directly or through its workspace).
  archived: boolean;
  aggregate: UsageAggregate;
}

export interface CostBreakdown {
  rows: CostBreakdownRow[];
  total: UsageAggregate;
}

interface WorkspaceRow {
  id: string;
  name: string;
  archived: number;
}

interface SessionRow {
  id: string;
  name: string;
  workspaceId: string;
  archived: number;
}

// Sessions of a project that are archived (014): the session is deleted, or its workspace is.
export function archivedSessionIds(db: Db, projectId: string): Set<string> {
  const rows = db
    .prepare(
      `SELECT s.id AS id FROM sessions s JOIN workspaces w ON w.id = s.workspace_id
        WHERE w.project_id = ? AND (s.deleted_at IS NOT NULL OR w.deleted_at IS NOT NULL)`,
    )
    .all(projectId) as Array<{ id: string }>;
  return new Set(rows.map((r) => r.id));
}

function sessionsOfProject(db: Db, projectId: string): SessionRow[] {
  return db
    .prepare(
      `SELECT s.id AS id, s.name AS name, s.workspace_id AS workspaceId,
              (s.deleted_at IS NOT NULL OR w.deleted_at IS NOT NULL) AS archived
         FROM sessions s JOIN workspaces w ON w.id = s.workspace_id
        WHERE w.project_id = ? ORDER BY s.created_at, s.id`,
    )
    .all(projectId) as SessionRow[];
}

function workspacesOfProject(db: Db, projectId: string): WorkspaceRow[] {
  return db
    .prepare(
      `SELECT id, name, (deleted_at IS NOT NULL) AS archived FROM workspaces WHERE project_id = ? ORDER BY rowid`,
    )
    .all(projectId) as WorkspaceRow[];
}

export function costSummary(db: Db, store: UsageStore, projectId: string): CostSummary {
  const archived = archivedSessionIds(db, projectId);
  const workspaces: Record<string, UsageAggregate> = {};
  for (const w of workspacesOfProject(db, projectId)) {
    workspaces[w.id] = store.aggregate({ kind: 'workspace', id: w.id }, false, archived);
  }
  const sessions: Record<string, UsageAggregate> = {};
  for (const s of sessionsOfProject(db, projectId)) {
    sessions[s.id] = store.aggregate({ kind: 'session', id: s.id }, true);
  }
  return { workspaces, project: store.aggregate({ kind: 'project', id: projectId }, false, archived), sessions };
}

// Breakdown for project details (015 D8): per workspace with its sessions, archived ones only when asked.
// The total is the project aggregate with the same filter, so it equals the sum of the workspace rows.
export function costBreakdown(db: Db, store: UsageStore, projectId: string, includeArchived: boolean): CostBreakdown {
  const archived = archivedSessionIds(db, projectId);
  const sessions = sessionsOfProject(db, projectId);
  const rows: CostBreakdownRow[] = [];
  for (const w of workspacesOfProject(db, projectId)) {
    const wArchived = w.archived === 1;
    if (wArchived && !includeArchived) continue;
    rows.push({
      kind: 'workspace',
      id: w.id,
      name: w.name,
      workspaceId: w.id,
      archived: wArchived,
      aggregate: store.aggregate({ kind: 'workspace', id: w.id }, includeArchived, archived),
    });
    for (const s of sessions) {
      if (s.workspaceId !== w.id) continue;
      const sArchived = s.archived === 1;
      if (sArchived && !includeArchived) continue;
      rows.push({
        kind: 'session',
        id: s.id,
        name: s.name,
        workspaceId: w.id,
        archived: sArchived,
        aggregate: store.aggregate({ kind: 'session', id: s.id }, true),
      });
    }
  }
  return { rows, total: store.aggregate({ kind: 'project', id: projectId }, includeArchived, archived) };
}
