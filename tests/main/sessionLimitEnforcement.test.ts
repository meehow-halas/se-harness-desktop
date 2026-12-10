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

// The session start path (045) with a real SQLite store. Only tmux is stubbed (an external process boundary).
// Archiving is recorded through the injected `archive` port, so the test reads which sessions the rule picked.

let dir: string;
let db: Db;
let store: SessionStore;

const ENDED = '2026-12-01T12:00:00.000Z';

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-limit-'));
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

// Seeds an active session. `running` keeps it running; otherwise it ends, so it is idle.
function seed(id: string, createdAt: string, running: boolean): void {
  store.insert({
    id, workspaceId: 'w1', harnessProfileId: 'stub', name: id, nameSource: 'default', model: null, initialPrompt: null,
    tmuxName: `seh-${id}`, createdAt, directory: null, agentSessionId: null,
  });
  if (!running) store.end(id, { exitCode: 0, exitReason: null }, ENDED);
}

// Seeds `count` active sessions with ascending creation times, all idle or all running.
function seedMany(count: number, running = false): void {
  for (let i = 0; i < count; i += 1) {
    seed(`old-${String(i).padStart(2, '0')}`, `2026-12-01T10:${String(i).padStart(2, '0')}:00.000Z`, running);
  }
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

// Fake tmux: the start succeeds and nothing is killed. Stubbed at the process boundary only.
const fakeTmux = {
  createSession: async (): Promise<void> => undefined,
  killSession: async (): Promise<{ code: number; stderr: string }> => ({ code: 0, stderr: '' }),
};

function service(limit: number, archived: string[], extra: Partial<SessionServiceDeps> = {}): SessionService {
  const deps: SessionServiceDeps = {
    store,
    // A test double for the process boundary; the service only calls createSession and killSession on it.
    tmux: fakeTmux as unknown as TmuxServer,
    events: new EventLog(path.join(dir, 'events.log')),
    profiles: { get: (id) => (id === 'stub' ? profile : null) },
    projects: { getWorkspace: (id) => (id === 'w1' ? { ...workspace, directory: dir } : null), getProject: () => project },
    guard: async () => ({ allowed: true, version: '3.8' }),
    baseEnv: () => ({ PATH: process.env.PATH ?? '' }),
    now: () => '2026-12-09T09:00:00.000Z',
    newId: () => `new-${archived.length}-${Math.random().toString(36).slice(2, 8)}`,
    sessionLimit: () => limit,
    archive: async (session: Session, at: string) => {
      archived.push(session.id);
      store.softDelete(session.id, at);
    },
    ...extra,
  };
  return new SessionService(deps);
}

const start = (svc: SessionService) => svc.start({ workspaceId: 'w1', cols: 80, rows: 24 });

describe('session limit enforcement (045)', () => {
  it('at a limit of 30, adding the 31st archives the oldest active session', async () => {
    seedMany(30);
    const archived: string[] = [];
    await start(service(30, archived));
    expect(archived).toEqual(['old-00']);
    expect(store.get('old-00')?.deletedAt).toBe('2026-12-09T09:00:00.000Z');
    expect(store.listForWorkspace('w1')).toHaveLength(30);
  });

  it('archived sessions do not count: 30 active and 5 archived archives exactly one', async () => {
    // 35 seeded, the first 5 archived beforehand: 30 active.
    seedMany(35);
    for (let i = 0; i < 5; i += 1) store.softDelete(`old-${String(i).padStart(2, '0')}`, ENDED);
    const archived: string[] = [];
    await start(service(30, archived));
    expect(archived).toHaveLength(1);
    expect(archived[0]).toBe('old-05');
  });

  it('a limit of 0 archives nothing however many sessions exist', async () => {
    seedMany(40);
    const archived: string[] = [];
    await start(service(0, archived));
    expect(archived).toEqual([]);
    expect(store.listForWorkspace('w1')).toHaveLength(41);
  });

  it('below the limit nothing is archived', async () => {
    seedMany(3);
    const archived: string[] = [];
    await start(service(30, archived));
    expect(archived).toEqual([]);
  });

  it('a running session is skipped; the oldest idle one is archived', async () => {
    seed('old-run', '2026-12-01T09:00:00.000Z', true);
    seedMany(2);
    const archived: string[] = [];
    await start(service(3, archived));
    expect(archived).toEqual(['old-00']);
    expect(store.get('old-run')?.deletedAt).toBeNull();
  });

  it('when every session is running, the oldest of all is archived so the start is never blocked', async () => {
    seedMany(3, true);
    const archived: string[] = [];
    await start(service(3, archived));
    expect(archived).toEqual(['old-00']);
  });

  it('lowering the limit archives nothing until the next start, then archives down to the limit', async () => {
    seedMany(10);
    const archived: string[] = [];
    const svc = service(5, archived);
    expect(archived).toEqual([]);
    await start(svc);
    expect(archived).toHaveLength(6);
    expect(store.listForWorkspace('w1')).toHaveLength(5);
  });

  it('the limit is read on each start, so a changed override applies to the next start', async () => {
    seedMany(4);
    const archived: string[] = [];
    let current = 10;
    const svc = service(0, archived, { sessionLimit: () => current });
    await start(svc);
    expect(archived).toEqual([]);
    current = 4;
    await start(svc);
    // Five active now (4 seeded + 1 started); 5 + 1 - 4 = 2 archived, oldest first.
    expect(archived).toEqual(['old-00', 'old-01']);
  });

  it('reports how many sessions were archived to make room', async () => {
    seedMany(5);
    const reports: { workspaceId: string; count: number; limit: number }[] = [];
    const archived: string[] = [];
    await start(service(3, archived, { onAutoArchived: (info) => reports.push(info) }));
    expect(reports).toEqual([{ workspaceId: 'w1', count: 3, limit: 3 }]);
  });
});
