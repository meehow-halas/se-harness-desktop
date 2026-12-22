import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/main/db/migrate';
import type { Db } from '../../src/main/db/database';
import { EventLog } from '../../src/main/sessions/eventLog';
import { SessionService, type SessionServiceDeps } from '../../src/main/sessions/sessionService';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { TmuxServer } from '../../src/main/sessions/tmuxServer';
import type { HarnessProfile } from '../../src/main/harness/profiles';
import type { Project, Workspace } from '../../src/main/projects/projectStore';

// 087: Restart harness stops the harness like End session and resumes it on the stored conversation. Real tmux on a
// throwaway socket; the harness is a stub that records its argv (NUL-separated) and stays alive.

const SOCKET = `seh-restart-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
const tmuxServer = new TmuxServer(SOCKET);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
let dir: string;
let stub: string;
let db: Db;
let argvFile: string;

function profile(overrides: Partial<HarnessProfile> = {}): HarnessProfile {
  return {
    id: 'stub',
    name: 'Stub',
    builtIn: 'claude-code',
    command: 'stub',
    args: [],
    // The stub paths travel in the profile env, because resume takes no per-call env.
    env: { STUB_ARGV: argvFile },
    icon: '',
    defaultModel: null,
    modelTemplate: '--model {model}',
    promptTemplate: '{prompt}',
    statusAdapter: 'hooks',
    usageAdapter: '',
    provider: null,
    resolvedPath: stub,
    detectedVersion: null,
    ...overrides,
  };
}

function makeService(profileOverrides: Partial<HarnessProfile> = {}, overrides: Partial<SessionServiceDeps> = {}) {
  const events = new EventLog(path.join(dir, 'events.log'));
  const store = new SessionStore(db);
  const ws: Workspace = {
    id: 'ws1', projectId: 'p1', name: 'WS', harnessProfileId: 'stub', directory: dir,
    x: 0, y: 0, width: 784, height: 224, createdAt: 'now', deletedAt: null,
  };
  const project: Project = { id: 'p1', name: 'P', harnessProfileId: 'stub', directory: null, createdAt: 'now', deletedAt: null };
  const svc = new SessionService({
    store,
    tmux: tmuxServer,
    events,
    profiles: { get: (id) => (id === 'stub' ? profile(profileOverrides) : null) },
    projects: { getWorkspace: (id) => (id === 'ws1' ? ws : null), getProject: () => project },
    guard: async () => ({ allowed: true, version: '3.8' }),
    baseEnv: () => ({ PATH: process.env.PATH ?? '', LANG: 'en_US.UTF-8' }),
    ...overrides,
  });
  return { svc, store };
}

function argv(): string[] {
  return fs.readFileSync(argvFile, 'utf8').split('\0').filter((_, i, a) => i < a.length - 1);
}

async function waitFor<T>(check: () => Promise<T | null | undefined | false>, timeoutMs = 8000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function killServer(): Promise<void> {
  await tmuxServer.run(['kill-server']);
  await waitFor(async () => (await tmuxServer.serverState()) === 'absent');
}

// The standard stub: records its argv and, with STUB_SLEEP, stays alive like a running harness.
function writeStub(body: string[] = [
  ': > "$STUB_ARGV"',
  'for a in "$@"; do printf "%s\\0" "$a" >> "$STUB_ARGV"; done',
  'if [ -n "$STUB_SLEEP" ]; then sleep 1000; fi',
  'exit 0',
]): void {
  fs.writeFileSync(stub, ['#!/bin/sh', ...body, ''].join('\n'), { mode: 0o755 });
}

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-restart-'));
  argvFile = path.join(dir, 'argv');
  stub = path.join(dir, 'stub');
  writeStub();
  db = new Database(':memory:');
  runMigrations(db);
  db.exec(`
    INSERT INTO harness_profiles (id, name, command) VALUES ('stub', 'Stub', 'stub');
    INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'stub', 'now');
    INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('ws1', 'p1', 'WS', 'stub', 'now');
  `);
});

afterAll(async () => {
  await killServer();
  db.close();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

beforeEach(async () => {
  await killServer();
  // A test may replace the stub (the cwd test does); every test starts from the standard one.
  writeStub();
  fs.rmSync(argvFile, { force: true });
  db.exec('DELETE FROM sessions');
});

const START = { workspaceId: 'ws1', cols: 100, rows: 30 };

const SIZE = { cols: 100, rows: 30 };

// A service whose harness stays alive, and the started session.
async function startLive(overrides: Partial<SessionServiceDeps> = {}, profileOverrides: Partial<HarnessProfile> = {}) {
  const made = makeService({ env: { STUB_ARGV: argvFile, STUB_SLEEP: '1' }, ...profileOverrides }, overrides);
  const session = await made.svc.start({ ...START, initialPrompt: 'hi' });
  await waitFor(async () => fs.existsSync(argvFile) && argv().length > 0);
  fs.rmSync(argvFile, { force: true });
  return { ...made, session };
}

describe('restart harness', () => {
  it('resumes the same row and conversation with the harness path resolved at restart, without the prompt', async () => {
    const other = path.join(dir, 'stub-new');
    fs.writeFileSync(other, `#!/bin/sh\n: > "$STUB_ARGV"\nfor a in "$0" "$@"; do printf "%s\\0" "$a" >> "$STUB_ARGV"; done\nsleep 1000\n`, { mode: 0o755 });
    const found: { path: string } = { path: stub };
    const flags: boolean[] = [];
    const made: { svc?: SessionService } = {};
    const { svc, session } = await startLive({
      profiles: { get: () => profile({ env: { STUB_ARGV: argvFile, STUB_SLEEP: '1' }, resolvedPath: found.path }) },
      onEnded: (id) => void flags.push(made.svc?.isStoppingForRestart(id) ?? false),
    });
    made.svc = svc;
    found.path = other;

    const restarted = await svc.restart(session.id, SIZE);
    await waitFor(async () => fs.existsSync(argvFile) && argv().includes('--resume'));
    expect(argv()).toEqual([other, '--resume', session.agentSessionId]);
    expect(restarted).toMatchObject({ id: session.id, name: session.name, agentSessionId: session.agentSessionId, status: 'running', exitReason: null });
    // The one end was the restart's own stop, and the flag does not outlive it.
    expect(flags).toEqual([true]);
    expect(svc.isStoppingForRestart(session.id)).toBe(false);
  });

  it('does not flag an End session stop', async () => {
    const flags: boolean[] = [];
    const made: { svc?: SessionService } = {};
    const { svc, session } = await startLive({ onEnded: (id) => void flags.push(made.svc?.isStoppingForRestart(id) ?? true) });
    made.svc = svc;
    await svc.end(session.id);
    expect(flags).toEqual([false]);
  });

  it('runs one restart for two calls in flight', async () => {
    const signals: NodeJS.Signals[] = [];
    const { svc, session } = await startLive({
      signal: (pid, sig) => {
        signals.push(sig);
        process.kill(pid, sig);
      },
    });
    const [a, b] = await Promise.all([svc.restart(session.id, SIZE), svc.restart(session.id, SIZE)]);
    expect(signals).toEqual(['SIGTERM']);
    expect(a).toEqual(b);
    await expect(svc.resume(session.id, SIZE)).rejects.toThrow(/still running/);
  });

  it('keeps the session running and starts nothing when the harness does not stop', async () => {
    const { svc, store, session } = await startLive({ signal: () => undefined, endGraceMs: { term: 100, hup: 100, kill: 100 } });
    await expect(svc.restart(session.id, SIZE)).rejects.toThrow(/still running/);
    expect(store.get(session.id)?.status).toBe('running');
    expect(svc.isStoppingForRestart(session.id)).toBe(false);
    expect(fs.existsSync(argvFile)).toBe(false);
  });

  it('leaves the session killed and resumable when the new start fails before tmux', async () => {
    const found: { path: string | null } = { path: stub };
    const { svc, store, session } = await startLive({
      profiles: { get: () => profile({ env: { STUB_ARGV: argvFile, STUB_SLEEP: '1' }, resolvedPath: found.path }) },
    });
    found.path = null;
    await expect(svc.restart(session.id, SIZE)).rejects.toThrow(/is not found on this machine/);
    await svc.reconcile();
    expect(store.get(session.id)).toMatchObject({ status: 'exited', exitReason: 'killed', agentSessionId: session.agentSessionId });
  });

  // The old tmux session is already removed here: reconciliation must not turn the row into `lost` (resumed on open).
  it('stays killed, not lost, when tmux cannot create the new session, until a resume succeeds', async () => {
    const fail = { now: false };
    const real = tmuxServer.createSession.bind(tmuxServer);
    const failing = Object.create(tmuxServer) as TmuxServer;
    failing.createSession = (input) => (fail.now ? Promise.reject(new Error('boom')) : real(input));
    const { svc, store, session } = await startLive({ tmux: failing });
    fail.now = true;
    await expect(svc.restart(session.id, SIZE)).rejects.toThrow('The session could not be started: boom');
    await svc.onViewClosed(session.id);
    await svc.reconcile();
    expect(store.get(session.id)?.exitReason).toBe('killed');

    fail.now = false;
    expect(await svc.resume(session.id, SIZE)).toMatchObject({ status: 'running', exitReason: null });
  });

  it('ignores a view-closed check that was answered from before the restart', async () => {
    let answer: (present: boolean) => void = () => undefined;
    const slow = Object.create(tmuxServer) as TmuxServer;
    slow.hasSession = () => new Promise<boolean>((resolve) => (answer = resolve));
    const { svc, store, session } = await startLive({ tmux: slow });
    const closed = svc.onViewClosed(session.id);
    await svc.restart(session.id, SIZE);
    answer(false);
    await closed;
    expect(store.get(session.id)).toMatchObject({ status: 'running', exitReason: null });
  });

  it('refuses a session without a stored id and leaves it running', async () => {
    const { svc, store, session } = await startLive({}, { builtIn: null });
    await expect(svc.restart(session.id, SIZE)).rejects.toThrow(/no stored conversation/);
    expect(store.get(session.id)?.status).toBe('running');
  });

  it('refuses an ended session and starts nothing', async () => {
    const { svc, store, session } = await startLive();
    await svc.end(session.id);
    await expect(svc.restart(session.id, SIZE)).rejects.toThrow(/no longer running/);
    expect(store.get(session.id)?.exitReason).toBe('killed');
    expect(fs.existsSync(argvFile)).toBe(false);
  });
});
