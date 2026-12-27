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

// 036: the agent session id is stored, passed as --session-id on start, and --resume <id> on resume. Real tmux on a
// throwaway socket; the harness is a stub that records its argv (NUL-separated) and exits at once.

const SOCKET = `seh-resume-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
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

// The argv file appears complete or not at all: the tests read it as soon as it exists.
const RECORD_ARGV = [
  ': > "$STUB_ARGV.tmp"',
  'for a in "$@"; do printf "%s\\0" "$a" >> "$STUB_ARGV.tmp"; done',
  'mv "$STUB_ARGV.tmp" "$STUB_ARGV"',
];

// The standard stub: records its argv and, with STUB_SLEEP, stays alive like a running harness.
function writeStub(body: string[] = [
  ...RECORD_ARGV,
  'if [ -n "$STUB_SLEEP" ]; then sleep 1000; fi',
  'exit 0',
]): void {
  fs.writeFileSync(stub, ['#!/bin/sh', ...body, ''].join('\n'), { mode: 0o755 });
}

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-resume-'));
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

describe('agent session id on start', () => {
  it('passes a fresh --session-id equal to the stored id for claude-code, and differs per start', async () => {
    const { svc } = makeService();
    const a = await svc.start(START);
    await waitFor(async () => fs.existsSync(argvFile));
    const argsA = argv();
    expect(argsA.filter((x) => x === '--session-id')).toHaveLength(1);
    const idA = argsA[argsA.indexOf('--session-id') + 1];
    expect(idA).toMatch(UUID);
    expect(a.agentSessionId).toBe(idA);

    fs.rmSync(argvFile, { force: true });
    const b = await svc.start({ ...START, name: 'second' });
    await waitFor(async () => fs.existsSync(argvFile));
    expect(b.agentSessionId).toMatch(UUID);
    expect(b.agentSessionId).not.toBe(a.agentSessionId);
    expect(argv()).toContain(b.agentSessionId ?? '');
  });

  it.each(['19.4.2', '19.5.0'])('passes --session-id for omp %s', async (detectedVersion) => {
    const { svc } = makeService({ builtIn: 'omp', detectedVersion });
    const s = await svc.start(START);
    await waitFor(async () => fs.existsSync(argvFile));
    expect(argv().filter((x) => x === '--session-id')).toHaveLength(1);
    expect(s.agentSessionId).toMatch(UUID);
    expect(argv()[argv().indexOf('--session-id') + 1]).toBe(s.agentSessionId);
  });

  // 089: omp below 19.4.2 exits with "unknown flag: --session-id".
  it.each(['19.4.0', '19.4.1', null])('starts omp %s without --session-id, stores no id and cannot resume', async (detectedVersion) => {
    const { svc } = makeService({ builtIn: 'omp', detectedVersion, args: ['--from-profile'] });
    const s = await svc.start({ ...START, model: 'm1', initialPrompt: 'hi' });
    await waitFor(async () => fs.existsSync(argvFile) && argv().length >= 4);
    expect(argv()).toEqual(['--from-profile', '--model', 'm1', 'hi']);
    expect(s.agentSessionId).toBeNull();
    await waitFor(async () => {
      await svc.reconcile();
      return svc.get(s.id)?.status === 'exited';
    });
    await expect(svc.resume(s.id, { cols: 100, rows: 30 })).rejects.toThrow('no stored conversation');
  });

  it.each(['2.1.0', null])('keeps --session-id for claude-code below minimum or unread (%s)', async (detectedVersion) => {
    const { svc } = makeService({ detectedVersion });
    const s = await svc.start(START);
    await waitFor(async () => fs.existsSync(argvFile));
    expect(s.agentSessionId).toMatch(UUID);
    expect(argv()).toEqual(expect.arrayContaining(['--session-id', s.agentSessionId ?? '']));
  });

  it('adds no id for a custom profile and stores NULL', async () => {
    const { svc } = makeService({ builtIn: null });
    const s = await svc.start(START);
    await waitFor(async () => fs.existsSync(argvFile));
    expect(argv()).not.toContain('--session-id');
    expect(s.agentSessionId).toBeNull();
  });

  it('adds no id for cursor-agent and stores NULL', async () => {
    const { svc } = makeService({ builtIn: 'cursor-agent' });
    const s = await svc.start(START);
    await waitFor(async () => fs.existsSync(argvFile));
    expect(argv()).not.toContain('--session-id');
    expect(s.agentSessionId).toBeNull();
  });
});

describe('resume', () => {
  // Starts a session and waits until the stub has exited and the row is ended by reconciliation.
  async function startEnded(svc: SessionService) {
    const s = await svc.start(START);
    await waitFor(async () => {
      await svc.reconcile();
      return svc.get(s.id)?.status === 'exited';
    });
    return s;
  }

  it('restarts with --resume <stored id>, no --session-id, no prompt, same row and tmux name', async () => {
    const { svc } = makeService();
    const s = await startEnded(svc);
    fs.rmSync(argvFile, { force: true });

    const resumed = await svc.resume(s.id, { cols: 100, rows: 30 });
    await waitFor(async () => fs.existsSync(argvFile));
    const args = argv();
    expect(args).not.toContain('--session-id');
    expect(args[args.indexOf('--resume') + 1]).toBe(s.agentSessionId);
    expect(resumed.id).toBe(s.id);
    expect(resumed.tmuxName).toBe(s.tmuxName);
    expect(resumed.agentSessionId).toBe(s.agentSessionId);
    expect(resumed.name).toBe(s.name);
    expect(resumed.status).toBe('running');
    expect(resumed.exitCode).toBeNull();
    expect(resumed.exitReason).toBeNull();
    expect(resumed.endedAt).toBeNull();
    expect(resumed.killRequested).toBe(false);
  });

  // 094: fullscreen for every Claude Code start and resume, over a profile's own value; other harnesses get nothing.
  it.each([
    ['claude-code', '1'],
    ['omp', '0'],
  ])('a %s session starts and resumes with CLAUDE_CODE_NO_FLICKER=%s', async (builtIn, expected) => {
    const envFile = path.join(dir, 'flicker');
    writeStub([
      `printf '%s' "$CLAUDE_CODE_NO_FLICKER" > "${envFile}.tmp"; mv "${envFile}.tmp" "${envFile}"`,
      ...RECORD_ARGV,
      'exit 0',
    ]);
    fs.rmSync(envFile, { force: true });
    const { svc } = makeService({ builtIn, detectedVersion: '19.4.2', env: { STUB_ARGV: argvFile, CLAUDE_CODE_NO_FLICKER: '0' } });
    const s = await startEnded(svc);
    expect(await waitFor(async () => fs.existsSync(envFile) && fs.readFileSync(envFile, 'utf8'))).toBe(expected);
    fs.rmSync(envFile, { force: true });
    await svc.resume(s.id, { cols: 100, rows: 30 });
    expect(await waitFor(async () => fs.existsSync(envFile) && fs.readFileSync(envFile, 'utf8'))).toBe(expected);
  });

  it('runs in the session directory when it has one', async () => {
    const other = fs.mkdtempSync(path.join(dir, 'sess-'));
    const { svc } = makeService();
    const s = await svc.start({ ...START, directory: other });
    await waitFor(async () => {
      await svc.reconcile();
      return svc.get(s.id)?.status === 'exited';
    });
    fs.rmSync(argvFile, { force: true });
    const cwdFile = path.join(dir, 'cwd');
    writeStub([`pwd > "${cwdFile}"`, ...RECORD_ARGV, 'exit 0']);
    await svc.resume(s.id, { cols: 100, rows: 30 });
    const cwd = await waitFor(async () => fs.existsSync(cwdFile) && fs.readFileSync(cwdFile, 'utf8').trim());
    expect(fs.realpathSync(cwd)).toBe(fs.realpathSync(other));
  });

  // 089: an id stored earlier is resumed whatever omp version is detected now.
  it.each(['19.4.2', '19.4.0'])('resumes an omp session with a stored id when %s is detected', async (detectedVersion) => {
    const s = await startEnded(makeService({ builtIn: 'omp', detectedVersion: '19.4.2' }).svc);
    fs.rmSync(argvFile, { force: true });
    await makeService({ builtIn: 'omp', detectedVersion }).svc.resume(s.id, { cols: 100, rows: 30 });
    await waitFor(async () => fs.existsSync(argvFile) && argv().includes('--resume'));
    expect(argv()).not.toContain('--session-id');
    expect(argv()[argv().indexOf('--resume') + 1]).toBe(s.agentSessionId);
  });

  // Reboot (acceptance 48): the tmux server disappears with the running harness; reconciliation marks the row lost.
  it('after a tmux server loss the session is lost, and resume restarts it with --resume in the same row', async () => {
    const { svc, store } = makeService({ env: { STUB_ARGV: argvFile, STUB_SLEEP: '1' } });
    const s = await svc.start(START);
    await waitFor(async () => fs.existsSync(argvFile));

    await killServer();
    await waitFor(async () => {
      await svc.reconcile();
      return svc.get(s.id)?.exitReason === 'lost';
    });
    expect(store.get(s.id)?.status).toBe('exited');

    fs.rmSync(argvFile, { force: true });
    const resumed = await svc.resume(s.id, { cols: 100, rows: 30 });
    await waitFor(async () => fs.existsSync(argvFile));
    const args = argv();
    expect(args).not.toContain('--session-id');
    expect(args[args.indexOf('--resume') + 1]).toBe(s.agentSessionId);
    expect(await tmuxServer.sessionNames()).toContain(s.tmuxName);
    expect(resumed).toMatchObject({ id: s.id, name: s.name, tmuxName: s.tmuxName, status: 'running', exitReason: null });
    expect(store.listLive().filter((x) => x.tmuxName === s.tmuxName)).toHaveLength(1);
  });

  // A pane-died event of the replaced pane, still in the event file, must not end the resumed session (review C1.1).
  it('a pane-died event of the replaced pane does not end the resumed session', async () => {
    const { svc: first, store } = makeService();
    const s = await first.start(START);
    await waitFor(async () => {
      await first.reconcile();
      return first.get(s.id)?.status === 'exited';
    });
    // The old pane's event: it was written by the hook and is still unread.
    fs.appendFileSync(path.join(dir, 'events.log'), `pane-died ${s.tmuxName} 0\n`);

    // The resumed harness stays alive, so only a stale event could end the row.
    const { svc: second } = makeService({ env: { STUB_ARGV: argvFile, STUB_SLEEP: '1' } });
    await second.resume(s.id, { cols: 100, rows: 30 });
    second.drainEvents();
    expect(store.get(s.id)?.status).toBe('running');
    expect(store.get(s.id)?.exitReason).toBeNull();
  });

  // A late event of the replaced pane (written after resume's own drain) names another pane id: ignored. An event of
  // the resumed pane itself still ends the row (review C1.1, pass 2).
  it('after resume, a pane-died of another pane is ignored and one of the resumed pane ends the row', async () => {
    const { svc: first, store } = makeService();
    const s = await first.start(START);
    await waitFor(async () => {
      await first.reconcile();
      return first.get(s.id)?.status === 'exited';
    });

    const { svc: second } = makeService({ env: { STUB_ARGV: argvFile, STUB_SLEEP: '1' } });
    await second.resume(s.id, { cols: 100, rows: 30 });
    const current = (await tmuxServer.panes())?.find((p) => p.sessionName === s.tmuxName);
    expect(current?.paneId).toMatch(/^%\d+$/);
    expect(current?.pid).toEqual(expect.any(Number));

    // Another pane's exit: its pid differs from the resumed pane's (a stale event from the replaced pane is the same case).
    fs.appendFileSync(path.join(dir, 'events.log'), `pane-died ${s.tmuxName} 0 %999999 999999\n`);
    second.drainEvents();
    expect(store.get(s.id)?.status).toBe('running');

    fs.appendFileSync(path.join(dir, 'events.log'), `pane-died ${s.tmuxName} 5 ${current?.paneId ?? ''} ${current?.pid ?? ''}\n`);
    second.drainEvents();
    expect(store.get(s.id)).toMatchObject({ status: 'exited', exitCode: 5, exitReason: null });
  });

  // The session-closed of the replaced tmux session, written after resume, must not mark the resumed row lost (C1.1).
  it('after resume, a session-closed of the replaced session does not mark the row lost', async () => {
    const { svc: first, store } = makeService();
    const s = await first.start(START);
    await waitFor(async () => {
      await first.reconcile();
      return first.get(s.id)?.status === 'exited';
    });
    const { svc: second } = makeService({ env: { STUB_ARGV: argvFile, STUB_SLEEP: '1' } });
    await second.resume(s.id, { cols: 100, rows: 30 });

    fs.appendFileSync(path.join(dir, 'events.log'), `session-closed ${s.tmuxName}\n`);
    second.drainEvents();
    expect(store.get(s.id)).toMatchObject({ status: 'running', exitReason: null });
  });

  it('refuses a running session and leaves the row unchanged', async () => {
    const { svc, store } = makeService({ env: { STUB_ARGV: argvFile, STUB_SLEEP: '1' } });
    const s = await svc.start({ ...START });
    await expect(svc.resume(s.id, { cols: 100, rows: 30 })).rejects.toThrow(/still running/);
    expect(store.get(s.id)?.status).toBe('running');
  });

  it('refuses a session without a stored id and leaves the row unchanged', async () => {
    const { svc, store } = makeService({ builtIn: null });
    const s = await startEnded(svc);
    await expect(svc.resume(s.id, { cols: 100, rows: 30 })).rejects.toThrow(/no stored conversation/);
    expect(store.get(s.id)?.status).toBe('exited');
    expect(store.get(s.id)?.exitReason).toBeNull();
  });
});
