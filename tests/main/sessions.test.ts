import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runMigrations } from '../../src/main/db/migrate';
import type { Db } from '../../src/main/db/database';
import { EventLog } from '../../src/main/sessions/eventLog';
import { SessionService, type HarnessLaunch, type SessionServiceDeps } from '../../src/main/sessions/sessionService';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { TmuxServer } from '../../src/main/sessions/tmuxServer';
import { StatusRouter } from '../../src/main/status/router';
import type { HarnessProfile } from '../../src/main/harness/profiles';
import type { Project, Workspace } from '../../src/main/projects/projectStore';

// Real tmux on a throwaway socket. The harness is a stub script that records its argv (NUL-separated) and
// environment, then exits with STUB_EXIT or sleeps. Every assertion is on tmux state or the stub's output.

// Every wait is bounded by waitFor's deadline (30 s); the default 5 s test timeout would cut it short on a loaded runner.
vi.setConfig({ testTimeout: 60000, hookTimeout: 60000 });

const SOCKET = `seh-test-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
const tmuxServer = new TmuxServer(SOCKET);
let dir: string;
let stub: string;
let db: Db;

const WORKSPACE_DIR = () => dir;

function profile(overrides: Partial<HarnessProfile> = {}): HarnessProfile {
  return {
    id: 'stub',
    name: 'Stub',
    builtIn: null,
    command: 'stub',
    args: [],
    env: {},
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

function makeService(overrides: Partial<SessionServiceDeps> = {}, profileOverrides: Partial<HarnessProfile> = {}) {
  const events = new EventLog(path.join(dir, 'events.log'));
  const store = new SessionStore(db);
  const ws: Workspace = {
    id: 'ws1', projectId: 'p1', name: 'WS', harnessProfileId: 'stub', directory: WORKSPACE_DIR(),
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
    baseEnv: () => ({ PATH: process.env.PATH ?? '', LANG: 'en_US.UTF-8', LC_CTYPE: 'UTF-8', UNRELATED: 'no' }),
    ...overrides,
  });
  return { svc, store, events };
}

function argvOf(file: string): string[] {
  return fs.readFileSync(file, 'utf8').split('\0').filter((_, i, a) => i < a.length - 1);
}

async function waitFor<T>(check: () => Promise<T | null | undefined | false>, timeoutMs = 30000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 100));
  }
}

// kill-server returns before the server is gone (tmux 3.4 on Linux): a command sent in between reaches the dying
// server and fails with "server exited unexpectedly".
async function killServer(): Promise<void> {
  await tmuxServer.run(['kill-server']);
  await waitFor(async () => (await tmuxServer.serverState()) === 'absent');
}

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-sessions-'));
  stub = path.join(dir, 'stub');
  fs.writeFileSync(
    stub,
    [
      '#!/bin/sh',
      // Each file is written whole under a temporary name and renamed, so a test that sees the file sees all of it.
      ': > "$STUB_ARGV.tmp"',
      'for a in "$@"; do printf "%s\\0" "$a" >> "$STUB_ARGV.tmp"; done',
      'printf "%s\\n" "$SEHD_TEST" > "$STUB_ENV.tmp"',
      'printf "%s" "$PATH" > "$STUB_ENV.path.tmp"',
      'mv "$STUB_ENV.tmp" "$STUB_ENV"',
      'mv "$STUB_ENV.path.tmp" "$STUB_ENV.path"',
      'mv "$STUB_ARGV.tmp" "$STUB_ARGV"',
      'if [ -n "$STUB_SLEEP" ]; then sleep 1000; fi',
      'exit "${STUB_EXIT:-0}"',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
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
  // tmux may still be removing its socket after kill-server: retry instead of failing with ENOTEMPTY.
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

beforeEach(async () => {
  await killServer();
  for (const f of ['argv', 'env', 'env.path']) fs.rmSync(path.join(dir, f), { force: true });
  db.exec('DELETE FROM sessions');
});

// tmux 3.4 on Linux sometimes never records the exit status of a process that exits right after it starts, under load
// (measured: about 1 in 60 starts with 1 CPU shared by busy loops): the pane is dead with neither status nor signal, and no
// pane-died hook runs. A test that asserts the exit code needs a start where tmux did record it, so this starts again
// when tmux lost it. The service's own handling of that case is covered by 'a dead pane whose exit status ...'.
async function startExiting(svc: SessionService, code: string) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const session = await svc.start(baseInput({ STUB_EXIT: code }));
    const settled = await waitFor(async () => {
      const pane = (await tmuxServer.panes())?.find((p) => p.sessionName === session.tmuxName);
      if (!pane?.dead) return null;
      return pane.deadStatus !== null ? 'recorded' : 'lost';
    }).catch(() => 'lost');
    // A dead pane gets a moment longer: its status may still be on its way.
    if (settled === 'recorded') return session;
    const later = await waitFor(async () => (await tmuxServer.panes())?.find((p) => p.sessionName === session.tmuxName)?.deadStatus !== null || null, 2500).catch(() => false);
    if (later) return session;
  }
  throw new Error('tmux recorded no exit status in 8 starts');
}

function baseInput(extra: Record<string, string> = {}) {
  return {
    workspaceId: 'ws1',
    cols: 132,
    rows: 41,
    env: { STUB_ARGV: path.join(dir, 'argv'), STUB_ENV: path.join(dir, 'env'), SEHD_TEST: 'marker-42', ...extra },
  };
}

describe('tmux session start', () => {
  it('starts the session on the app socket and sets the server options', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    expect(await tmuxServer.sessionNames()).toContain(session.tmuxName);
    expect(await tmuxServer.exec(['show-options', '-g', 'history-limit'])).toContain('50000');
    expect(await tmuxServer.exec(['show-options', '-g', 'status'])).toContain('off');
    expect(await tmuxServer.exec(['show-options', '-g', 'mouse'])).toContain('on');
    expect(await tmuxServer.exec(['show-options', '-s', 'set-clipboard'])).toContain('external');
    expect(await tmuxServer.exec(['show-options', '-g', '-w', 'remain-on-exit'])).toMatch(/^remain-on-exit on$/m);
    expect(await tmuxServer.exec(['show-options', '-g', '-w', 'window-size'])).toContain('latest');
  });

  it('styles the windows with the theme colours of the time of each start (017)', async () => {
    let style = 'bg=#101112,fg=#e0e1e2';
    const { svc } = makeService({ windowStyle: () => style });
    await svc.start(baseInput({ STUB_SLEEP: '1' }));
    expect(await tmuxServer.exec(['show-options', '-g', '-w', 'window-style'])).toContain('bg=#101112,fg=#e0e1e2');
    style = 'bg=#f0f1f2,fg=#202122';
    await svc.start(baseInput({ STUB_SLEEP: '1' }));
    expect(await tmuxServer.exec(['show-options', '-g', '-w', 'window-style'])).toContain('bg=#f0f1f2,fg=#202122');
  });

  it('creates the window at the given size before any client attaches', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    const size = await tmuxServer.exec(['display', '-p', '-t', session.tmuxName, '#{window_width}x#{window_height}']);
    expect(size.trim()).toBe('132x41');
  });

  it('passes the env prefix, the model, the prompt and each value as one unchanged argument', async () => {
    const { svc } = makeService();
    const tricky = `two words "quoted" it's $HOME \`x\``;
    await svc.start({ ...baseInput(), model: 'opus 5', initialPrompt: tricky });
    // The stub truncates the file and then appends each argument: wait for all three, not for the first partial read.
    const argv = await waitFor(async () => {
      const read = fs.existsSync(path.join(dir, 'argv')) ? argvOf(path.join(dir, 'argv')) : null;
      return read && read.length === 3 ? read : null;
    });
    expect(argv).toEqual(['--model', 'opus 5', tricky]);
    const env = await waitFor(async () => fs.existsSync(path.join(dir, 'env')) && fs.readFileSync(path.join(dir, 'env'), 'utf8'));
    expect(env.trim()).toBe('marker-42');
  });

  it('does not pass a model or prompt when the profile has no template for it', async () => {
    const { svc } = makeService({}, { modelTemplate: '', promptTemplate: '' });
    const session = await svc.start({ ...baseInput(), model: 'opus', initialPrompt: 'hello' });
    expect(session.model).toBeNull();
    expect(session.initialPrompt).toBeNull();
    await waitFor(async () => fs.existsSync(path.join(dir, 'argv')));
    expect(argvOf(path.join(dir, 'argv'))).toEqual([]);
  });

  it('gives a session without a name the harness name and a per-workspace number', async () => {
    const { svc } = makeService();
    const a = await svc.start({ ...baseInput({ STUB_SLEEP: '1' }) });
    const b = await svc.start({ ...baseInput({ STUB_SLEEP: '1' }) });
    expect(a.name).toBe('Stub 1');
    expect(b.name).toBe('Stub 2');
    const named = await svc.start({ ...baseInput({ STUB_SLEEP: '1' }), name: 'Mine' });
    expect(named.name).toBe('Mine');
  });

  it('marks a generated name as default and a given or renamed name as user, and replaces only a default name once (021)', async () => {
    const { svc, store } = makeService();
    const generated = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    expect(generated.nameSource).toBe('default');
    expect(store.setAutoName(generated.id, 'Fix the login redirect bug')).toBe(true);
    const auto = store.get(generated.id);
    expect(auto?.name).toBe('Fix the login redirect bug');
    expect(auto?.nameSource).toBe('auto');
    expect(store.setAutoName(generated.id, 'A second prompt')).toBe(false);
    expect(store.get(generated.id)?.name).toBe('Fix the login redirect bug');

    const given = await svc.start({ ...baseInput({ STUB_SLEEP: '1' }), name: 'Mine' });
    expect(given.nameSource).toBe('user');
    expect(store.setAutoName(given.id, 'Other')).toBe(false);
    expect(store.get(given.id)?.name).toBe('Mine');

    svc.rename(generated.id, 'Renamed');
    expect(store.get(generated.id)?.nameSource).toBe('user');
  });

  it('names a session without a given name from its initial prompt at start, and keeps a given name (021)', async () => {
    const { svc, store } = makeService();
    const prompted = await svc.start({ ...baseInput({ STUB_SLEEP: '1' }), initialPrompt: 'Add tests for the parser' });
    expect(prompted.name).toBe('Add tests for the parser');
    expect(prompted.nameSource).toBe('auto');
    expect(store.get(prompted.id)?.name).toBe('Add tests for the parser');
    const given = await svc.start({ ...baseInput({ STUB_SLEEP: '1' }), initialPrompt: 'Add tests', name: 'x' });
    expect(given.name).toBe('x');
    expect(given.nameSource).toBe('user');
  });

  it('names a default-named session from the first qualifying hook prompt only, once (021)', async () => {
    const { svc, store } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    expect(svc.autoNameFromPrompt(session.id, '/model')).toBe(false);
    expect(svc.autoNameFromPrompt(session.id, 'Fix the login redirect bug')).toBe(true);
    expect(svc.autoNameFromPrompt(session.id, 'A later prompt')).toBe(false);
    expect(store.get(session.id)?.name).toBe('Fix the login redirect bug');
  });

  it('stores the directory chosen for a session and refuses a directory that does not exist', async () => {
    const { svc } = makeService();
    const chosen = await svc.start({ ...baseInput({ STUB_SLEEP: '1' }), directory: process.cwd() });
    expect(chosen.directory).toBe(process.cwd());
    const plain = await svc.start({ ...baseInput({ STUB_SLEEP: '1' }) });
    expect(plain.directory).toBeNull();
    await expect(
      svc.start({ ...baseInput({ STUB_SLEEP: '1' }), directory: `${process.cwd()}/no-such-directory-010` }),
    ).rejects.toThrow('The directory does not exist');
  });

  it('renames a session, stores the name, and leaves the tmux session name unchanged', async () => {
    const { svc, store } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    const renamed = svc.rename(session.id, '  Refactor  ');
    expect(renamed.name).toBe('Refactor');
    expect(renamed.tmuxName).toBe(session.tmuxName);
    expect(store.get(session.id)?.name).toBe('Refactor');
    expect(await tmuxServer.sessionNames()).toContain(session.tmuxName);
  });

  it('refuses a start when tmux is missing or too old, and starts nothing', async () => {
    const { svc } = makeService({
      guard: async () => ({ allowed: false, reason: 'tmux 3.3 is older than the required 3.4.', command: 'brew install tmux' }),
    });
    await expect(svc.start(baseInput())).rejects.toThrow('tmux 3.3 is older');
    expect(await tmuxServer.serverState()).toBe('absent');
  });

  it('passes an environment variable through to the harness process', async () => {
    const { svc } = makeService({}, { env: { FROM_PROFILE: 'p' } });
    await svc.start({ ...baseInput(), env: { ...baseInput().env, EXTRA_ONE: 'e' } });
    await waitFor(async () => fs.existsSync(path.join(dir, 'env')));
    expect(fs.readFileSync(path.join(dir, 'env'), 'utf8').trim()).toBe('marker-42');
  });

  // sehd (016): its directory comes first on the session PATH; the login-shell PATH follows unchanged.
  it('puts the sehd directory first on PATH, ahead of the login-shell PATH', async () => {
    const { svc } = makeService({ status: { binDir: '/opt/seh/bin', environment: () => ({}), invalidate: () => undefined } });
    await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(async () => fs.existsSync(`${path.join(dir, 'env')}.path`));
    expect(fs.readFileSync(`${path.join(dir, 'env')}.path`, 'utf8')).toBe(`/opt/seh/bin:${process.env.PATH ?? ''}`);
  });

  it('leaves PATH as the login shell gives it when no sehd directory is configured', async () => {
    const { svc } = makeService();
    await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(async () => fs.existsSync(`${path.join(dir, 'env')}.path`));
    expect(fs.readFileSync(`${path.join(dir, 'env')}.path`, 'utf8')).toBe(process.env.PATH ?? '');
  });
});

