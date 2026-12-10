import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import type { HarnessProfile } from '../../src/main/harness/profiles';
import type { Project, Workspace } from '../../src/main/projects/projectStore';
import { EventLog } from '../../src/main/sessions/eventLog';
import { SessionService, type SessionServiceDeps } from '../../src/main/sessions/sessionService';
import { SessionStore, type Session } from '../../src/main/sessions/sessionStore';
import type { TmuxServer } from '../../src/main/sessions/tmuxServer';

// 047: the session start path reports the frame's live tiles before a new one is recorded (tileAdded). Real SQLite
// store; only tmux is stubbed at the process boundary.

let dir: string;
let db: Db;
let store: SessionStore;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-tile-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('stub', 'Stub', 'stub')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'stub', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w1', 'p1', 'W', 'stub', '2026-12-01T00:00:00.000Z')`).run();
  store = new SessionStore(db);
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function seed(id: string, createdAt: string): void {
  store.insert({
    id, workspaceId: 'w1', harnessProfileId: 'stub', name: id, nameSource: 'default', model: null, initialPrompt: null,
    tmuxName: `seh-${id}`, createdAt, directory: null, agentSessionId: null,
  });
  store.end(id, { exitCode: 0, exitReason: null }, '2026-12-01T12:00:00.000Z');
}

const profile: HarnessProfile = {
  id: 'stub', name: 'Stub', builtIn: null, command: 'stub', args: [], env: {}, icon: '', defaultModel: null,
  modelTemplate: '--model {model}', promptTemplate: '{prompt}', statusAdapter: 'hooks', usageAdapter: '', provider: null,
  resolvedPath: '/bin/true', detectedVersion: null,
};
const workspace: Workspace = {
  id: 'w1', projectId: 'p1', name: 'W', harnessProfileId: 'stub', directory: null, x: 0, y: 0, width: 784, height: 224,
  createdAt: 'now', deletedAt: null,
};
const project: Project = { id: 'p1', name: 'P', harnessProfileId: 'stub', directory: null, createdAt: 'now', deletedAt: null };
const fakeTmux = {
  createSession: async (): Promise<void> => undefined,
  killSession: async (): Promise<{ code: number; stderr: string }> => ({ code: 0, stderr: '' }),
};

function service(limit: number, tilesAdded: Array<[string, number]>): SessionService {
  const deps: SessionServiceDeps = {
    store,
    tmux: fakeTmux as unknown as TmuxServer,
    events: new EventLog(path.join(dir, 'events.log')),
    profiles: { get: (id) => (id === 'stub' ? profile : null) },
    projects: { getWorkspace: (id) => (id === 'w1' ? { ...workspace, directory: dir } : null), getProject: () => project },
    guard: async () => ({ allowed: true, version: '3.8' }),
    baseEnv: () => ({ PATH: process.env.PATH ?? '' }),
    now: () => '2026-12-09T09:00:00.000Z',
    newId: () => `new-${tilesAdded.length}-${Math.random().toString(36).slice(2, 8)}`,
    sessionLimit: () => limit,
    archive: async (session: Session, at: string) => {
      store.softDelete(session.id, at);
    },
    tileAdded: (workspaceId, tilesBefore) => {
      tilesAdded.push([workspaceId, tilesBefore]);
    },
  };
  return new SessionService(deps);
}

const start = (svc: SessionService) => svc.start({ workspaceId: 'w1', cols: 80, rows: 24 });

describe('tileAdded on session start (047)', () => {
  it('reports zero live tiles for the first session of a workspace', async () => {
    const added: Array<[string, number]> = [];
    await start(service(0, added));
    expect(added).toEqual([['w1', 0]]);
  });

  it('reports the live tiles before the new one, counting ended sessions still shown on the canvas', async () => {
    seed('a', '2026-12-01T10:00:00.000Z');
    seed('b', '2026-12-01T10:01:00.000Z');
    const added: Array<[string, number]> = [];
    await start(service(0, added));
    expect(added).toEqual([['w1', 2]]);
  });

  it('reports the tiles left after an auto-archive, because archiving runs before the new tile is recorded', async () => {
    seed('a', '2026-12-01T10:00:00.000Z');
    seed('b', '2026-12-01T10:01:00.000Z');
    const added: Array<[string, number]> = [];
    await start(service(2, added));
    expect(added).toEqual([['w1', 1]]);
    expect(store.listForWorkspace('w1')).toHaveLength(2);
  });
});
