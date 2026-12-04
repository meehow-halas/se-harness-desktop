import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { archiveList } from '../../src/main/projects/archiveList';

let dir: string;
let db: Db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-archlist-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('h', 'Claude Code', 'c')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'h', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w1', 'p1', 'Live', 'h', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at, deleted_at) VALUES ('w2', 'p1', 'Gone', 'h', '2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w3', 'p1', 'Empty', 'h', '2026-12-01T00:00:00.000Z')`).run();
  const sess = (id: string, ws: string, status: string, exit: number | null, deleted: string | null) =>
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, exit_code, kill_requested, created_at, deleted_at)
                VALUES (?, ?, 'h', ?, ?, ?, ?, 0, '2026-12-01T10:00:00.000Z', ?)`).run(id, ws, id, `seh-${id}`, status, exit, deleted);
  sess('live', 'w1', 'running', null, null);
  sess('ended', 'w1', 'exited', 7, null);
  sess('archived', 'w1', 'exited', 0, '2026-12-02T00:00:00.000Z');
  sess('inGone', 'w2', 'exited', null, '2026-12-02T00:00:00.000Z');
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('archive list of a project (014)', () => {
  it('groups by workspace; lists archived sessions and ended ones not yet archived; not running sessions', () => {
    const groups = archiveList(db, 'p1');
    const live = groups.find((g) => g.workspaceId === 'w1');
    expect(live?.workspaceArchived).toBe(false);
    expect(live?.sessions.map((s) => s.id).sort()).toEqual(['archived', 'ended']);
    expect(live?.sessions.find((s) => s.id === 'ended')).toMatchObject({ status: 'exited', exitCode: 7, archived: false, harnessName: 'Claude Code' });
    expect(live?.sessions.find((s) => s.id === 'archived')?.archived).toBe(true);
  });

  it('an archived workspace is listed with its archived sessions', () => {
    const gone = archiveList(db, 'p1').find((g) => g.workspaceId === 'w2');
    expect(gone).toMatchObject({ workspaceArchived: true });
    expect(gone?.sessions.map((s) => s.id)).toEqual(['inGone']);
  });

  it('a live workspace with no archived or ended session and no archive is not listed', () => {
    expect(archiveList(db, 'p1').some((g) => g.workspaceId === 'w3')).toBe(false);
  });
});