describe('exit detection', () => {
  it('a harness that exits with code 7 ends as exited with code 7', async () => {
    const { svc } = makeService();
    const session = await startExiting(svc, '7');
    const ended = await waitFor(async () => {
      await svc.reconcile();
      const s = svc.get(session.id);
      return s?.status === 'exited' ? s : null;
    });
    expect(ended.exitCode).toBe(7);
    expect(ended.exitReason).toBeNull();
  });

  it('calls onEnded once when a session ends, so its scrollback can be stored (014)', async () => {
    const ended: string[] = [];
    const { svc } = makeService({ onEnded: (id) => void ended.push(id) });
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(async () => (await tmuxServer.panes()).find((p) => p.sessionName === session.tmuxName)?.pid);
    await svc.end(session.id);
    await waitFor(async () => {
      await svc.reconcile();
      return svc.get(session.id)?.status === 'exited' ? true : null;
    });
    expect(ended).toEqual([session.id]);
  });

  it('End session signals the harness: exited, reason killed, tmux session kept with a dead pane and capturable output', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(async () => (await tmuxServer.panes()).find((p) => p.sessionName === session.tmuxName)?.pid);
    await svc.end(session.id);
    const ended = await waitFor(async () => {
      await svc.reconcile();
      const s = svc.get(session.id);
      return s?.status === 'exited' ? s : null;
    });
    expect(ended.exitReason).toBe('killed');
    expect(await tmuxServer.sessionNames()).toContain(session.tmuxName);
    const pane = (await tmuxServer.panes()).find((p) => p.sessionName === session.tmuxName);
    expect(pane?.dead).toBe(true);
    expect(await svc.capture(session.id, 'screen')).toBeDefined();
  });

  // A real interactive bash ignores SIGTERM, so End session has to go further than that.
  async function startShell(svc: SessionService, script: string[]) {
    const session = await svc.start(baseInput());
    // Wait for the shell to run a command, not for a prompt character: the prompt is `$` for a user and `#` for root.
    // Arithmetic makes the marker's output differ from its typed text, so only the output matches.
    await tmuxServer.exec(['send-keys', '-t', `=${session.tmuxName}:`, 'echo ready-$((1+1))', 'Enter']);
    await waitFor(async () => (await tmuxServer.paneText(session.tmuxName))?.includes('ready-2'));
    for (const line of script) await tmuxServer.exec(['send-keys', '-t', `=${session.tmuxName}:`, line, 'Enter']);
    return session;
  }
  const INTERACTIVE_BASH = { resolvedPath: '/bin/bash', args: ['--norc', '--noprofile', '-i'] };
  const paneOf = async (tmuxName: string) => (await tmuxServer.panes())?.find((p) => p.sessionName === tmuxName);

  it('End session ends an interactive shell, which ignores SIGTERM', async () => {
    const { svc } = makeService({}, INTERACTIVE_BASH);
    const session = await startShell(svc, []);
    await svc.end(session.id);
    expect((await paneOf(session.tmuxName))?.dead).toBe(true);
    await svc.reconcile();
    expect(svc.get(session.id)).toMatchObject({ status: 'exited', exitReason: 'killed' });
  }, 20000);

  it('End session ends a process that ignores SIGTERM and SIGHUP', async () => {
    const { svc } = makeService({ endGraceMs: { term: 300, hup: 300, kill: 3000 } }, INTERACTIVE_BASH);
    const session = await startShell(svc, ["trap '' TERM HUP; echo ignoring-$((1+1))"]);
    await waitFor(async () => (await tmuxServer.paneText(session.tmuxName))?.includes('ignoring-2'));
    await svc.end(session.id);
    expect((await paneOf(session.tmuxName))?.dead).toBe(true);
    await svc.reconcile();
    expect(svc.get(session.id)).toMatchObject({ status: 'exited', exitReason: 'killed' });
  }, 20000);

  it('End session says so when the process survives every signal, and the session stays running', async () => {
    const sent: NodeJS.Signals[] = [];
    const { svc } = makeService(
      { signal: (_pid, sig) => void sent.push(sig), endGraceMs: { term: 100, hup: 100, kill: 100 } },
      INTERACTIVE_BASH,
    );
    const session = await startShell(svc, []);
    await expect(svc.end(session.id)).rejects.toThrow(/still running/);
    expect(sent).toEqual(['SIGTERM', 'SIGHUP', 'SIGKILL']);
    expect(svc.get(session.id)?.status).toBe('running');
    expect((await paneOf(session.tmuxName))?.dead).toBe(false);
  }, 20000);

  it('kill-session with the server still running ends the session as lost', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await tmuxServer.exec(['kill-session', '-t', `=${session.tmuxName}`]);
    const ended = await waitFor(async () => {
      await svc.reconcile();
      const s = svc.get(session.id);
      return s?.status === 'exited' ? s : null;
    });
    expect(ended.exitReason).toBe('lost');
    expect(ended.exitCode).toBeNull();
  });

  it('kill-server ends every session as lost, never killed', async () => {
    const { svc } = makeService();
    const a = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    const b = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await killServer();
    await svc.reconcile();
    for (const id of [a.id, b.id]) {
      const s = svc.get(id);
      expect(s?.status).toBe('exited');
      expect(s?.exitReason).toBe('lost');
    }
  });

  it('an ended session whose tmux session is removed by hand becomes lost at reconciliation', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_EXIT: '7' }));
    await waitFor(async () => {
      await svc.reconcile();
      return svc.get(session.id)?.status === 'exited';
    });
    await tmuxServer.exec(['kill-session', '-t', `=${session.tmuxName}`]);
    // Killing the last session stops the server, which answers "unknown" while it goes down: reconcile until it knows.
    await waitFor(async () => {
      await svc.reconcile();
      return svc.get(session.id)?.exitReason === 'lost';
    });
    expect(svc.get(session.id)?.exitReason).toBe('lost');
  });

  it('the view PTY client ending with the tmux session gone ends the session as lost, without the timer', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await tmuxServer.exec(['kill-session', '-t', `=${session.tmuxName}`]);
    // The server of the last session goes down with it and answers "unknown" meanwhile: ask until it knows.
    const after = await waitFor(async () => {
      const s = await svc.onViewClosed(session.id);
      return s?.status === 'exited' ? s : null;
    });
    expect(after?.status).toBe('exited');
    expect(after?.exitReason).toBe('lost');
  });

  it('leaves a session created by hand on the app socket, and reconciliation never records it', async () => {
    const { svc, store } = makeService();
    await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await tmuxServer.exec(['new-session', '-d', '-s', 'by-hand', 'sleep 1000']);
    await svc.reconcile();
    expect(await tmuxServer.sessionNames()).toContain('by-hand');
    expect(store.listLive().map((s) => s.tmuxName)).not.toContain('by-hand');
  });
});

