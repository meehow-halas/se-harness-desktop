import type { Db } from '../db/database';

// Permanent delete of an archived workspace (028): the workspace and every row of its sessions in one transaction.
// Refuses a workspace that does not exist, is not archived, or has a running session; then nothing is removed.
// No file on disk is touched.
export interface WorkspaceCounts {
  sessions: number;
  archived: number;
}

function isWorkspaceCounts(row: unknown): row is WorkspaceCounts {
  return (
    typeof row === 'object' &&
    row !== null &&
    'sessions' in row &&
    typeof row.sessions === 'number' &&
    'archived' in row &&
    typeof row.archived === 'number'
  );
}

export function workspaceCounts(db: Db, workspaceId: string): WorkspaceCounts {
  const row: unknown = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM sessions WHERE workspace_id = @w) AS sessions,
              (SELECT COUNT(*) FROM sessions WHERE workspace_id = @w AND deleted_at IS NOT NULL) AS archived`,
    )
    .get({ w: workspaceId });
  if (!isWorkspaceCounts(row)) throw new Error('Could not count the workspace sessions');
  return row;
}

function isWorkspaceRow(row: unknown): row is { deleted_at: string | null } {
  return typeof row === 'object' && row !== null && 'deleted_at' in row && (row.deleted_at === null || typeof row.deleted_at === 'string');
}

function isRunningCount(row: unknown): row is { n: number } {
  return typeof row === 'object' && row !== null && 'n' in row && typeof row.n === 'number';
}

function isIdRow(row: unknown): row is { id: string } {
  return typeof row === 'object' && row !== null && 'id' in row && typeof row.id === 'string';
}

// Returns the counts and the ids of the removed sessions (the caller drops their per-session state after success).
export function hardDeleteWorkspace(db: Db, workspaceId: string): { counts: WorkspaceCounts; sessionIds: string[] } {
  const run = db.transaction(() => {
    const ws: unknown = db.prepare('SELECT deleted_at FROM workspaces WHERE id = ?').get(workspaceId);
    if (!isWorkspaceRow(ws)) throw new Error(`Workspace ${workspaceId} does not exist`);
    if (ws.deleted_at === null) throw new Error('The workspace is not archived');
    const running: unknown = db
      .prepare(`SELECT COUNT(*) AS n FROM sessions WHERE workspace_id = ? AND status = 'running'`)
      .get(workspaceId);
    if (!isRunningCount(running) || running.n > 0) throw new Error('The workspace has a running session');
    const counts = workspaceCounts(db, workspaceId);
    const sessionIds: string[] = db
      .prepare('SELECT id FROM sessions WHERE workspace_id = ?')
      .all(workspaceId)
      .flatMap((row: unknown) => (isIdRow(row) ? [row.id] : []));
    const inWorkspace = `SELECT id FROM sessions WHERE workspace_id = @w`;
    db.prepare(`DELETE FROM session_output WHERE session_id IN (${inWorkspace})`).run({ w: workspaceId });
    db.prepare(`DELETE FROM session_thumbnails WHERE session_id IN (${inWorkspace})`).run({ w: workspaceId });
    db.prepare(`DELETE FROM session_turns WHERE session_id IN (${inWorkspace})`).run({ w: workspaceId });
    db.prepare(`DELETE FROM status_tokens WHERE session_id IN (${inWorkspace})`).run({ w: workspaceId });
    db.prepare('DELETE FROM usage_records WHERE workspace_id = ?').run(workspaceId);
    // Artifacts (074) of the workspace and of its sessions.
    db.prepare(`DELETE FROM artifacts WHERE (scope_kind = 'workspace' AND scope_id = @w) OR (scope_kind = 'session' AND scope_id IN (${inWorkspace}))`).run({ w: workspaceId });
    // Orchestrator links (016) reference sessions on both sides; they go before the sessions.
    db.prepare(`DELETE FROM agent_links WHERE child_id IN (${inWorkspace}) OR orchestrator_id IN (${inWorkspace})`).run({
      w: workspaceId,
    });
    db.prepare('DELETE FROM sessions WHERE workspace_id = ?').run(workspaceId);
    db.prepare('DELETE FROM workspaces WHERE id = ?').run(workspaceId);
    return { counts, sessionIds };
  });
  return run();
}
