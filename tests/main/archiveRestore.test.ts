import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/main/db/migrate';
import { archiveProjectTree, listArchivedProjects, restoreProject, restoreWorkspace } from '../../src/main/projects/archiveRestore';
import { overlaps, type Rect } from '../../src/shared/canvasLayout';

const CREATED = '2026-12-01T00:00:00.000Z';
const EARLIER = '2026-12-02T00:00:00.000Z';
const ARCHIVE_AT = '2026-12-03T00:00:00.000Z';

function setup(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  db.prepare("INSERT INTO harness_profiles (id, name, command) VALUES ('h', 'H', 'h')").run();
  db.prepare("INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p', 'P', 'h', ?)").run(CREATED);
  return db;
}

function workspace(db: Database.Database, id: string, rect: Rect, deletedAt: string | null = null): void {
  db.prepare(
    `INSERT INTO workspaces (id, project_id, name, harness_profile_id, x, y, width, height, created_at, deleted_at)
     VALUES (?, 'p', ?, 'h', ?, ?, ?, ?, ?, ?)`,
  ).run(id, id, rect.x, rect.y, rect.width, rect.height, CREATED, deletedAt);
}

function session(db: Database.Database, id: string, workspaceId: string, deletedAt: string | null = null): void {
  db.prepare(
    `INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at, deleted_at)
     VALUES (?, ?, 'h', ?, ?, 'exited', 0, ?, ?)`,
  ).run(id, workspaceId, id, `seh-${id}`, CREATED, deletedAt);
}

const deletedAtOf = (db: Database.Database, table: 'projects' | 'workspaces' | 'sessions', id: string): string | null =>
  (db.prepare(`SELECT deleted_at AS d FROM ${table} WHERE id = ?`).get(id) as { d: string | null }).d;

const geometryOf = (db: Database.Database, id: string): Rect =>
  db.prepare('SELECT x, y, width, height FROM workspaces WHERE id = ?').get(id) as Rect;

describe('archive project (019): one timestamp for the whole tree', () => {
  it('stamps the project, its live workspaces and live sessions; earlier archived rows keep their own timestamp', () => {
    const db = setup();
    workspace(db, 'w1', { x: 0, y: 0, width: 320, height: 200 });
    workspace(db, 'w2', { x: 400, y: 0, width: 320, height: 200 }, EARLIER);
    session(db, 's1', 'w1');
    session(db, 's2', 'w1', EARLIER);
    session(db, 's3', 'w2', EARLIER);

    expect(archiveProjectTree(db, 'p', ARCHIVE_AT)).toEqual({ workspaces: 1, sessions: 1 });

    expect(deletedAtOf(db, 'projects', 'p')).toBe(ARCHIVE_AT);
    expect(deletedAtOf(db, 'workspaces', 'w1')).toBe(ARCHIVE_AT);
    expect(deletedAtOf(db, 'sessions', 's1')).toBe(ARCHIVE_AT);
    expect(deletedAtOf(db, 'workspaces', 'w2')).toBe(EARLIER);
    expect(deletedAtOf(db, 'sessions', 's2')).toBe(EARLIER);
  });
});