// A tmux query that fails must never be read as "no sessions": a live session stays running.
describe('unknown tmux answers', () => {
  class FailingNames extends TmuxServer {
    override async sessionNames(): Promise<Set<string> | null> {
      return null;
    }
  }

  it('does not mark a running session lost when the session list cannot be read', async () => {
    const { svc } = makeService({ tmux: new FailingNames(SOCKET) });
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await svc.reconcile();
    expect(svc.get(session.id)?.status).toBe('running');
    expect(svc.get(session.id)?.exitReason).toBeNull();
  });

  // Every tmux command fails to run (binary missing or killed): no query answers, so nothing may change.
  class NoAnswer extends TmuxServer {
    override async run(): Promise<{ code: number; stdout: string; stderr: string }> {
      return { code: -1, stdout: '', stderr: '' };
    }
  }

  it('reports unknown server state and no pane or session list when tmux does not answer', async () => {
    const tmux = new NoAnswer(SOCKET);
    expect(await tmux.serverState()).toBe('unknown');
    expect(await tmux.panes()).toBeNull();
    expect(await tmux.sessionNames()).toBeNull();
    expect(await tmux.hasSession('anything')).toBeNull();
  });

  it('a view close with tmux unanswered leaves the running session running', async () => {
    const { svc } = makeService({ tmux: new NoAnswer(SOCKET) });
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    const after = await svc.onViewClosed(session.id);
    expect(after?.status).toBe('running');
    expect(after?.exitReason).toBeNull();
  });
});

