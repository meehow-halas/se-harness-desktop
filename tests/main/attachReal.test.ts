import os from 'node:os';
import * as pty from 'node-pty';
import { afterAll, describe, expect, it } from 'vitest';
import { AttachManager } from '../../src/main/sessions/attach';
import { TmuxServer, type TmuxResult } from '../../src/main/sessions/tmuxServer';

// Real tmux on a throwaway socket and a real PTY (node-pty) for the attach client. Only the app's attach manager is
// used; every assertion reads tmux's own state (window size, attached clients) or the PTY's exit.
// Prerequisite: node-pty's spawn-helper must be executable (see the feature log).

const socket = `seh-attach-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
const tmux = new TmuxServer(socket);
const serverOptions = [
  { scope: 'global' as const, key: 'status', value: 'off' },
  { scope: 'global' as const, key: 'window-size', value: 'latest' },
];

async function makeSession(name: string): Promise<void> {
  await tmux.createSession({ name, cols: 80, rows: 24, cwd: os.tmpdir(), command: 'sleep 120', serverOptions, hooks: [] });
}

// Polls until `check` passes; on timeout the error carries the last value seen, so a failure says what tmux reported.
async function eventually<T>(read: () => Promise<T>, check: (value: T) => boolean, timeoutMs = 10_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await read();
    if (check(last)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`condition not reached in time; last value: ${JSON.stringify(last)}`);
}

// The attached clients of a session: an array when tmux answered, null when it did not (so an error is never "empty").
async function clientsOf(name: string): Promise<string[] | null> {
  const r: TmuxResult = await tmux.run(['list-clients', '-t', `=${name}`, '-F', '#{client_name}']);
  if (r.code !== 0) return null;
  return r.stdout.split('\n').filter((l) => l !== '');
}

// The PTY environment: the test runs under tmux, so TMUX and TMUX_PANE would make attach-session refuse.
function ptyEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'TMUX' && key !== 'TMUX_PANE') env[key] = value;
  }
  return env;
}

const attachTarget = (name: string) => ({ file: 'tmux', args: ['-L', socket, '-u', 'attach-session', '-t', `=${name}`] });

// Records every PTY the manager spawns and whether it has exited.
function trackedManager() {
  const exited: boolean[] = [];
  const manager = new AttachManager({
    spawn: (file, args, options) => {
      const child = pty.spawn(file, [...args], { ...options, env: { ...options.env, ...ptyEnv() } });
      const index = exited.push(false) - 1;
      child.onExit(() => {
        exited[index] = true;
      });
      return child;
    },
    env: ptyEnv,
    cwd: () => os.tmpdir(),
    emit: () => undefined,
  });
  return { manager, exited };
}

afterAll(async () => {
  await tmux.run(['kill-server']);
});

describe('open view on real tmux', () => {
  it('after attach the tmux window is the viewport size (no row taken by a status line)', async () => {
    await makeSession('seh-real-size');
    const { manager, exited } = trackedManager();
    try {
      manager.open('size', attachTarget('seh-real-size'), 100, 30);
      await eventually(
        () => tmux.exec(['display', '-p', '-t', '=seh-real-size:', '#{window_width}x#{window_height}']).then((s) => s.trim()),
        (size) => size === '100x30',
      );
    } finally {
      manager.close();
      await eventually(
        () => Promise.resolve(exited.every(Boolean)),
        (done) => done,
      );
    }
  }, 20_000);

  it('opening another session detaches the previous one; close detaches and the session keeps running', async () => {
    await makeSession('seh-real-a');
    await makeSession('seh-real-b');
    const { manager } = trackedManager();
    try {
      manager.open('a', attachTarget('seh-real-a'), 80, 24);
      await eventually(() => clientsOf('seh-real-a'), (c) => c !== null && c.length === 1);

      manager.open('b', attachTarget('seh-real-b'), 80, 24);
      await eventually(() => clientsOf('seh-real-b'), (c) => c !== null && c.length === 1);
      await eventually(() => clientsOf('seh-real-a'), (c) => c !== null && c.length === 0);
    } finally {
      manager.close();
    }
    await eventually(() => clientsOf('seh-real-b'), (c) => c !== null && c.length === 0);
    const alive = await tmux.run(['has-session', '-t', '=seh-real-b']);
    expect(alive.code).toBe(0);
  }, 30_000);
});
