import type { Db } from '../db/database';

// Restore and permanent delete of one archived session (048). Pure SQL; the caller checks nothing else. Restore clears
// `deleted_at` only: no process starts, output and cost rows stay. The session limit (045) counts live sessions, so a
// restore is not checked against it here. A session whose workspace is archived is not restorable on its own.

export type SessionRestoreOutcome = { status: 'restored' } | { status: 'not-archived' };

function sessionRow(db: Db, sessionId: string): { workspace_id: string; deleted_at: string | null; status: string } | undefined {
  return db.prepare('SELECT workspace_id, deleted_at, status FROM sessions WHERE id = ?').get(sessionId) as
    | { workspace_id: string; deleted_at: string | null; status: string }
    | undefined;
}

function workspaceDeletedAt(db: Db, workspaceId: string): string | null {
  const row = db.prepare('SELECT deleted_at FROM workspaces WHERE id = ?').get(workspaceId) as { deleted_at: string | null } | undefined;
  if (!row) throw new Error(`Workspace ${workspaceId} does not exist`);
  return row.deleted_at;
}

export function restoreSession(db: Db, sessionId: string): SessionRestoreOutcome {
  const s = sessionRow(db, sessionId);
  if (!s) throw new Error(`Session ${sessionId} does not exist`);
  if (s.deleted_at === null) return { status: 'not-archived' };
  if (workspaceDeletedAt(db, s.workspace_id) !== null) {
    throw new Error('The workspace is archived. Restore the workspace first.');
  }
  db.prepare('UPDATE sessions SET deleted_at = NULL WHERE id = ?').run(sessionId);
  return { status: 'restored' };
}

// Throws unless the session exists, is archived and is not running. Lets the caller stop its shell only for a valid delete.
export function assertDeletableArchivedSession(db: Db, sessionId: string): void {
  const s = sessionRow(db, sessionId);
  if (!s) throw new Error(`Session ${sessionId} does not exist`);
  if (s.deleted_at === null) throw new Error('The session is not archived');
  if (s.status === 'running') throw new Error('The session is running');
}

export interface SessionCountsRemoved {
  output: number;
  turns: number;
  usage: number;
}

// Removes one archived session with its stored output, thumbnails, turns, status tokens, cost rows and orchestrator
// links, in one transaction. Refuses a session that does not exist, is not archived, or is running. No file is touched.
export function hardDeleteArchivedSession(db: Db, sessionId: string): SessionCountsRemoved {
  const run = db.transaction((): SessionCountsRemoved => {
    assertDeletableArchivedSession(db, sessionId);
    const output = db.prepare('DELETE FROM session_output WHERE session_id = ?').run(sessionId).changes;
    db.prepare('DELETE FROM session_thumbnails WHERE session_id = ?').run(sessionId);
    const turns = db.prepare('DELETE FROM session_turns WHERE session_id = ?').run(sessionId).changes;
    db.prepare('DELETE FROM status_tokens WHERE session_id = ?').run(sessionId);
    const usage = db.prepare('DELETE FROM usage_records WHERE session_id = ?').run(sessionId).changes;
    db.prepare("DELETE FROM artifacts WHERE scope_kind = 'session' AND scope_id = ?").run(sessionId);
    db.prepare('DELETE FROM agent_links WHERE child_id = ? OR orchestrator_id = ?').run(sessionId, sessionId);
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    return { output, turns, usage };
  });
  return run();
}