// tmux marks a pane dead when its pty closes and fills in the exit status only once it has reaped the process: a
// reconciliation in between sees a dead pane without a status (seen on loaded Linux runners).
describe('a dead pane whose exit status tmux has not read yet', () => {
  type Dead = { dead: boolean; deadStatus: number | null; deadSignalled: boolean };
  class Scripted extends TmuxServer {
    state: Dead = { dead: true, deadStatus: null, deadSignalled: false };
    override async panes() {
      const real = await super.panes();
      return real === null ? null : real.map((p) => ({ ...p, ...this.state }));
    }
  }

  it('is not ended with a null exit code: the row waits until the status is known', async () => {
    const tmux = new Scripted(SOCKET);
    const { svc } = makeService({ tmux });
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await svc.reconcile();
    expect(svc.get(session.id)?.status).toBe('running');
    tmux.state = { dead: true, deadStatus: 7, deadSignalled: false };
    await svc.reconcile();
    expect(svc.get(session.id)).toMatchObject({ status: 'exited', exitCode: 7, exitReason: null });
  });

  it('is ended without a code when tmux never reports a status, so the row does not stay running for good', async () => {
    const tmux = new Scripted(SOCKET);
    const { svc } = makeService({ tmux, unsettledPaneMs: 150 });
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await svc.reconcile();
    expect(svc.get(session.id)?.status).toBe('running');
    await new Promise((r) => setTimeout(r, 250));
    await svc.reconcile();
    expect(svc.get(session.id)).toMatchObject({ status: 'exited', exitCode: null, exitReason: null });
  });

  it('is ended once the harness is known to have been killed by a signal', async () => {
    const tmux = new Scripted(SOCKET);
    tmux.state = { dead: true, deadStatus: null, deadSignalled: true };
    const { svc } = makeService({ tmux });
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await svc.reconcile();
    expect(svc.get(session.id)).toMatchObject({ status: 'exited', exitCode: null });
  });
});

