import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { SessionOutputStore } from '../../src/main/sessions/outputStore';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { UsageStore, type UsageRecord } from '../../src/main/usage/usageStore';

let dir: string;
let db: Db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-archive-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('p', 'H', 'h')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'p', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w1', 'p1', 'W', 'p', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at)
              VALUES ('s1', 'w1', 'p', 'S1', 'seh-s1', 'running', 0, '2026-12-01T10:00:00.000Z')`).run();
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function usage(sessionId: string, cost: number | null): UsageRecord {
  return {
    ts: '2026-12-01T10:00:00.000Z', projectId: 'p1', projectName: 'P', workspaceId: 'w1', workspaceName: 'W',
    sessionId, sessionName: sessionId, harness: 'cursor-agent', provider: 'anthropic', model: 'claude-sonnet-5-5',
    modelSource: 'log', inputTokens: 10, outputTokens: 1, cacheReadTokens: 0, cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0, cacheWriteUnknownTokens: 0, contextTier: 'base', mode: 'standard', source: 'log',
    costUsdEquiv: cost, priceVersion: cost === null ? null : '2026-11-30',
  };
}

describe('soft delete (014)', () => {
  it('a soft-deleted session keeps its row and is marked; deleting it twice changes nothing', () => {
    const sessions = new SessionStore(db);
    expect(sessions.softDelete('s1', '2026-12-02T00:00:00.000Z')).toBe(true);
    expect(sessions.get('s1')?.deletedAt).toBe('2026-12-02T00:00:00.000Z');
    expect(sessions.softDelete('s1', '2026-12-03T00:00:00.000Z')).toBe(false);
    expect(sessions.get('s1')?.deletedAt).toBe('2026-12-02T00:00:00.000Z');
  });

  it('usage records of an archived session stay, and count only when archived items are included', () => {
    new SessionStore(db).softDelete('s1', '2026-12-02T00:00:00.000Z');
    const store = new UsageStore(db);
    store.insert(usage('s1', 2));
    store.insert(usage('s2', 3));
    const archived = new Set(['s1']);
    expect(store.aggregate({ kind: 'project', id: 'p1' }, true, archived).costUsd).toBe(5);
    expect(store.aggregate({ kind: 'project', id: 'p1' }, false, archived).costUsd).toBe(3);
  });
});

describe('stored output (014)', () => {
  it('saves the capped scrollback and reads it back; a second save replaces the first', () => {
    const out = new SessionOutputStore(db);
    expect(out.get('s1')).toBeNull();
    expect(out.save('s1', 'first\nsecond', '2026-12-02T00:00:00.000Z')).toMatchObject({ body: 'first\nsecond', truncated: false });
    out.save('s1', 'only', '2026-12-03T00:00:00.000Z');
    expect(out.get('s1')).toEqual({ body: 'only', truncated: false, capturedAt: '2026-12-03T00:00:00.000Z' });
  });
});
