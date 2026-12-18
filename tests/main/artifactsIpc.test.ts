import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildAgentContext } from '../../src/main/artifacts/agentContext';
import { ArtifactCommands } from '../../src/main/artifacts/commands';
import { registerArtifactsIpc } from '../../src/main/artifacts/ipc';
import { ArtifactStore } from '../../src/main/artifacts/store';
import type { View } from '../../src/main/artifacts/scope';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import type { BuiltInKind, HarnessProfile } from '../../src/main/harness/profiles';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { IPC } from '../../src/shared/api';
import type { ArtifactNodeDto, ArtifactReadDto, ArtifactTreeDto } from '../../src/shared/artifacts';

// 075: the Artifacts pane's IPC over a real store and database. Project p1: workspaces w1 (sessions s1 claude, s6 cursor) and w2 (s3).
const NOW = '2026-12-01T00:00:00.000Z';
type Handler = (event: unknown, ...args: unknown[]) => unknown;

let dir: string;
let db: Db;
let store: ArtifactStore;
let handlers: Map<string, Handler>;
let snapshots: Map<string, unknown>;

function profile(id: string, builtIn: BuiltInKind | null): HarnessProfile {
  return {
    id, name: id, builtIn, command: id, args: [], env: {}, icon: '', defaultModel: null, modelTemplate: '',
    promptTemplate: '', statusAdapter: 'hooks', usageAdapter: '', provider: null, resolvedPath: `/bin/${id}`, detectedVersion: null,
  };
}
const PROFILES = new Map([['claude', profile('claude', 'claude-code')], ['cursor', profile('cursor', 'cursor-agent')]]);
const VIEW_S1: View = { projectId: 'p1', workspaceId: 'w1', sessionId: 's1' };

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-artipc-'));
  db = openDatabase(path.join(dir, 't.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('claude', 'C', 'c')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'Alpha project', 'claude', ?)`).run(NOW);
  for (const w of ['w1', 'w2']) db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES (?, 'p1', ?, 'claude', ?)`).run(w, `ws-${w}`, NOW);
  const sess = (id: string, ws: string, prof: string) =>
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at) VALUES (?, ?, ?, ?, ?, 'running', 0, ?)`).run(id, ws, prof, `name-${id}`, `seh-${id}`, NOW);
  sess('s1', 'w1', 'claude'); sess('s6', 'w1', 'cursor'); sess('s3', 'w2', 'claude');
  store = new ArtifactStore(db);
  handlers = new Map();
  snapshots = new Map();
  const sessions = new SessionStore(db);
  registerArtifactsIpc(
    { handle: (channel, listener) => void handlers.set(channel, listener) },
    {
      store,
      sessions,
      profiles: { get: (id) => PROFILES.get(id) ?? null },
      workspaces: { get: (id) => (id === 'w1' || id === 'w2' ? { id, projectId: 'p1', name: `ws-${id}`, deletedAt: null } : null) },
      projects: { get: (id) => (id === 'p1' ? { id, name: 'Alpha project' } : null) },
      snapshots: { get: (k) => snapshots.get(k), set: (k, v) => void snapshots.set(k, v), delete: (k) => void snapshots.delete(k) },
      exporter: { dialog: { showSaveDialog: async () => ({ canceled: true }) }, writeFile: async () => undefined },
    },
  );
  store.create(VIEW_S1, 'artifact:/shared/', { folder: true, scope: { kind: 'project', id: 'p1' } });
  store.create(VIEW_S1, 'artifact:/shared/plan.md', { folder: false, scope: { kind: 'project', id: 'p1' }, content: Buffer.from('# Plan') });
  store.create(VIEW_S1, 'artifact:/shared/mine.md', { folder: false, scope: { kind: 'session', id: 's1' }, content: Buffer.from('mine') });
  store.create({ projectId: 'p1', workspaceId: 'w2', sessionId: 's3' }, 'artifact:/shared/other.md', { folder: false, scope: { kind: 'workspace', id: 'w2' }, content: Buffer.from('other') });
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const call = (channel: string, ...args: unknown[]): unknown => (handlers.get(channel) as Handler)({}, ...args);
const refs = (tree: ArtifactTreeDto): string[] => tree.nodes.map((n) => n.ref);

function startSnapshot(sessionId: string, active: { ref: string; content: string }[]): void {
  snapshots.set(`artifacts.context.${sessionId}`, buildAgentContext(active).digest);
}

describe('Artifacts pane IPC (075)', () => {
  it('shows each view exactly what 074 lets it see, with scope and owner names', () => {
    const session = call(IPC.artifactsTree, { kind: 'session', id: 's1' }) as ArtifactTreeDto;
    expect(refs(session)).toEqual(['artifact:/shared/', 'artifact:/shared/mine.md', 'artifact:/shared/plan.md']);
    expect(session.nodes.map((n) => [n.scope, n.owner])).toEqual([['project', 'Alpha project'], ['session', 'name-s1'], ['project', 'Alpha project']]);
    const workspace = call(IPC.artifactsTree, { kind: 'workspace', id: 'w2' }) as ArtifactTreeDto;
    expect(refs(workspace)).toEqual(['artifact:/shared/', 'artifact:/shared/other.md', 'artifact:/shared/plan.md']);
    expect(workspace.nodes.find((n) => n.scope === 'workspace')?.owner).toBe('ws-w2');
    expect(refs(call(IPC.artifactsTree, { kind: 'project', id: 'p1' }) as ArtifactTreeDto)).toEqual(['artifact:/shared/', 'artifact:/shared/plan.md']);
  });

  it('marks references as unsupported only for a session whose harness has no artifact support', () => {
    expect((call(IPC.artifactsTree, { kind: 'session', id: 's1' }) as ArtifactTreeDto).supported).toBe(true);
    const cursor = call(IPC.artifactsTree, { kind: 'session', id: 's6' }) as ArtifactTreeDto;
    expect(cursor.supported).toBe(false);
    expect(refs(cursor)).toContain('artifact:/shared/plan.md');
  });

  it('reads a file the view can see and refuses one outside the view', () => {
    const read = call(IPC.artifactsRead, { kind: 'session', id: 's1' }, 'artifact:/shared/plan.md') as ArtifactReadDto;
    expect(read.content).toBe('# Plan');
    expect(() => call(IPC.artifactsRead, { kind: 'project', id: 'p1' }, 'artifact:/shared/mine.md')).toThrow();
  });

  it('turns the context flag with the node version and refuses a stale one without changing it', () => {
    const scope = { kind: 'session', id: 's1' };
    const before = (call(IPC.artifactsTree, scope) as ArtifactTreeDto).nodes.find((n) => n.ref === 'artifact:/shared/plan.md') as ArtifactNodeDto;
    const on = call(IPC.artifactsSetContext, scope, before.ref, true, before.version) as ArtifactNodeDto;
    expect(on.context).toBe(true);
    expect(on.version).toBe(before.version + 1);
    expect(() => call(IPC.artifactsSetContext, scope, before.ref, false, before.version)).toThrow(/changed since you read it/);
    const after = (call(IPC.artifactsTree, scope) as ArtifactTreeDto).nodes.find((n) => n.ref === before.ref) as ArtifactNodeDto;
    expect(after.context).toBe(true);
  });

  it('exposes no tree write channel besides the context flag (the context state is a read, 078 export only saves a copy)', () => {
    expect([...handlers.keys()].sort()).toEqual(
      [IPC.artifactsContextState, IPC.artifactsRead, IPC.artifactsSetContext, IPC.artifactsTree, IPC.artifactsExport, IPC.artifactsExportOwner, IPC.artifactsExportCounts].sort(),
    );
  });

  it('reports the context state of a running session against its start snapshot, none without one or for Cursor', async () => {
    const state = (id: string): Promise<unknown> => Promise.resolve(handlers.get(IPC.artifactsContextState)?.({}, id));
    expect(await state('s1')).toBe('none');
    const plan = store.read(VIEW_S1, 'artifact:/shared/plan.md');
    const folder = store.list(VIEW_S1).find((n) => n.ref === 'artifact:/shared/');
    // The start snapshot is what the session was told: here, nothing active.
    startSnapshot('s1', []);
    expect(await state('s1')).toBe('same');
    store.setContext(VIEW_S1, 'artifact:/shared/', true, folder?.version);
    expect(await state('s1')).toBe('changed');
    store.setContext(VIEW_S1, 'artifact:/shared/', false, (folder?.version ?? 0) + 1);
    expect(await state('s1')).toBe('same');
    store.write(VIEW_S1, 'artifact:/shared/plan.md', Buffer.from('# Plan 2'), plan.version);
    expect(await state('s1')).toBe('same');
    startSnapshot('s6', []);
    expect(await state('s6')).toBe('none');
    db.prepare(`UPDATE sessions SET status = 'exited' WHERE id = 's1'`).run();
    expect(await state('s1')).toBe('none');
  });

  // The agent's own changes through `sehd artifact` are known to it: no notice for them (076 fix); outside changes still show.
  describe('own changes of the session agent', () => {
    const state = (id: string): Promise<unknown> => Promise.resolve(handlers.get(IPC.artifactsContextState)?.({}, id));
    let agent: ArtifactCommands;
    const run = (session: string, name: string, payload: Record<string, unknown>): unknown => agent.handle(session, name, payload);
    const V_S3: View = { projectId: 'p1', workspaceId: 'w2', sessionId: 's3' };
    const activeOf = (view: View) => store.activeContext(view);
    const b64 = (text: string): string => Buffer.from(text).toString('base64');

    beforeEach(() => {
      agent = new ArtifactCommands({
        sessions: new SessionStore(db),
        profiles: { get: (id) => PROFILES.get(id) ?? null },
        workspaces: { get: (id) => (id === 'w1' || id === 'w2' ? { id, projectId: 'p1', deletedAt: null } : null) },
        store,
        snapshots: { get: (k) => snapshots.get(k), set: (k, v) => void snapshots.set(k, v), delete: (k) => void snapshots.delete(k) },
      });
    });

    it('shows no notice after the agent turned the flag on, edited an active file, moved and deleted it', async () => {
      startSnapshot('s1', []);
      const folder = store.list(VIEW_S1).find((n) => n.ref === 'artifact:/shared/') as { version: number };
      run('s1', 'artifact.context', { ref: 'artifact:/shared/', on: true, version: folder.version });
      expect(await state('s1')).toBe('same');
      const plan = store.read(VIEW_S1, 'artifact:/shared/plan.md');
      run('s1', 'artifact.write', { ref: 'artifact:/shared/plan.md', content_b64: b64('# Plan rewritten by the agent'), version: plan.version });
      expect(await state('s1')).toBe('same');
      run('s1', 'artifact.create', { ref: 'artifact:/shared/new.md', content_b64: b64('fresh') });
      expect(await state('s1')).toBe('same');
      run('s1', 'artifact.move', { ref: 'artifact:/shared/new.md', dest: 'artifact:/top.md', version: 1 });
      run('s1', 'artifact.delete', { ref: 'artifact:/top.md', version: 2 });
      expect(await state('s1')).toBe('same');
      expect(activeOf(VIEW_S1).map((a) => a.ref)).toEqual(['artifact:/shared/mine.md', 'artifact:/shared/plan.md']);
    });

    it('still shows the notice for a change from outside, and keeps it when the agent changes something after it', async () => {
      startSnapshot('s1', []);
      const folder = store.list(VIEW_S1).find((n) => n.ref === 'artifact:/shared/') as { version: number };
      // The user turns the flag on in the tab (store call, not through the agent).
      store.setContext(VIEW_S1, 'artifact:/shared/', true, folder.version);
      expect(await state('s1')).toBe('changed');
      const plan = store.read(VIEW_S1, 'artifact:/shared/plan.md');
      run('s1', 'artifact.write', { ref: 'artifact:/shared/plan.md', content_b64: b64('# agent edit'), version: plan.version });
      expect(await state('s1')).toBe('changed');
    });

    it('clears the notice when the agent reads the current set with `artifact context`', async () => {
      startSnapshot('s1', []);
      const folder = store.list(VIEW_S1).find((n) => n.ref === 'artifact:/shared/') as { version: number };
      store.setContext(VIEW_S1, 'artifact:/shared/', true, folder.version);
      expect(await state('s1')).toBe('changed');
      run('s1', 'artifact.context', {});
      expect(await state('s1')).toBe('same');
      store.setContext(VIEW_S1, 'artifact:/shared/', false, folder.version + 1);
      expect(await state('s1')).toBe('changed');
    });

    it('tells the pane to compare again after a read of the set, which changes no node and so sends no tree event', () => {
      startSnapshot('s1', []);
      const notified: (string | null)[] = [];
      const real = store.notify.bind(store);
      store.notify = (projectId: string | null): void => void (notified.push(projectId), real(projectId));
      run('s1', 'artifact.context', {});
      expect(notified).toEqual(['p1']);
    });

    it('keeps the notice in another running session whose told context the agent change altered', async () => {
      const folder = store.list(VIEW_S1).find((n) => n.ref === 'artifact:/shared/') as { version: number };
      store.setContext(VIEW_S1, 'artifact:/shared/', true, folder.version);
      startSnapshot('s1', activeOf(VIEW_S1));
      startSnapshot('s3', activeOf(V_S3));
      expect(await state('s3')).toBe('same');
      const plan = store.read(VIEW_S1, 'artifact:/shared/plan.md');
      run('s1', 'artifact.write', { ref: 'artifact:/shared/plan.md', content_b64: b64('# changed for both'), version: plan.version });
      expect(await state('s1')).toBe('same');
      expect(await state('s3')).toBe('changed');
    });

    it('does not start tracking for a session without a snapshot, and a refused command changes nothing', async () => {
      expect(await state('s1')).toBe('none');
      run('s1', 'artifact.create', { ref: 'artifact:/solo.md', content_b64: b64('x') });
      expect(snapshots.has('artifacts.context.s1')).toBe(false);
      expect(await state('s1')).toBe('none');
      expect(() => run('s6', 'artifact.create', { ref: 'artifact:/cur.md', content_b64: b64('x') })).toThrow(/not enabled/);
      expect(snapshots.has('artifacts.context.s6')).toBe(false);
      startSnapshot('s1', []);
      expect(() => run('s1', 'artifact.write', { ref: 'artifact:/shared/plan.md', content_b64: b64('y'), version: 999 })).toThrow();
      expect(await state('s1')).toBe('same');
    });
  });
});
