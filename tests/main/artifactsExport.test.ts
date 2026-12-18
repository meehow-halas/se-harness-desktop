import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ARTIFACT_COMMANDS } from '../../src/main/artifacts/commands';
import { registerArtifactsIpc } from '../../src/main/artifacts/ipc';
import { ArtifactStore } from '../../src/main/artifacts/store';
import type { View } from '../../src/main/artifacts/scope';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { IPC } from '../../src/shared/api';
import type { ArtifactExportResult } from '../../src/shared/artifacts';

// 078: user-only export over a real store and database. Project p1 "Alpha: project" (workspaces w1 with s1 and s2, w2 with s3).
const NOW = '2026-12-01T00:00:00.000Z';
type Handler = (event: unknown, ...args: unknown[]) => unknown;
interface DialogCall { defaultPath: string; filters: { name: string; extensions: string[] }[] }

let dir: string;
let db: Db;
let store: ArtifactStore;
let handlers: Map<string, Handler>;
let dialogCalls: DialogCall[];
let answer: () => Promise<{ canceled: boolean; filePath?: string }>;
let written: Map<string, Uint8Array>;
let failWrite: boolean;

const V_S1: View = { projectId: 'p1', workspaceId: 'w1', sessionId: 's1' };
const V_S2: View = { projectId: 'p1', workspaceId: 'w1', sessionId: 's2' };
const V_S3: View = { projectId: 'p1', workspaceId: 'w2', sessionId: 's3' };
const PROJECT = { kind: 'project', id: 'p1' } as const;
const mk = (view: View, ref: string, scope: { kind: 'project' | 'workspace' | 'session'; id: string }, content?: string): void => {
  store.create(view, ref, content === undefined ? { folder: true, scope } : { folder: false, scope, content: Buffer.from(content) });
};
const call = (channel: string, ...args: unknown[]): Promise<ArtifactExportResult> => (handlers.get(channel) as Handler)({}, ...args) as Promise<ArtifactExportResult>;
const saveTo = (name: string): void => {
  answer = async () => ({ canceled: false, filePath: path.join(dir, name) });
};
const unzipped = (file: string): Record<string, string> =>
  Object.fromEntries(Object.entries(unzipSync(written.get(path.join(dir, file)) as Uint8Array)).map(([k, v]) => [k, strFromU8(v)]));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-artexp-'));
  db = openDatabase(path.join(dir, 't.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('claude', 'C', 'c')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'Alpha: project', 'claude', ?)`).run(NOW);
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p2', 'Other', 'claude', ?)`).run(NOW);
  for (const w of ['w1', 'w2']) db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES (?, 'p1', ?, 'claude', ?)`).run(w, `ws-${w}`, NOW);
  const sess = (id: string, ws: string) =>
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at) VALUES (?, ?, 'claude', ?, ?, 'running', 0, ?)`).run(id, ws, `name-${id}`, `seh-${id}`, NOW);
  sess('s1', 'w1'); sess('s2', 'w1'); sess('s3', 'w2');
  store = new ArtifactStore(db);
  handlers = new Map();
  dialogCalls = [];
  written = new Map();
  failWrite = false;
  saveTo('out');
  registerArtifactsIpc(
    { handle: (channel, listener) => void handlers.set(channel, listener) },
    {
      store,
      sessions: new SessionStore(db),
      profiles: { get: () => null },
      workspaces: { get: (id) => (id === 'w1' || id === 'w2' ? { id, projectId: 'p1', name: `ws-${id}`, deletedAt: null } : null) },
      projects: { get: (id) => (id === 'p1' ? { id, name: 'Alpha: project' } : null) },
      snapshots: { get: () => undefined, set: () => undefined, delete: () => undefined },
      exporter: {
        dialog: { showSaveDialog: (options) => { dialogCalls.push(options); return answer(); } },
        writeFile: async (file, data) => {
          if (failWrite) throw new Error('disk full');
          written.set(file, data);
        },
      },
    },
  );
  mk(V_S1, 'artifact:/docs/', PROJECT);
  mk(V_S1, 'artifact:/docs/plan.md', PROJECT, '# Plan\r\n\ufeffżółć ✓\n');
  mk(V_S1, 'artifact:/docs/mine1.md', { kind: 'session', id: 's1' }, 'mine 1');
  mk(V_S2, 'artifact:/docs/mine2.md', { kind: 'session', id: 's2' }, 'mine 2');
  mk(V_S1, 'artifact:/docs/ws1.md', { kind: 'workspace', id: 'w1' }, 'ws 1');
  mk(V_S3, 'artifact:/docs/ws2.md', { kind: 'workspace', id: 'w2' }, 'ws 2');
  mk(V_S3, 'artifact:/docs/s3.md', { kind: 'session', id: 's3' }, 's3');
  mk(V_S1, 'artifact:/empty/', PROJECT);
  mk(V_S1, 'artifact:/top.md', PROJECT, 'top');
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('export from the Artifacts pane (078)', () => {
  it('writes one file as a .md with the stored text unchanged and proposes its name', async () => {
    saveTo('plan.md');
    const result = await call(IPC.artifactsExport, { kind: 'session', id: 's1' }, ['artifact:/docs/plan.md']);
    expect(result).toEqual({ status: 'saved', name: 'plan.md' });
    expect(dialogCalls).toEqual([{ defaultPath: 'plan.md', filters: [{ name: 'Markdown', extensions: ['md'] }] }]);
    const bytes = written.get(path.join(dir, 'plan.md')) as Uint8Array;
    expect(Buffer.from(bytes).equals(Buffer.from('# Plan\r\n\ufeffżółć ✓\n', 'utf8'))).toBe(true);
  });

  it('writes a folder as a .zip with the tree paths and only what the view sees', async () => {
    saveTo('docs.zip');
    const result = await call(IPC.artifactsExport, { kind: 'session', id: 's1' }, ['artifact:/docs/']);
    expect(result).toEqual({ status: 'saved', name: 'docs.zip' });
    expect(dialogCalls[0]?.defaultPath).toBe('docs.zip');
    expect(unzipped('docs.zip')).toEqual({
      'docs/mine1.md': 'mine 1',
      'docs/plan.md': '# Plan\r\n\ufeffżółć ✓\n',
      'docs/ws1.md': 'ws 1',
    });
  });

  it('exports several nodes as one .zip, a file once even when its folder is selected too', async () => {
    saveTo('sel.zip');
    await call(IPC.artifactsExport, { kind: 'project', id: 'p1' }, ['artifact:/top.md', 'artifact:/docs/', 'artifact:/docs/plan.md']);
    expect(Object.keys(unzipped('sel.zip')).sort()).toEqual(['docs/plan.md', 'top.md']);
    expect(dialogCalls[0]?.defaultPath).toBe('artifacts-Alpha- project.zip');
  });

  it('"Export all visible" (refs null) exports exactly the nodes the view shows', async () => {
    saveTo('all.zip');
    await call(IPC.artifactsExport, { kind: 'workspace', id: 'w2' }, null);
    expect(Object.keys(unzipped('all.zip')).sort()).toEqual(['docs/plan.md', 'docs/ws2.md', 'top.md'].sort());
    expect(dialogCalls[0]?.defaultPath).toBe('artifacts-ws-w2.zip');
  });

  it('writes nothing when the dialog is cancelled and does not save an empty folder', async () => {
    answer = async () => ({ canceled: true });
    expect(await call(IPC.artifactsExport, { kind: 'project', id: 'p1' }, null)).toEqual({ status: 'cancelled' });
    expect(written.size).toBe(0);
    expect(await call(IPC.artifactsExport, { kind: 'project', id: 'p1' }, ['artifact:/empty/'])).toEqual({ status: 'empty' });
    expect(dialogCalls).toHaveLength(1);
  });

  it('refuses a reference outside the view and reports a failed write', async () => {
    await expect(call(IPC.artifactsExport, { kind: 'project', id: 'p1' }, ['artifact:/docs/mine1.md'])).rejects.toThrow();
    failWrite = true;
    await expect(call(IPC.artifactsExport, { kind: 'project', id: 'p1' }, ['artifact:/top.md'])).rejects.toThrow('disk full');
  });

  it('runs one export at a time and frees the slot afterwards', async () => {
    let release: (v: { canceled: boolean }) => void = () => undefined;
    answer = () => new Promise((resolve) => { release = resolve; });
    const first = call(IPC.artifactsExport, { kind: 'project', id: 'p1' }, null);
    await expect(call(IPC.artifactsExport, { kind: 'project', id: 'p1' }, null)).rejects.toThrow(/already running/);
    release({ canceled: true });
    expect(await first).toEqual({ status: 'cancelled' });
    answer = async () => ({ canceled: true });
    expect(await call(IPC.artifactsExport, { kind: 'project', id: 'p1' }, null)).toEqual({ status: 'cancelled' });
  });

  it('gives the agent no export command', () => {
    expect([...ARTIFACT_COMMANDS].filter((c) => /export/i.test(c))).toEqual([]);
  });
});

describe('export from the Archive view (078)', () => {
  const archive = (): void => {
    db.prepare(`UPDATE sessions SET deleted_at = ? WHERE id IN ('s1', 's2', 's3')`).run(NOW);
    db.prepare(`UPDATE workspaces SET deleted_at = ? WHERE id IN ('w1', 'w2')`).run(NOW);
    db.prepare(`UPDATE projects SET deleted_at = ? WHERE id = 'p1'`).run(NOW);
  };

  it('exports an archived project with its workspaces and sessions at the tab tree paths, and leaves it archived', async () => {
    archive();
    saveTo('p.zip');
    expect(await call(IPC.artifactsExportOwner, { kind: 'project', id: 'p1' })).toEqual({ status: 'saved', name: 'p.zip' });
    expect(dialogCalls[0]).toEqual({ defaultPath: 'artifacts-Alpha- project.zip', filters: [{ name: 'Zip archive', extensions: ['zip'] }] });
    expect(Object.keys(unzipped('p.zip')).sort()).toEqual(['docs/mine1.md', 'docs/mine2.md', 'docs/plan.md', 'docs/s3.md', 'docs/ws1.md', 'docs/ws2.md', 'top.md']);
    expect(db.prepare(`SELECT deleted_at FROM projects WHERE id = 'p1'`).get()).toEqual({ deleted_at: NOW });
  });

  it('exports a workspace with its sessions only, and a session its own only', async () => {
    archive();
    saveTo('w.zip');
    await call(IPC.artifactsExportOwner, { kind: 'workspace', id: 'w1' });
    expect(unzipped('w.zip')).toEqual({ 'docs/mine1.md': 'mine 1', 'docs/mine2.md': 'mine 2', 'docs/ws1.md': 'ws 1' });
    saveTo('s.zip');
    await call(IPC.artifactsExportOwner, { kind: 'session', id: 's2' });
    expect(unzipped('s.zip')).toEqual({ 'docs/mine2.md': 'mine 2' });
    expect(dialogCalls[1]?.defaultPath).toBe('artifacts-name-s2.zip');
  });

  it('does not offer an owner without artifacts, and counts every owner before the click', async () => {
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at) VALUES ('s9', 'w2', 'claude', 'bare', 'seh-s9', 'running', 0, ?)`).run(NOW);
    expect(await call(IPC.artifactsExportOwner, { kind: 'session', id: 's9' })).toEqual({ status: 'empty' });
    expect(dialogCalls).toHaveLength(0);
    const counts = (await (handlers.get(IPC.artifactsExportCounts) as Handler)({}, [
      { kind: 'project', id: 'p1' }, { kind: 'workspace', id: 'w1' }, { kind: 'workspace', id: 'w2' }, { kind: 'session', id: 's9' }, { kind: 'project', id: 'p2' },
    ])) as number[];
    expect(counts).toEqual([7, 3, 2, 0, 0]);
  });

  it('cancelling writes nothing', async () => {
    answer = async () => ({ canceled: true });
    expect(await call(IPC.artifactsExportOwner, { kind: 'project', id: 'p1' })).toEqual({ status: 'cancelled' });
    expect(written.size).toBe(0);
  });
});
