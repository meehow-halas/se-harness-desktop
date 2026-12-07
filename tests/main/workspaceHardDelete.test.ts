import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { hardDeleteWorkspace, workspaceCounts } from '../../src/main/projects/workspaceHardDelete';

let dir: string;
let db: Db;

function count(sql: string): number {
  const row: unknown = db.prepare(sql).get();
  if (typeof row === 'object' && row !== null && 'n' in row && typeof row.n === 'number') return row.n;
  throw new Error(`count query returned no number: ${sql}`);
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-ws-hard-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('h', 'H', 'h')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P1', 'h', '2026-12-01T00:00:00.000Z')`).run();
  // w1 is archived, w2 is a second, live workspace of the same project, w3 is archived with a running session.
  const ws = (id: string, deleted: string | null) =>
    db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at, deleted_at) VALUES (?, 'p1', ?, 'h', '2026-12-01T00:00:00.000Z', ?)`).run(id, id, deleted);
  ws('w1', '2026-12-03T00:00:00.000Z');
  ws('w2', null);
  ws('w3', '2026-12-03T00:00:00.000Z');
  const sess = (id: string, wsId: string, status: string, deleted: string | null) =>
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at, deleted_at)
                VALUES (?, ?, 'h', ?, ?, ?, 0, '2026-12-01T00:00:00.000Z', ?)`).run(id, wsId, id, `seh-${id}`, status, deleted);
  sess('a', 'w1', 'exited', '2026-12-02T00:00:00.000Z');
  sess('b', 'w1', 'exited', '2026-12-02T00:00:00.000Z');
  sess('c', 'w2', 'running', null);
  sess('d', 'w2', 'exited', null);
  sess('e', 'w3', 'running', '2026-12-03T00:00:00.000Z');
  db.prepare(`INSERT INTO session_output (session_id, body, captured_at) VALUES ('a', 'x', '2026-12-01T00:00:00.000Z'), ('c', 'y', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO session_thumbnails (session_id, text, captured_at) VALUES ('a', 't', '2026-12-01T00:00:00.000Z'), ('c', 'u', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO session_turns (session_id, ended_at, last_reply) VALUES ('a', '2026-12-01T00:00:00.000Z', 'r'), ('c', '2026-12-01T00:00:00.000Z', 's')`).run();
  db.prepare(`INSERT INTO status_tokens (token_hash, session_id) VALUES ('ha', 'a'), ('hc', 'c')`).run();
  // b->c and d->a touch w1; c->d is between two w2 sessions and must survive.
  db.prepare(`INSERT INTO agent_links (child_id, orchestrator_id) VALUES ('b', 'c'), ('d', 'a'), ('c', 'd')`).run();
  const usage = (wsId: string, sessionId: string) =>
    db.prepare(`INSERT INTO usage_records (ts, project_id, project_name, workspace_id, workspace_name, session_id, session_name, harness, provider, model, model_source, input_tokens, output_tokens, cache_read_tokens, cache_write_5m_tokens, cache_write_1h_tokens, cache_write_unknown_tokens, context_tier, mode, source) VALUES ('2026-12-01T00:00:00.000Z','p1','P1',?,?,?,?,'omp','anthropic','m','config',1,1,0,0,0,0,'base','standard','estimate')`).run(wsId, wsId, sessionId, sessionId);
  usage('w1', 'a');
  usage('w2', 'c');
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('permanent delete of an archived workspace (028)', () => {
  it('counts the sessions and the archived ones of the workspace', () => {
    expect(workspaceCounts(db, 'w1')).toEqual({ sessions: 2, archived: 2 });
    expect(workspaceCounts(db, 'w2')).toEqual({ sessions: 2, archived: 0 });
  });

  it('removes every row of the workspace and its sessions, and keeps the second workspace intact', () => {
    hardDeleteWorkspace(db, 'w1');
    expect(count(`SELECT COUNT(*) AS n FROM workspaces WHERE id = 'w1'`)).toBe(0);
    expect(count(`SELECT COUNT(*) AS n FROM sessions WHERE workspace_id = 'w1'`)).toBe(0);
    expect(count(`SELECT COUNT(*) AS n FROM session_output WHERE session_id = 'a'`)).toBe(0);
    expect(count(`SELECT COUNT(*) AS n FROM session_thumbnails WHERE session_id = 'a'`)).toBe(0);
    expect(count(`SELECT COUNT(*) AS n FROM session_turns WHERE session_id = 'a'`)).toBe(0);
    expect(count(`SELECT COUNT(*) AS n FROM status_tokens WHERE session_id = 'a'`)).toBe(0);
    expect(count(`SELECT COUNT(*) AS n FROM agent_links WHERE child_id IN ('a','b') OR orchestrator_id IN ('a','b')`)).toBe(0);
    expect(count(`SELECT COUNT(*) AS n FROM usage_records WHERE workspace_id = 'w1'`)).toBe(0);
    // w2 keeps its workspace, sessions, output, thumbnails, turns, tokens, its own link and usage; the project stays.
    expect(count(`SELECT COUNT(*) AS n FROM workspaces WHERE id = 'w2'`)).toBe(1);
    expect(count(`SELECT COUNT(*) AS n FROM sessions WHERE workspace_id = 'w2'`)).toBe(2);
    expect(count(`SELECT COUNT(*) AS n FROM session_output WHERE session_id = 'c'`)).toBe(1);
    expect(count(`SELECT COUNT(*) AS n FROM session_thumbnails WHERE session_id = 'c'`)).toBe(1);
    expect(count(`SELECT COUNT(*) AS n FROM session_turns WHERE session_id = 'c'`)).toBe(1);
    expect(count(`SELECT COUNT(*) AS n FROM status_tokens WHERE session_id = 'c'`)).toBe(1);
    expect(count(`SELECT COUNT(*) AS n FROM agent_links WHERE child_id = 'c' AND orchestrator_id = 'd'`)).toBe(1);
    expect(count(`SELECT COUNT(*) AS n FROM usage_records WHERE workspace_id = 'w2'`)).toBe(1);
    expect(count(`SELECT COUNT(*) AS n FROM projects WHERE id = 'p1'`)).toBe(1);
  });

  it('refuses a live workspace, an unknown id and a workspace with a running session, and removes nothing', () => {
    const before = count('SELECT COUNT(*) AS n FROM usage_records');
    expect(() => hardDeleteWorkspace(db, 'w2')).toThrow(/not archived/);
    expect(() => hardDeleteWorkspace(db, 'nope')).toThrow(/does not exist/);
    expect(() => hardDeleteWorkspace(db, 'w3')).toThrow(/running session/);
    expect(count(`SELECT COUNT(*) AS n FROM workspaces WHERE id IN ('w2','w3')`)).toBe(2);
    expect(count(`SELECT COUNT(*) AS n FROM sessions WHERE workspace_id = 'w3'`)).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM usage_records')).toBe(before);
  });

  it('rolls back every row when the store fails in the middle of the delete', () => {
    db.exec(`CREATE TRIGGER fail_usage BEFORE DELETE ON usage_records BEGIN SELECT RAISE(ABORT, 'boom'); END;`);
    const sessionsBefore = count('SELECT COUNT(*) AS n FROM sessions');
    const outputBefore = count('SELECT COUNT(*) AS n FROM session_output');
    const linksBefore = count('SELECT COUNT(*) AS n FROM agent_links');
    const usageBefore = count(`SELECT COUNT(*) AS n FROM usage_records WHERE workspace_id = 'w1'`);
    expect(() => hardDeleteWorkspace(db, 'w1')).toThrow();
    expect(count(`SELECT COUNT(*) AS n FROM workspaces WHERE id = 'w1'`)).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM sessions')).toBe(sessionsBefore);
    expect(count('SELECT COUNT(*) AS n FROM session_output')).toBe(outputBefore);
    expect(count('SELECT COUNT(*) AS n FROM agent_links')).toBe(linksBefore);
    expect(count(`SELECT COUNT(*) AS n FROM usage_records WHERE workspace_id = 'w1'`)).toBe(usageBefore);
    expect(count(`SELECT COUNT(*) AS n FROM session_thumbnails WHERE session_id = 'a'`)).toBe(1);
  });
});