describe('view close', () => {
  it('a view close while the tmux session is alive keeps the session running', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    const after = await svc.onViewClosed(session.id);
    expect(after?.status).toBe('running');
    expect(after?.exitReason).toBeNull();
  });
});

describe('ended sessions are not overwritten', () => {
  it('a later lost write does not replace an exit code already recorded', async () => {
    const { svc, store } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    store.end(session.id, { exitCode: 7, exitReason: null }, '2026-01-01T00:00:00Z');
    store.end(session.id, { exitCode: null, exitReason: 'lost' }, '2026-01-01T00:00:01Z');
    expect(svc.get(session.id)?.exitCode).toBe(7);
    expect(svc.get(session.id)?.exitReason).toBeNull();
  });
});

describe('event log', () => {
  function logFile(name: string): string {
    return path.join(dir, `log-${name}`);
  }

  it('keeps an unfinished line until its newline arrives', () => {
    const file = logFile('split');
    fs.writeFileSync(file, 'pane-died a 3');
    const log = new EventLog(file);
    expect(log.drain()).toEqual([]);
    fs.appendFileSync(file, '\n');
    // A line without a pane id (written before 036) has no pane id.
    expect(log.drain()).toEqual([{ kind: 'pane-died', sessionName: 'a', exitStatus: 3, paneId: null, panePid: null }]);
  });

  it('reads the pane id of a pane-died line', () => {
    const file = logFile('pane-id');
    fs.writeFileSync(file, 'pane-died a 3 %42 4242\n');
    const log = new EventLog(file);
    expect(log.drain()).toEqual([{ kind: 'pane-died', sessionName: 'a', exitStatus: 3, paneId: '%42', panePid: 4242 }]);
  });

  it('joins a multibyte character split across two reads', () => {
    const file = logFile('multibyte');
    const bytes = Buffer.from('session-closed ż\n', 'utf8');
    const cut = bytes.indexOf(0xc5) + 1;
    fs.writeFileSync(file, bytes.subarray(0, cut));
    const log = new EventLog(file);
    expect(log.drain()).toEqual([]);
    fs.appendFileSync(file, bytes.subarray(cut));
    expect(log.drain()).toEqual([{ kind: 'session-closed', sessionName: 'ż' }]);
  });

  it('reads the rewritten file from the start after it was truncated', () => {
    const file = logFile('truncate');
    fs.writeFileSync(file, 'session-closed a\n');
    const log = new EventLog(file);
    expect(log.drain()).toEqual([{ kind: 'session-closed', sessionName: 'a' }]);
    fs.writeFileSync(file, 'pane-died b 0\n');
    expect(log.drain()).toEqual([{ kind: 'pane-died', sessionName: 'b', exitStatus: 0, paneId: null, panePid: null }]);
  });

  it('skipExisting ignores what was in the file before start', () => {
    const file = logFile('skip');
    fs.writeFileSync(file, 'session-closed old\n');
    const log = new EventLog(file);
    log.skipExisting();
    expect(log.drain()).toEqual([]);
    fs.appendFileSync(file, 'session-closed new\n');
    expect(log.drain()).toEqual([{ kind: 'session-closed', sessionName: 'new' }]);
  });

  it('a truncated file is read without a pending byte from the old content', () => {
    const file = logFile('truncate-pending');
    fs.writeFileSync(file, Buffer.concat([Buffer.from('session-closed '), Buffer.from([0xc5])]));
    const log = new EventLog(file);
    expect(log.drain()).toEqual([]);
    fs.writeFileSync(file, 'pane-died b 0\n');
    expect(log.drain()).toEqual([{ kind: 'pane-died', sessionName: 'b', exitStatus: 0, paneId: null, panePid: null }]);
  });
});