describe('restore (019): only rows archived together come back', () => {
  it('restoring a project brings back its tree and leaves earlier archived workspaces and sessions archived', () => {
    const db = setup();
    workspace(db, 'w1', { x: 0, y: 0, width: 320, height: 200 });
    workspace(db, 'w2', { x: 400, y: 0, width: 320, height: 200 }, EARLIER);
    session(db, 's1', 'w1');
    session(db, 's2', 'w2', EARLIER);
    archiveProjectTree(db, 'p', ARCHIVE_AT);

    expect(restoreProject(db, 'p')).toEqual({ status: 'restored', workspaces: 1, sessions: 1, moved: [] });

    expect(deletedAtOf(db, 'projects', 'p')).toBeNull();
    expect(deletedAtOf(db, 'workspaces', 'w1')).toBeNull();
    expect(deletedAtOf(db, 'sessions', 's1')).toBeNull();
    expect(deletedAtOf(db, 'workspaces', 'w2')).toBe(EARLIER);
    expect(deletedAtOf(db, 'sessions', 's2')).toBe(EARLIER);
  });

  it('restoring a workspace brings back only the sessions archived with it', () => {
    const db = setup();
    workspace(db, 'w1', { x: 0, y: 0, width: 320, height: 200 }, ARCHIVE_AT);
    session(db, 's1', 'w1', ARCHIVE_AT);
    session(db, 's2', 'w1', EARLIER);

    expect(restoreWorkspace(db, 'w1')).toEqual({ status: 'restored', workspaces: 1, sessions: 1, moved: [] });

    expect(deletedAtOf(db, 'workspaces', 'w1')).toBeNull();
    expect(deletedAtOf(db, 'sessions', 's1')).toBeNull();
    expect(deletedAtOf(db, 'sessions', 's2')).toBe(EARLIER);
  });

  it('a workspace cannot be restored while its project is archived', () => {
    const db = setup();
    workspace(db, 'w1', { x: 0, y: 0, width: 320, height: 200 });
    archiveProjectTree(db, 'p', ARCHIVE_AT);

    expect(() => restoreWorkspace(db, 'w1')).toThrow('Restore the project first.');
    expect(deletedAtOf(db, 'workspaces', 'w1')).toBe(ARCHIVE_AT);
  });

  it('restoring an item that is not archived changes nothing and reports so', () => {
    const db = setup();
    workspace(db, 'w1', { x: 0, y: 0, width: 320, height: 200 });
    session(db, 's1', 'w1');

    expect(restoreProject(db, 'p')).toEqual({ status: 'not-archived' });
    expect(restoreWorkspace(db, 'w1')).toEqual({ status: 'not-archived' });
    expect(deletedAtOf(db, 'sessions', 's1')).toBeNull();
  });

  it('a restored frame keeps its saved rectangle when free', () => {
    const db = setup();
    workspace(db, 'live', { x: 0, y: 0, width: 320, height: 200 });
    workspace(db, 'w1', { x: 400, y: 0, width: 320, height: 200 }, ARCHIVE_AT);

    expect(restoreWorkspace(db, 'w1').status).toBe('restored');
    expect(geometryOf(db, 'w1')).toEqual({ x: 400, y: 0, width: 320, height: 200 });
  });

  it('a restored frame whose saved spot is taken moves to a free spot and overlaps no live frame', () => {
    const db = setup();
    workspace(db, 'live', { x: 0, y: 0, width: 320, height: 200 });
    workspace(db, 'w1', { x: 40, y: 40, width: 320, height: 200 }, ARCHIVE_AT);

    const outcome = restoreWorkspace(db, 'w1');
    expect(outcome).toMatchObject({ status: 'restored', moved: ['w1'] });
    const moved = geometryOf(db, 'w1');
    expect(overlaps(moved, geometryOf(db, 'live'))).toBe(false);
    expect(moved.width).toBe(320);
    expect(moved.height).toBe(200);
  });

  it('a failed restore leaves every row unchanged', () => {
    const db = setup();
    workspace(db, 'w1', { x: 0, y: 0, width: 320, height: 200 }, ARCHIVE_AT);
    session(db, 's1', 'w1', ARCHIVE_AT);
    db.exec('CREATE TRIGGER fail_restore BEFORE UPDATE OF deleted_at ON workspaces BEGIN SELECT RAISE(ABORT, "disk gone"); END;');

    expect(() => restoreWorkspace(db, 'w1')).toThrow('disk gone');
    expect(deletedAtOf(db, 'workspaces', 'w1')).toBe(ARCHIVE_AT);
    expect(deletedAtOf(db, 'sessions', 's1')).toBe(ARCHIVE_AT);
  });
});

describe('archived projects list (019)', () => {
  it('lists archived projects newest first with the workspaces and sessions archived with them', () => {
    const db = setup();
    db.prepare("INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('q', 'Q', 'h', ?)").run(CREATED);
    workspace(db, 'w1', { x: 0, y: 0, width: 320, height: 200 });
    session(db, 's1', 'w1');
    session(db, 's2', 'w1');
    archiveProjectTree(db, 'p', EARLIER);
    archiveProjectTree(db, 'q', ARCHIVE_AT);

    expect(listArchivedProjects(db)).toEqual([
      { id: 'q', name: 'Q', archivedAt: ARCHIVE_AT, workspaces: 0, sessions: 0 },
      { id: 'p', name: 'P', archivedAt: EARLIER, workspaces: 1, sessions: 2 },
    ]);
  });
});
