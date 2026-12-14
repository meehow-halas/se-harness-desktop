import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { IPC } from '../../src/shared/api';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { runMigrations } from '../../src/main/db/migrate';
import { registerProjectArchiveIpc, type ProjectArchiveDeps } from '../../src/main/projects/archiveProjectIpc';
import { ProjectStore } from '../../src/main/projects/projectStore';
import type { Session } from '../../src/main/sessions/sessionStore';

const CREATED = '2026-12-01T00:00:00.000Z';
const NOW = '2026-12-03T00:00:00.000Z';

function fakeIpc() {
  const handlers = new Map<string, (e: unknown, ...args: unknown[]) => unknown>();
  const target: IpcHandleTarget = { handle: (channel, listener) => void handlers.set(channel, listener) };
  return { target, call: async (channel: string, ...args: unknown[]) => handlers.get(channel)?.(null, ...args) };
}

// A real database with the real migrations and one project: workspace w1 with running session s1 and ended session s2.
function setup(options: { failStop?: boolean } = {}) {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  db.prepare("INSERT INTO harness_profiles (id, name, command) VALUES ('h', 'H', 'h')").run();
  db.prepare("INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p', 'P', 'h', ?)").run(CREATED);
  db.prepare(
    `INSERT INTO workspaces (id, project_id, name, harness_profile_id, x, y, width, height, created_at)
     VALUES ('w1', 'p', 'W1', 'h', 0, 0, 320, 200, ?)`,
  ).run(CREATED);
  db.prepare(
    `INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at)
     VALUES ('s1', 'w1', 'h', 'S1', 'seh-s1', 'running', 0, ?), ('s2', 'w1', 'h', 'S2', 'seh-s2', 'exited', 0, ?)`,
  ).run(CREATED, CREATED);

  const sessionRow = (id: string, status: Session['status']) =>
    ({ id, name: id, workspaceId: 'w1', harnessProfileId: 'h', tmuxName: `seh-${id}`, status, deletedAt: null }) as Session;
  const sessions = [sessionRow('s1', 'running'), sessionRow('s2', 'exited')];
  const log: string[] = [];
  // In-app shells (029): the order of their ends, against the rows that are still there.
  const shells: string[] = [];
  const forgotten: string[] = [];
  const notesForgotten: string[] = [];
  const projects = new ProjectStore(db, () => NOW);
  const deps: ProjectArchiveDeps = {
    db,
    projects,
    sessionsOf: (workspaceId) => (workspaceId === 'w1' ? sessions : []),
    flow: {
      end: async (id) => {
        log.push(`end ${id}`);
        if (options.failStop) throw new Error('tmux refused');
        return sessionRow(id, 'exited');
      },
      softDelete: () => true,
      output: { save: (id) => void log.push(`save ${id}`) },
      capture: async () => 'screen',
      removeTmux: async (name) => void log.push(`removeTmux ${name}`),
    },
    profileBuiltIn: () => null,
    now: () => NOW,
    forgetSession: (id) => void forgotten.push(id),
    forgetNotes: (id) => void notesForgotten.push(id),
    endShell: async (scope) => {
      shells.push(`${scope.kind} ${scope.id} rows:${(db.prepare('SELECT COUNT(*) AS n FROM workspaces').get() as { n: number }).n}`);
    },
  };
  const fake = fakeIpc();
  registerProjectArchiveIpc(fake.target, deps);
  return { db, log, shells, forgotten, notesForgotten, call: (channel: string, ...args: unknown[]) => fake.call(channel, ...args) };
}

const stamp = (db: Database.Database, table: 'projects' | 'workspaces' | 'sessions', id: string): string | null =>
  (db.prepare(`SELECT deleted_at AS d FROM ${table} WHERE id = ?`).get(id) as { d: string | null }).d;

describe('in-app shells end before the rows go (029) over IPC', () => {
  it('archiving a project ends the session shells (running or exited), then the workspace and project shells, while the rows are still there', async () => {
    const { call, shells } = setup();
    await call(IPC.projectArchive, 'p');
    expect(shells).toEqual(['session s1 rows:1', 'session s2 rows:1', 'workspace w1 rows:1', 'project p rows:1']);
  });

  it('deleting an archived workspace ends its shell before its rows are removed', async () => {
    const { db, call, shells } = setup();
    await call(IPC.workspaceArchive, 'w1');
    db.prepare("UPDATE sessions SET deleted_at = ?, status = 'exited' WHERE workspace_id = 'w1'").run(NOW);
    shells.length = 0;
    await call(IPC.workspaceDeleteHard, 'w1');
    expect(shells).toEqual(['workspace w1 rows:1']);
  });
});