describe('session service edges', () => {
  class NoAnswer extends TmuxServer {
    override async run(): Promise<{ code: number; stdout: string; stderr: string }> {
      return { code: -1, stdout: '', stderr: '' };
    }
  }

  it('end() throws and leaves the session running when tmux does not answer', async () => {
    const session = await makeService().svc.start(baseInput({ STUB_SLEEP: '1' }));
    // Same database, tmux unanswered: the session is still running and end() says why it did not end.
    const { svc } = makeService({ tmux: new NoAnswer(SOCKET) });
    await expect(svc.end(session.id)).rejects.toThrow(/did not answer/);
    expect(svc.get(session.id)?.status).toBe('running');
  });

  it('capture and attachCommand reject for an unknown session instead of throwing synchronously', async () => {
    const { svc } = makeService();
    await expect(svc.capture('no-such-session', 'screen')).rejects.toThrow(/does not exist/);
    await expect(svc.attachCommand('no-such-session')).rejects.toThrow(/does not exist/);
  });

  it('two concurrent starts in one workspace get distinct default names', async () => {
    const { svc } = makeService();
    const [a, b] = await Promise.all([svc.start(baseInput({ STUB_SLEEP: '1' })), svc.start(baseInput({ STUB_SLEEP: '1' }))]);
    expect([a.name, b.name].sort()).toEqual(['Stub 1', 'Stub 2']);
  });
});

