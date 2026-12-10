import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { hardDeleteArchivedSession, restoreSession } from '../../src/main/sessions/sessionArchiveRestore';

let dir: string;
let db: Db;

function count(sql: string, params: Record<string, string> = {}): number {
  const row: unknown = db.prepare(sql).get(params);
  if (typeof row === 'object' && row !== null && 'n' in row && typeof row.n === 'number') return row.n;
  throw new Error(`count query returned no number: ${sql}`);
}

function deletedAt(sessionId: string): string | null {
  const row = db.prepare('SELECT deleted_at FROM sessions WHERE id = ?').get(sessionId) as { deleted_at: string | null };
  return row.deleted_at;
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-session-archive-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('h', 'H', 'h')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P1', 'h', '2026-12-01T00:00:00.000Z')`).run();
  // w1 is live, w2 is archived (its sessions were archived with it).
  const ws = (id: string, deleted: string | null) =>
    db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at, deleted_at) VALUES (?, 'p1', ?, 'h', '2026-12-01T00:00:00.000Z', ?)`).run(id, id, deleted);
  ws('w1', null);
  ws('w2', '2026-12-03T00:00:00.000Z');
  const sess = (id: string, wsId: string, status: string, deleted: string | null) =>
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at, deleted_at)
                VALUES (?, ?, 'h', ?, ?, ?, 0, '2026-12-01T00:00:00.000Z', ?)`).run(id, wsId, id, `seh-${id}`, status, deleted);
  sess('a', 'w1', 'exited', '2026-12-02T00:00:00.000Z'); // archived, live workspace: restorable
  sess('b', 'w1', 'exited', null); // live
  sess('c', 'w2', 'exited', '2026-12-03T00:00:00.000Z'); // archived with its workspace: not restorable alone
  sess('d', 'w1', 'exited', '2026-12-02T00:00:00.000Z'); // archived, to be deleted permanently
  db.prepare(`INSERT INTO session_output (session_id, body, captured_at) VALUES ('a', 'x', '2026-12-01T00:00:00.000Z'), ('d', 'y', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO session_turns (session_id, ended_at, last_reply) VALUES ('d', '2026-12-01T00:00:00.000Z', 'r')`).run();
  db.prepare(`INSERT INTO status_tokens (token_hash, session_id) VALUES ('hd', 'd')`).run();
  db.prepare(`INSERT INTO agent_links (child_id, orchestrator_id) VALUES ('d', 'b')`).run();
  db.prepare(
    `INSERT INTO usage_records (ts, project_id, project_name, workspace_id, workspace_name, session_id, session_name, harness, provider, model, model_source, input_tokens, output_tokens, cache_read_tokens, cache_write_5m_tokens, cache_write_1h_tokens, cache_write_unknown_tokens, context_tier, mode, source)
     VALUES ('2026-12-01T00:00:00.000Z','p1','P1','w1','w1','d','d','omp','anthropic','m','config',1,1,0,0,0,0,'base','standard','estimate')`,
  ).run();
  db.prepare(
    `INSERT INTO usage_records (ts, project_id, project_name, workspace_id, workspace_name, session_id, session_name, harness, provider, model, model_source, input_tokens, output_tokens, cache_read_tokens, cache_write_5m_tokens, cache_write_1h_tokens, cache_write_unknown_tokens, context_tier, mode, source)
     VALUES ('2026-12-01T00:00:00.000Z','p1','P1','w1','w1','b','b','omp','anthropic','m','config',1,1,0,0,0,0,'base','standard','estimate')`,
  ).run();
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('restore of an archived session (048)', () => {
  it('clears the archive mark and keeps the stored output and cost rows', () => {
    expect(restoreSession(db, 'a')).toEqual({ status: 'restored' });
    expect(deletedAt('a')).toBeNull();
    expect(count('SELECT COUNT(*) AS n FROM session_output WHERE session_id = @id', { id: 'a' })).toBe(1);
  });

  it('is a no-op report for a session that is not archived', () => {
    expect(restoreSession(db, 'b')).toEqual({ status: 'not-archived' });
  });

  it('refuses a session whose workspace is archived, and changes nothing', () => {
    expect(() => restoreSession(db, 'c')).toThrow('Restore the workspace first.');
    expect(deletedAt('c')).toBe('2026-12-03T00:00:00.000Z');
  });

  it('refuses an unknown session', () => {
    expect(() => restoreSession(db, 'missing')).toThrow('Session missing does not exist');
  });
});

describe('permanent delete of an archived session (048)', () => {
  it('removes the session, its stored output, its cost and turn rows, and its links', () => {
    expect(hardDeleteArchivedSession(db, 'd')).toEqual({ output: 1, turns: 1, usage: 1 });
    expect(count('SELECT COUNT(*) AS n FROM sessions WHERE id = @id', { id: 'd' })).toBe(0);
    expect(count('SELECT COUNT(*) AS n FROM session_output WHERE session_id = @id', { id: 'd' })).toBe(0);
    expect(count('SELECT COUNT(*) AS n FROM usage_records WHERE session_id = @id', { id: 'd' })).toBe(0);
    expect(count('SELECT COUNT(*) AS n FROM agent_links WHERE child_id = @id', { id: 'd' })).toBe(0);
  });

  it('leaves other sessions and their cost rows in place', () => {
    hardDeleteArchivedSession(db, 'd');
    expect(count('SELECT COUNT(*) AS n FROM sessions WHERE id = @id', { id: 'b' })).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM usage_records WHERE session_id = @id', { id: 'b' })).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM session_output WHERE session_id = @id', { id: 'a' })).toBe(1);
  });

  it('rejects a session that is not archived and removes nothing', () => {
    expect(() => hardDeleteArchivedSession(db, 'b')).toThrow('The session is not archived');
    expect(count('SELECT COUNT(*) AS n FROM sessions WHERE id = @id', { id: 'b' })).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM usage_records WHERE session_id = @id', { id: 'b' })).toBe(1);
  });
});
