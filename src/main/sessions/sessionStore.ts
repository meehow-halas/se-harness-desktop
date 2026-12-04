import type { Db } from '../db/database';

export type SessionStatus = 'running' | 'exited';
export type ExitReason = 'killed' | 'lost';

export interface Session {
  id: string;
  workspaceId: string;
  harnessProfileId: string;
  name: string;
  model: string | null;
  initialPrompt: string | null;
  tmuxName: string;
  status: SessionStatus;
  exitCode: number | null;
  exitReason: ExitReason | null;
  killRequested: boolean;
  createdAt: string;
  endedAt: string | null;
  deletedAt: string | null;
  // The session's own working directory (006 D12); null: the workspace's directory.
  directory: string | null;
}

export interface NewSession {
  id: string;
  workspaceId: string;
  harnessProfileId: string;
  name: string;
  model: string | null;
  initialPrompt: string | null;
  tmuxName: string;
  createdAt: string;
  directory: string | null;
}

interface SessionRow {
  id: string;
  workspace_id: string;
  harness_profile_id: string;
  name: string;
  model: string | null;
  initial_prompt: string | null;
  tmux_name: string;
  status: SessionStatus;
  exit_code: number | null;
  exit_reason: ExitReason | null;
  kill_requested: number;
  created_at: string;
  ended_at: string | null;
  deleted_at: string | null;
  directory: string | null;
}

const toSession = (r: SessionRow): Session => ({
  id: r.id,
  workspaceId: r.workspace_id,
  harnessProfileId: r.harness_profile_id,
  name: r.name,
  model: r.model,
  initialPrompt: r.initial_prompt,
  tmuxName: r.tmux_name,
  status: r.status,
  exitCode: r.exit_code,
  exitReason: r.exit_reason,
  killRequested: r.kill_requested === 1,
  createdAt: r.created_at,
  endedAt: r.ended_at,
  deletedAt: r.deleted_at,
  directory: r.directory,
});

export class SessionStore {
  constructor(private readonly db: Db) {}

  get(id: string): Session | null {
    const row = this.db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
    return row ? toSession(row) : null;
  }

  listLive(): Session[] {
    const rows = this.db.prepare('SELECT * FROM sessions WHERE deleted_at IS NULL').all() as SessionRow[];
    return rows.map(toSession);
  }

  listForWorkspace(workspaceId: string): Session[] {
    const rows = this.db
      .prepare('SELECT * FROM sessions WHERE workspace_id = ? AND deleted_at IS NULL ORDER BY created_at, id')
      .all(workspaceId) as SessionRow[];
    return rows.map(toSession);
  }

  // Counts deleted sessions too, so a generated name is never handed out twice in one workspace.
  countForWorkspace(workspaceId: string): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM sessions WHERE workspace_id = ?')
      .get(workspaceId) as { n: number };
    return row.n;
  }

  // Soft delete (014): the session moves to the archive. The row, its usage records and its output stay.
  softDelete(id: string, at: string): boolean {
    const result = this.db.prepare('UPDATE sessions SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(at, id);
    return result.changes === 1;
  }

  insert(input: NewSession): Session {
    this.db
      .prepare(
        `INSERT INTO sessions (id, workspace_id, harness_profile_id, name, model, initial_prompt, tmux_name, status, kill_requested, created_at, directory)
         VALUES (@id, @workspaceId, @harnessProfileId, @name, @model, @initialPrompt, @tmuxName, 'running', 0, @createdAt, @directory)`,
      )
      .run(input);
    const session = this.get(input.id);
    if (!session) throw new Error(`Session ${input.id} was not stored`);
    return session;
  }

  rename(id: string, name: string): void {
    this.db.prepare('UPDATE sessions SET name = ? WHERE id = ?').run(name, id);
  }

  setKillRequested(id: string): void {
    this.db.prepare('UPDATE sessions SET kill_requested = 1 WHERE id = ?').run(id);
  }

  // Ends a running session. Reason null with a code is a harness exit; 'killed' follows End session; 'lost' has no code.
  end(id: string, outcome: { exitCode: number | null; exitReason: ExitReason | null }, endedAt: string): void {
    this.db
      .prepare(`UPDATE sessions SET status = ?, exit_code = ?, exit_reason = ?, ended_at = ? WHERE id = ? AND status = 'running'`)
      .run('exited', outcome.exitCode, outcome.exitReason, endedAt, id);
  }

  // Any exited session whose tmux session is gone becomes lost (no code), whatever its earlier reason.
  markLost(id: string, endedAt: string): void {
    this.db
      .prepare(
        `UPDATE sessions SET status = 'exited', exit_code = NULL, exit_reason = 'lost',
           ended_at = COALESCE(ended_at, ?) WHERE id = ?`,
      )
      .run(endedAt, id);
  }
}