// Exit detection through the hook event file only (pane-died / session-closed), without reconciliation.
describe('hook events', () => {
  it('pane-died records the exit code 7 from the event file alone', async () => {
    const { svc } = makeService();
    const session = await startExiting(svc, '7');
    const ended = await waitFor(() => {
      svc.drainEvents();
      const s = svc.get(session.id);
      return s?.status === 'exited' ? s : null;
    });
    expect(ended.exitCode).toBe(7);
    expect(ended.exitReason).toBeNull();
  });

  // The caller archives the session right after end() returns: archived rows are skipped by reconciliation, so the
  // row must already be recorded as ended when end() resolves.
  it('end() resolves with the row already ended, without a later reconcile', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(async () => (await tmuxServer.panes()).find((p) => p.sessionName === session.tmuxName)?.pid);
    const ended = await svc.end(session.id);
    expect(ended.status).toBe('exited');
    expect(ended.exitReason).toBe('killed');
  });

  it('End session ends as killed from the event file alone', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(async () => (await tmuxServer.panes()).find((p) => p.sessionName === session.tmuxName)?.pid);
    await svc.end(session.id);
    const ended = await waitFor(() => {
      svc.drainEvents();
      const s = svc.get(session.id);
      return s?.status === 'exited' ? s : null;
    });
    expect(ended.exitReason).toBe('killed');
  });

  it('runningPanes lists a running session with its tmux name and drops it once it has ended', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    expect(svc.runningPanes()).toEqual([{ sessionId: session.id, tmuxName: session.tmuxName }]);
    await waitFor(async () => (await tmuxServer.panes()).find((p) => p.sessionName === session.tmuxName)?.pid);
    await svc.end(session.id);
    await waitFor(() => {
      svc.drainEvents();
      return svc.get(session.id)?.status === 'exited' ? true : null;
    });
    expect(svc.runningPanes().map((p) => p.sessionId)).not.toContain(session.id);
  });

  it('statesFingerprint changes when a session ends, so the window is told', async () => {
    const { svc } = makeService();
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    const running = svc.statesFingerprint();
    await waitFor(async () => (await tmuxServer.panes()).find((p) => p.sessionName === session.tmuxName)?.pid);
    await svc.end(session.id);
    await waitFor(() => {
      svc.drainEvents();
      return svc.get(session.id)?.status === 'exited' ? true : null;
    });
    expect(svc.statesFingerprint()).not.toBe(running);
  });

  it('ending a session through its pane exit or End session invalidates its status token', async () => {
    const invalidated: string[] = [];
    const { svc } = makeService({
      status: { environment: (id) => ({ SEHD_TOKEN: `t-${id}` }), invalidate: (id) => invalidated.push(id) },
    });
    const exited = await svc.start(baseInput({ STUB_EXIT: '7' }));
    await waitFor(async () => {
      svc.drainEvents();
      await svc.reconcile();
      return svc.get(exited.id)?.status === 'exited' ? true : null;
    });
    expect(invalidated).toContain(exited.id);

    const killed = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(async () => (await tmuxServer.panes()).find((p) => p.sessionName === killed.tmuxName)?.pid);
    await svc.end(killed.id);
    await waitFor(() => {
      svc.drainEvents();
      return svc.get(killed.id)?.status === 'exited' ? true : null;
    });
    expect(invalidated).toContain(killed.id);
  });

  it('a failed start invalidates the token it issued, whether tmux or the store refused', async () => {
    const issuedTmux: string[] = [];
    const invalidatedByTmux: string[] = [];
    const failingTmux = Object.assign(Object.create(tmuxServer) as TmuxServer, {
      createSession: () => Promise.reject(new Error('tmux refused')),
    });
    const tmuxFailure = makeService({
      tmux: failingTmux,
      status: {
        environment: (id) => {
          issuedTmux.push(id);
          return { SEHD_TOKEN: `t-${id}` };
        },
        invalidate: (id) => invalidatedByTmux.push(id),
      },
    });
    await expect(tmuxFailure.svc.start(baseInput({ STUB_SLEEP: '1' }))).rejects.toThrow(/tmux refused/);
    expect(issuedTmux).toHaveLength(1);
    expect(invalidatedByTmux).toEqual(issuedTmux);

    const issuedStore: string[] = [];
    const invalidatedByStore: string[] = [];
    const storeFailure = makeService({
      store: Object.assign(new SessionStore(db), {
        insert: () => {
          throw new Error('database refused');
        },
      }),
      status: {
        environment: (id) => {
          issuedStore.push(id);
          return { SEHD_TOKEN: `t-${id}` };
        },
        invalidate: (id) => invalidatedByStore.push(id),
      },
    });
    await expect(storeFailure.svc.start(baseInput({ STUB_SLEEP: '1' }))).rejects.toThrow(/database refused/);
    expect(issuedStore).toHaveLength(1);
    expect(invalidatedByStore).toEqual(issuedStore);
  });

  it('a token invalidated at end is rejected by the real router', async () => {
    const router = new StatusRouter();
    const issued: string[] = [];
    const { svc } = makeService({
      status: {
        environment: (id) => {
          const token = router.issueToken(id);
          issued.push(token);
          return { SEHD_TOKEN: token };
        },
        invalidate: (id) => router.invalidateSession(id),
      },
    });
    const session = await svc.start(baseInput({ STUB_EXIT: '3' }));
    expect(issued).toHaveLength(1);
    expect(router.handle(JSON.stringify({ token: issued[0], kind: 'event', harness: 'h', event: 'e', payload: {} })).status).toBe(200);
    await waitFor(async () => {
      svc.drainEvents();
      await svc.reconcile();
      return svc.get(session.id)?.status === 'exited' ? true : null;
    });
    expect(router.handle(JSON.stringify({ token: issued[0], kind: 'event', harness: 'h', event: 'e', payload: {} })).status).toBe(401);
  }, 15_000); // waitFor above allows 8 s for the stub to exit; the default 5 s timeout cut it short under load (063)

  it('a session asks for its status variables at start and keeps them out of its command', async () => {
    const issued: string[] = [];
    const { svc } = makeService({
      status: {
        environment: (id) => {
          issued.push(id);
          return { SEHD_TOKEN: 'secret-token-value', SEHD_SOCKET: '/s', SEHD_HOOK: '/h' };
        },
        invalidate: () => undefined,
      },
    });
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    expect(issued).toEqual([session.id]);
    const pane = await tmuxServer.run(['display', '-p', '-t', `=${session.tmuxName}:`, '#{pane_start_command}']);
    expect(pane.stdout).toContain('exec env');
    expect(pane.stdout).not.toContain('secret-token-value');
  });

  it('reports the server as absent on a socket with no server', async () => {
    expect(await new TmuxServer(`${SOCKET}-none`).serverState()).toBe('absent');
  });
});

