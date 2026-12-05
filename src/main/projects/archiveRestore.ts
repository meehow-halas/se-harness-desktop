import type { Db } from '../db/database';
import { findFreePosition, isFree, type Frame, type Rect } from '../../shared/canvasLayout';

// Archive and restore of projects and workspaces (019). Soft delete stays on `deleted_at`. Items archived together
// carry the same `deleted_at` value, and restore clears exactly that value. Pure SQL; the caller stops sessions first.

export type RestoreOutcome =
  | { status: 'restored'; workspaces: number; sessions: number; moved: string[] }
  | { status: 'not-archived' };

export interface ArchivedProjectRow {
  id: string;
  name: string;
  archivedAt: string;
  workspaces: number;
  sessions: number;
}

interface WorkspaceGeometryRow extends Rect {
  id: string;
  deleted_at: string | null;
}

// Places a restored frame: its saved rectangle when free among the live frames, else the first free position.
// Returns the moved position, or null when the saved one was kept.
function placeRestored(db: Db, projectId: string, workspaceId: string, saved: Rect): { x: number; y: number } | null {
  const frames = db
    .prepare('SELECT id, x, y, width, height FROM workspaces WHERE project_id = ? AND deleted_at IS NULL')
    .all(projectId) as Frame[];
  if (isFree(frames, workspaceId, saved)) return null;
  const right = frames.reduce((max, f) => Math.max(max, f.x + f.width), saved.width);
  const bottom = frames.reduce((max, f) => Math.max(max, f.y + f.height), saved.height);
  // The search area reaches past every live frame by one frame size, so a free spot exists inside it.
  return findFreePosition(frames, { width: saved.width, height: saved.height }, { x: 0, y: 0, width: right + saved.width, height: bottom + saved.height });
}

function setPosition(db: Db, workspaceId: string, pos: { x: number; y: number }): void {
  db.prepare('UPDATE workspaces SET x = ?, y = ? WHERE id = ?').run(pos.x, pos.y, workspaceId);
}

// Restore one workspace with the sessions archived together with it. Refused while its project is archived.
export function restoreWorkspace(db: Db, workspaceId: string): RestoreOutcome {
  const w = db
    .prepare('SELECT id, project_id, x, y, width, height, deleted_at FROM workspaces WHERE id = ?')
    .get(workspaceId) as (WorkspaceGeometryRow & { project_id: string }) | undefined;
  if (!w) throw new Error(`Workspace ${workspaceId} does not exist`);
  if (w.deleted_at === null) return { status: 'not-archived' };
  const project = db.prepare('SELECT deleted_at FROM projects WHERE id = ?').get(w.project_id) as
    | { deleted_at: string | null }
    | undefined;
  if (project?.deleted_at) throw new Error('Restore the project first.');
  return db.transaction((): RestoreOutcome => {
    const sessions = db
      .prepare('UPDATE sessions SET deleted_at = NULL WHERE workspace_id = ? AND deleted_at = ?')
      .run(w.id, w.deleted_at).changes;
    const pos = placeRestored(db, w.project_id, w.id, w);
    if (pos) setPosition(db, w.id, pos);
    db.prepare('UPDATE workspaces SET deleted_at = NULL WHERE id = ?').run(w.id);
    return { status: 'restored', workspaces: 1, sessions, moved: pos ? [w.id] : [] };
  })();
}

// Restore one project with the workspaces and sessions archived together with it (same timestamp). Earlier archived
// workspaces and sessions stay archived.
export function restoreProject(db: Db, projectId: string): RestoreOutcome {
  const p = db.prepare('SELECT deleted_at FROM projects WHERE id = ?').get(projectId) as
    | { deleted_at: string | null }
    | undefined;
  if (!p) throw new Error(`Project ${projectId} does not exist`);
  if (p.deleted_at === null) return { status: 'not-archived' };
  const at = p.deleted_at;
  return db.transaction((): RestoreOutcome => {
    const workspaces = db
      .prepare('SELECT id, x, y, width, height FROM workspaces WHERE project_id = ? AND deleted_at = ? ORDER BY rowid')
      .all(projectId, at) as WorkspaceGeometryRow[];
    const moved: string[] = [];
    let sessions = 0;
    for (const w of workspaces) {
      sessions += db
        .prepare('UPDATE sessions SET deleted_at = NULL WHERE workspace_id = ? AND deleted_at = ?')
        .run(w.id, at).changes;
      const pos = placeRestored(db, projectId, w.id, w);
      if (pos) {
        setPosition(db, w.id, pos);
        moved.push(w.id);
      }
      db.prepare('UPDATE workspaces SET deleted_at = NULL WHERE id = ?').run(w.id);
    }
    db.prepare('UPDATE projects SET deleted_at = NULL WHERE id = ?').run(projectId);
    return { status: 'restored', workspaces: workspaces.length, sessions, moved };
  })();
}

// Archive the live workspaces and sessions of a project together with the project, with one timestamp. Running
// sessions must be stopped by the caller first (their output stored).
export function archiveProjectTree(db: Db, projectId: string, at: string): { workspaces: number; sessions: number } {
  return db.transaction(() => {
    const sessions = db
      .prepare(
        `UPDATE sessions SET deleted_at = @at WHERE deleted_at IS NULL
           AND workspace_id IN (SELECT id FROM workspaces WHERE project_id = @p AND deleted_at IS NULL)`,
      )
      .run({ at, p: projectId }).changes;
    const workspaces = db
      .prepare('UPDATE workspaces SET deleted_at = @at WHERE project_id = @p AND deleted_at IS NULL')
      .run({ at, p: projectId }).changes;
    db.prepare('UPDATE projects SET deleted_at = @at WHERE id = @p AND deleted_at IS NULL').run({ at, p: projectId });
    return { workspaces, sessions };
  })();
}

// Archived projects, newest archive first. Counts are the workspaces and sessions archived together with the project.
export function listArchivedProjects(db: Db): ArchivedProjectRow[] {
  return db
    .prepare(
      `SELECT p.id AS id, p.name AS name, p.deleted_at AS archivedAt,
              (SELECT COUNT(*) FROM workspaces w WHERE w.project_id = p.id AND w.deleted_at = p.deleted_at) AS workspaces,
              (SELECT COUNT(*) FROM sessions s JOIN workspaces w ON w.id = s.workspace_id
                 WHERE w.project_id = p.id AND s.deleted_at = p.deleted_at) AS sessions
         FROM projects p
        WHERE p.deleted_at IS NOT NULL
        ORDER BY p.deleted_at DESC, p.rowid DESC`,
    )
    .all() as ArchivedProjectRow[];
}
