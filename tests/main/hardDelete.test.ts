import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { hardDeleteProject, projectCounts } from '../../src/main/projects/hardDelete';
import { archiveSession } from '../../src/main/sessions/archiveFlow';

let dir: string;
let db: Db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-hard-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('h', 'H', 'h')`).run();
  for (const [pid, name] of [['p1', 'P1'], ['p2', 'P2']] as const) {
    db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES (?, ?, 'h', '2026-12-01T00:00:00.000Z')`).run(pid, name);
  }
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w1', 'p1', 'W1', 'h', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w2', 'p2', 'W2', 'h', '2026-12-01T00:00:00.000Z')`).run();
  const sess = (id: string, ws: string, status: string, deleted: string | null) =>
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at, deleted_at)
                VALUES (?, ?, 'h', ?, ?, ?, 0, '2026-12-01T00:00:00.000Z', ?)`).run(id, ws, id, `seh-${id}`, status, deleted);
  sess('a', 'w1', 'running', null);
  sess('b', 'w1', 'exited', '2026-12-02T00:00:00.000Z');
  sess('c', 'w2', 'running', null);
  db.prepare(`INSERT INTO session_output (session_id, body, captured_at) VALUES ('a', 'x', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO usage_records (ts, project_id, project_name, workspace_id, workspace_name, session_id, session_name, harness, provider, model, model_source, input_tokens, output_tokens, cache_read_tokens, cache_write_5m_tokens, cache_write_1h_tokens, cache_write_unknown_tokens, context_tier, mode, source) VALUES ('2026-12-01T00:00:00.000Z','p1','P1','w1','W1','a','a','omp','anthropic','m','config',1,1,0,0,0,0,'base','standard','estimate')`).run();
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('hard delete of a project (014)', () => {
  it('counts the workspaces, sessions, archived and running sessions of the project only', () => {
    expect(projectCounts(db, 'p1')).toEqual({ workspaces: 1, sessions: 2, archived: 1, running: 1 });
  });

  it('removes the project, its workspaces, sessions, stored output and usage, and nothing of another project', () => {
    hardDeleteProject(db, 'p1');
    const count = (sql: string) => (db.prepare(sql).get() as { n: number }).n;
    expect(count("SELECT COUNT(*) AS n FROM projects WHERE id = 'p1'")).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM workspaces WHERE project_id = 'p1'")).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM sessions WHERE id IN ('a', 'b')")).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM session_output")).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM usage_records WHERE project_id = 'p1'")).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM projects WHERE id = 'p2'")).toBe(1);
    expect(count("SELECT COUNT(*) AS n FROM sessions WHERE id = 'c'")).toBe(1);
  });

  it('a failure in the transaction removes nothing', () => {
    db.exec(`CREATE TRIGGER fail_usage BEFORE DELETE ON usage_records BEGIN SELECT RAISE(ABORT, 'boom'); END;`);
    expect(() => hardDeleteProject(db, 'p1')).toThrow();
    expect((db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE id IN ('a','b')").get() as { n: number }).n).toBe(2);
    expect((db.prepare("SELECT COUNT(*) AS n FROM projects WHERE id = 'p1'").get() as { n: number }).n).toBe(1);
  });
});

describe('archive flow for a session (014)', () => {
  it('stores the scrollback before the tmux session is removed, and ends only a running session', async () => {
    const log: string[] = [];
    const deps = {
      end: async (id: string) => (log.push(`end ${id}`), {} as never),
      softDelete: (id: string) => (log.push(`softDelete ${id}`), true),
      output: { save: (id: string) => void log.push(`save ${id}`) },
      capture: async () => (log.push('capture'), 'screen'),
      removeTmux: async (n: string) => void log.push(`removeTmux ${n}`),
    };
    await archiveSession(deps, { id: 'x', tmuxName: 'seh-x', status: 'exited' } as never, '2026-12-02T00:00:00.000Z');
    expect(log).toEqual(['capture', 'save x', 'removeTmux seh-x', 'softDelete x']);
  });
});