describe('harness status injection (009)', () => {
  it('appends the harness arguments after the profile args, then marks the session starting', async () => {
    const started: Array<[string, string | null]> = [];
    const { svc } = makeService(
      {
        status: {
          environment: (id) => ({ SEHD_TOKEN: `t-${id}` }),
          invalidate: () => undefined,
          harnessArgs: (builtIn) => ['--settings', `{"kind":"${builtIn ?? 'none'}"}`],
          started: (id, builtIn) => started.push([id, builtIn]),
        },
      },
      { builtIn: 'claude-code', args: ['--profile-arg'] },
    );
    const argvFile = path.join(dir, 'argv');
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(() => (fs.existsSync(argvFile) ? true : null));
    const argv = argvOf(argvFile);
    expect(argv.indexOf('--settings')).toBeGreaterThan(argv.indexOf('--profile-arg'));
    expect(argv[argv.indexOf('--settings') + 1]).toBe('{"kind":"claude-code"}');
    expect(started).toEqual([[session.id, 'claude-code']]);
  });

  it('gives the harness launch (binary, profile args, command env, directory) to harnessArgs and awaits async args (037)', async () => {
    const launches: HarnessLaunch[] = [];
    const { svc } = makeService(
      {
        status: {
          environment: (id) => ({ SEHD_TOKEN: `t-${id}` }),
          invalidate: () => undefined,
          harnessArgs: async (_builtIn, launch) => {
            launches.push(launch);
            await new Promise((r) => setTimeout(r, 50));
            return ['--config=/data/omp-overlay/x.yml'];
          },
        },
      },
      { builtIn: 'omp', args: ['--profile', 'p-9'], env: { OMP_PROFILE: 'work-3' } },
    );
    const argvFile = path.join(dir, 'argv');
    await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(() => (fs.existsSync(argvFile) ? true : null));
    expect(argvOf(argvFile)).toContain('--config=/data/omp-overlay/x.yml');
    expect(launches).toHaveLength(1);
    const [launch] = launches;
    expect(launch.args).toEqual(['--profile', 'p-9']);
    expect(launch.cwd).toBe(WORKSPACE_DIR());
    expect(launch.env.OMP_PROFILE).toBe('work-3');
    expect(launch.env.SEHD_TEST).toBe('marker-42');
    expect(launch.env.UNRELATED).toBeUndefined();
    expect(launch.command).toBe(profile({ builtIn: 'omp' }).resolvedPath);
  });

  it('tells harnessArgs the id of the session being started and its workspace, the same id the row gets (076)', async () => {
    const launches: HarnessLaunch[] = [];
    const { svc } = makeService(
      {
        status: {
          environment: () => ({}),
          invalidate: () => undefined,
          harnessArgs: (_builtIn, launch) => {
            launches.push(launch);
            return [];
          },
        },
      },
      { builtIn: 'claude-code' },
    );
    const input = baseInput({ STUB_SLEEP: '1' });
    const session = await svc.start(input);
    expect(launches[0].sessionId).toBe(session.id);
    expect(launches[0].workspaceId).toBe(session.workspaceId);
  });

  it('does not mark a session starting when tmux refused to create it', async () => {
    const started: string[] = [];
    const failingTmux = Object.assign(Object.create(tmuxServer) as TmuxServer, {
      createSession: () => Promise.reject(new Error('tmux refused')),
    });
    const { svc } = makeService({
      tmux: failingTmux,
      status: {
        environment: (id) => ({ SEHD_TOKEN: `t-${id}` }),
        invalidate: () => undefined,
        started: (id) => started.push(id),
      },
    });
    await expect(svc.start(baseInput({ STUB_SLEEP: '1' }))).rejects.toThrow(/tmux refused/);
    expect(started).toEqual([]);
  });
});

describe('omp provider from the profile (009 Q6)', () => {
  it('a new session reports the provider of its profile at start, and a changed profile value reaches the next session', async () => {
    const seen: Array<[string, string | null]> = [];
    const status = {
      environment: (id: string) => ({ SEHD_TOKEN: `t-${id}` }),
      invalidate: () => undefined,
      started: (id: string, _builtIn: string | null, provider: string | null) => seen.push([id, provider]),
    };
    const before = makeService({ status }, { builtIn: 'omp', provider: 'anthropic' });
    const first = await before.svc.start(baseInput({ STUB_SLEEP: '1' }));
    const after = makeService({ status }, { builtIn: 'omp', provider: 'openai' });
    const second = await after.svc.start(baseInput({ STUB_SLEEP: '1' }));
    expect(seen).toEqual([
      [first.id, 'anthropic'],
      [second.id, 'openai'],
    ]);
  });
});

describe('status of a session whose row cannot be recorded (009)', () => {
  it('is never marked starting', async () => {
    const started: string[] = [];
    const store = new SessionStore(db);
    store.insert = () => {
      throw new Error('db refused');
    };
    const { svc } = makeService({
      store,
      status: {
        environment: (id) => ({ SEHD_TOKEN: `t-${id}` }),
        invalidate: () => undefined,
        started: (id) => started.push(id),
      },
    });
    await expect(svc.start(baseInput({ STUB_SLEEP: '1' }))).rejects.toThrow(/db refused/);
    expect(started).toEqual([]);
  });
});

describe('survivors after an app restart (016)', () => {
  it('resumeSurvivors tells the status port about a running session whose tmux session exists', async () => {
    const resumed: Array<[string, string | null, string | null, string]> = [];
    const { svc } = makeService(
      {
        status: {
          environment: (id) => ({ SEHD_TOKEN: `t-${id}` }),
          invalidate: () => undefined,
          resumed: (id, builtIn, provider, cwd) => resumed.push([id, builtIn, provider, cwd]),
        },
      },
      { builtIn: 'claude-code', provider: 'anthropic' },
    );
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(async () => (await tmuxServer.panes()).find((p) => p.sessionName === session.tmuxName)?.pid);
    await svc.resumeSurvivors();
    expect(resumed).toEqual([[session.id, 'claude-code', 'anthropic', WORKSPACE_DIR()]]);
    await svc.end(session.id);
  });

  it('resumeSurvivors skips a session that is no longer running', async () => {
    const resumed: string[] = [];
    const { svc } = makeService({
      status: {
        environment: (id) => ({ SEHD_TOKEN: `t-${id}` }),
        invalidate: () => undefined,
        resumed: (id) => resumed.push(id),
      },
    });
    const session = await svc.start(baseInput({ STUB_SLEEP: '1' }));
    await waitFor(async () => (await tmuxServer.panes()).find((p) => p.sessionName === session.tmuxName)?.pid);
    await svc.end(session.id);
    await waitFor(async () => {
      await svc.reconcile();
      return svc.get(session.id)?.status === 'exited' ? true : null;
    });
    await svc.resumeSurvivors();
    expect(resumed).toEqual([]);
  });
});