describe('archive a project (019) over IPC', () => {
  it('stops the running session first (output stored), then stamps the whole tree with one timestamp', async () => {
    const { db, log, call } = setup();

    await expect(call(IPC.projectArchive, 'p')).resolves.toEqual({ workspaces: 1, sessions: 2 });

    expect(log).toEqual(['save s1', 'end s1', 'removeTmux seh-s1']);
    expect(stamp(db, 'projects', 'p')).toBe(NOW);
    expect(stamp(db, 'workspaces', 'w1')).toBe(NOW);
    expect(stamp(db, 'sessions', 's1')).toBe(NOW);
    expect(stamp(db, 'sessions', 's2')).toBe(NOW);
  });

  it('a session that cannot be stopped stops the archive; no row changes', async () => {
    const { db, call } = setup({ failStop: true });

    await expect(call(IPC.projectArchive, 'p')).rejects.toThrow('The project was not archived.');
    expect(stamp(db, 'projects', 'p')).toBeNull();
    expect(stamp(db, 'workspaces', 'w1')).toBeNull();
    expect(stamp(db, 'sessions', 's2')).toBeNull();
  });

  it('archiving an already archived project says so and changes nothing', async () => {
    const { call } = setup();
    await call(IPC.projectArchive, 'p');

    await expect(call(IPC.projectArchive, 'p')).rejects.toThrow('Project P is already archived');
  });
});

describe('restore and the archived list over IPC (019)', () => {
  it('restores the project, lists it while archived, and reports not-archived for a second restore', async () => {
    const { db, call } = setup();
    await call(IPC.projectArchive, 'p');

    await expect(call(IPC.projectArchivedList)).resolves.toEqual([
      { id: 'p', name: 'P', archivedAt: NOW, workspaces: 1, sessions: 2 },
    ]);
    await expect(call(IPC.projectRestore, 'p')).resolves.toEqual({ status: 'restored', workspaces: 1, sessions: 2, moved: [] });
    expect(stamp(db, 'projects', 'p')).toBeNull();
    await expect(call(IPC.projectArchivedList)).resolves.toEqual([]);
    await expect(call(IPC.projectRestore, 'p')).resolves.toEqual({ status: 'not-archived' });
  });

  it('restores a workspace archived on its own; its sessions come back with it', async () => {
    const { db, call } = setup();
    await call(IPC.workspaceArchive, 'w1');

    await expect(call(IPC.workspaceRestore, 'w1')).resolves.toMatchObject({ status: 'restored', workspaces: 1 });
    expect(stamp(db, 'workspaces', 'w1')).toBeNull();
  });
});

describe('permanent delete of an archived workspace (028) over IPC', () => {
  it('counts the sessions, then deletes the archived workspace and forgets its sessions', async () => {
    const { db, call, forgotten } = setup();
    await call(IPC.workspaceArchive, 'w1');
    // The fixture's soft delete stub neither stamps nor ends sessions; the real archive flow does both, so do it here.
    db.prepare("UPDATE sessions SET deleted_at = ?, status = 'exited' WHERE workspace_id = 'w1'").run(NOW);

    await expect(call(IPC.workspaceDeleteCounts, 'w1')).resolves.toEqual({ sessions: 2, archived: 2 });
    await expect(call(IPC.workspaceDeleteHard, 'w1')).resolves.toEqual({ sessions: 2, archived: 2 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM workspaces WHERE id = ?').get('w1')).toEqual({ n: 0 });
    expect(forgotten.sort()).toEqual(['s1', 's2']);
  });

  it('drops the review notes of its sessions with them (058); archive keeps them', async () => {
    const { db, call, notesForgotten } = setup();
    await call(IPC.workspaceArchive, 'w1');
    db.prepare("UPDATE sessions SET deleted_at = ?, status = 'exited' WHERE workspace_id = 'w1'").run(NOW);
    expect(notesForgotten).toEqual([]);
    await call(IPC.workspaceDeleteHard, 'w1');
    expect(notesForgotten.sort()).toEqual(['s1', 's2']);
  });

  it('refuses a live workspace and removes nothing; forgets no session', async () => {
    const { db, call, forgotten } = setup();

    await expect(call(IPC.workspaceDeleteHard, 'w1')).rejects.toThrow('not archived');
    expect(db.prepare('SELECT COUNT(*) AS n FROM workspaces WHERE id = ?').get('w1')).toEqual({ n: 1 });
    expect(forgotten).toEqual([]);
  });
});

describe('hard delete of an archived project (014 with 019)', () => {
  it('finds the archived project by id and removes its rows', async () => {
    const { db, call, notesForgotten } = setup();
    await call(IPC.projectArchive, 'p');
    expect(notesForgotten).toEqual([]);

    await expect(call(IPC.projectDeleteHard, 'p', 'P')).resolves.toMatchObject({ workspaces: 1, sessions: 2 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM projects WHERE id = ?').get('p')).toEqual({ n: 0 });
    expect(notesForgotten.sort()).toEqual(['s1', 's2']);
  });

  it('a wrong typed name is refused and nothing is removed', async () => {
    const { db, call } = setup();
    await call(IPC.projectArchive, 'p');

    await expect(call(IPC.projectDeleteHard, 'p', 'other')).rejects.toThrow('does not match');
    expect(db.prepare('SELECT COUNT(*) AS n FROM projects WHERE id = ?').get('p')).toEqual({ n: 1 });
  });
});
