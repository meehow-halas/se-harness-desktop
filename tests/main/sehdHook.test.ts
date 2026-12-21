import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { StatusRouter, type EventDelivery } from '../../src/main/status/router';
import { startStatusServer } from '../../src/main/status/server';

// The real helper script run as a child process, against a real socket server or a recording socket. The test sets
// the environment and stdin; the helper decides what to send (008: SEHD_TOKEN and SEHD_SOCKET come from the env).
const HELPER = path.join(__dirname, '../../resources/status/sehd-hook');
const TOKEN = 'a'.repeat(64);
const roots: string[] = [];
const closers: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const close of closers.splice(0)) await close();
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function tempDir(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-hook-'));
  roots.push(root);
  return root;
}

// A real status server on a socket in a short temp path (macOS limits socket paths to about 104 bytes).
async function statusServer(router: StatusRouter): Promise<string> {
  const socketPath = path.join(tempDir(), 's.sock');
  const server = await startStatusServer(router, socketPath);
  closers.push(() => new Promise<void>((r) => server.close(() => r())));
  return socketPath;
}

// A socket that records each connection and sends nothing back. Used to prove the helper sent nothing.
async function recordingSocket(): Promise<{ socketPath: string; connections: () => number }> {
  const socketPath = path.join(tempDir(), 'r.sock');
  let count = 0;
  const server = net.createServer((socket) => {
    count += 1;
    socket.on('error', () => undefined);
    socket.end('{}\n');
  });
  await new Promise<void>((r) => server.listen(socketPath, () => r()));
  closers.push(() => new Promise<void>((r) => server.close(() => r())));
  return { socketPath, connections: () => count };
}

function env(extra: Record<string, string>): NodeJS.ProcessEnv {
  return { PATH: process.env.PATH ?? '/usr/bin:/bin', ...extra };
}

// Runs the helper; stdin is ended with `stdin` unless `holdOpen` is set (then it stays open until the helper exits).
function runHelper(
  args: string[],
  stdin: string,
  extraEnv: Record<string, string>,
  holdOpen = false,
): Promise<{ code: number; stdout: string; ms: number }> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(HELPER, args, { env: env(extraEnv), stdio: ['pipe', 'pipe', 'ignore'] });
    let stdout = '';
    child.stdout.on('data', (d: Buffer) => (stdout += d.toString('utf8')));
    child.on('error', reject);
    // The helper may exit without reading stdin (bad token); on Linux the write can then fail with EPIPE.
    child.stdin.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EPIPE') reject(error);
    });
    child.on('close', (code) => resolve({ code: code ?? -1, stdout, ms: Date.now() - started }));
    if (!holdOpen) child.stdin.end(stdin);
    else child.stdin.write(stdin);
  });
}

describe('sehd-hook helper (008)', () => {
  it('is an executable file that starts with the bash shebang', () => {
    expect(() => fs.accessSync(HELPER, fs.constants.X_OK)).not.toThrow();
    expect(fs.readFileSync(HELPER, 'utf8').split('\n')[0]).toBe('#!/bin/bash');
  });

  it('sends the stdin JSON with the session token, and prints {}', async () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('claude-code', 'Stop', (d) => seen.push(d));
    const token = router.issueToken('session-a');
    const socketPath = await statusServer(router);
    const result = await runHelper(['claude-code', 'Stop'], '{"session_id":"abc","stop_hook_active":false}', {
      SEHD_TOKEN: token,
      SEHD_SOCKET: socketPath,
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('{}');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ sessionId: 'session-a', harness: 'claude-code', event: 'Stop' });
    expect(seen[0].payload).toEqual({ session_id: 'abc', stop_hook_active: false });
  });

  it('a payload with quotes, backslashes and nested objects arrives unchanged', async () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    const token = router.issueToken('s');
    const socketPath = await statusServer(router);
    const payload = { text: 'say "hi" \\ done', nested: { list: [1, { deep: 'x\ny' }] } };
    await runHelper(['h', 'e'], JSON.stringify(payload), { SEHD_TOKEN: token, SEHD_SOCKET: socketPath });
    expect(seen).toHaveLength(1);
    expect(seen[0].payload).toEqual(payload);
  });

  it('empty stdin is sent as an empty object payload', async () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    const token = router.issueToken('s');
    const socketPath = await statusServer(router);
    const result = await runHelper(['h', 'e'], '', { SEHD_TOKEN: token, SEHD_SOCKET: socketPath });
    expect(result.code).toBe(0);
    expect(seen).toHaveLength(1);
    expect(seen[0].payload).toEqual({});
  });

  it('stdin that is not a JSON object is sent as an empty object payload, and the envelope stays valid', async () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    const token = router.issueToken('s');
    const socketPath = await statusServer(router);
    await runHelper(['h', 'e'], 'not json at all', { SEHD_TOKEN: token, SEHD_SOCKET: socketPath });
    expect(seen).toHaveLength(1);
    expect(seen[0].payload).toEqual({});
  });

  it('a payload that tries to add a token key to the envelope delivers nothing to the other session', async () => {
    const router = new StatusRouter();
    const victimSeen: EventDelivery[] = [];
    const senderSeen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => (d.sessionId === 'session-b' ? victimSeen : senderSeen).push(d));
    const sender = router.issueToken('session-a');
    const victim = router.issueToken('session-b');
    const socketPath = await statusServer(router);
    const attack = `{"a":1},"token":"${victim}","x":{}`;
    const result = await runHelper(['h', 'e'], attack, { SEHD_TOKEN: sender, SEHD_SOCKET: socketPath });
    expect(result.stdout).toBe('{}');
    expect(victimSeen).toHaveLength(0);
    expect(senderSeen.every((d) => d.sessionId === 'session-a')).toBe(true);
  });

  it('a token key inside a valid payload is data for the sender only', async () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    const sender = router.issueToken('session-a');
    const victim = router.issueToken('session-b');
    const socketPath = await statusServer(router);
    await runHelper(['h', 'e'], `{"token":"${victim}"}`, { SEHD_TOKEN: sender, SEHD_SOCKET: socketPath });
    expect(seen).toHaveLength(1);
    expect(seen[0].sessionId).toBe('session-a');
    expect(seen[0].payload).toEqual({ token: victim });
  });

  it('control characters written as JSON escapes in the payload arrive unchanged', async () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    const token = router.issueToken('s');
    const socketPath = await statusServer(router);
    // Valid JSON on stdin: the characters are written as escapes (a backslash and u0001 in the text).
    const stdin = '{"c":"\\u0001a\\u0008b\\u000cc\\u001fd\\u0007e\\\\n"}';
    await runHelper(['h', 'e'], stdin, { SEHD_TOKEN: token, SEHD_SOCKET: socketPath });
    expect(seen).toHaveLength(1);
    expect(seen[0].payload).toEqual({ c: '\u0001a\u0008b\u000cc\u001fd\u0007e\\n' });
  });

  it('raw control bytes on stdin are not valid JSON, so the event is refused and nothing is delivered', async () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    const token = router.issueToken('s');
    const socketPath = await statusServer(router);
    const result = await runHelper(['h', 'e'], '{"c":"\u0001a"}', { SEHD_TOKEN: token, SEHD_SOCKET: socketPath });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('{}');
    expect(seen).toHaveLength(0);
  });

  it('a trailing newline after the JSON object does not drop the payload', async () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    const token = router.issueToken('s');
    const socketPath = await statusServer(router);
    await runHelper(['h', 'e'], '{"a":1}\n', { SEHD_TOKEN: token, SEHD_SOCKET: socketPath });
    expect(seen).toHaveLength(1);
    expect(seen[0].payload).toEqual({ a: 1 });
  });

  it('stdin that is never closed: the helper exits 0 with {} within about two seconds', async () => {
    const socketPath = await statusServer(new StatusRouter());
    const result = await runHelper(['claude-code', 'Stop'], '{"partial":', { SEHD_TOKEN: TOKEN, SEHD_SOCKET: socketPath }, true);
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('{}');
    expect(result.ms).toBeLessThan(2500);
  });

  it('with no app running it exits 0 within a second and prints {}', async () => {
    const result = await runHelper(['claude-code', 'Stop'], '{}', {
      SEHD_TOKEN: TOKEN,
      SEHD_SOCKET: path.join(tempDir(), 'missing.sock'),
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('{}');
    expect(result.ms).toBeLessThan(1000);
  });

  it('with no session environment it sends nothing and prints {}', async () => {
    const recorder = await recordingSocket();
    const result = await runHelper(['claude-code', 'Stop'], '{}', { SEHD_SOCKET: recorder.socketPath });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('{}');
    expect(recorder.connections()).toBe(0);
  });

  it('a token that is not 64 lowercase hex characters is not sent', async () => {
    const recorder = await recordingSocket();
    for (const token of ['', 'short', 'A'.repeat(64), `${'a'.repeat(63)}"`, 'g'.repeat(64)]) {
      await runHelper(['h', 'e'], '{}', { SEHD_TOKEN: token, SEHD_SOCKET: recorder.socketPath });
    }
    expect(recorder.connections()).toBe(0);
  });

  it('a harness name with characters outside the allowed set is not sent', async () => {
    const recorder = await recordingSocket();
    const result = await runHelper(['claude-code"x', 'Stop'], '{}', { SEHD_TOKEN: TOKEN, SEHD_SOCKET: recorder.socketPath });
    expect(result.stdout).toBe('{}');
    expect(recorder.connections()).toBe(0);
  });

  it('an event name with characters outside the allowed set is not sent', async () => {
    const recorder = await recordingSocket();
    const result = await runHelper(['claude-code', 'Stop"x'], '{}', { SEHD_TOKEN: TOKEN, SEHD_SOCKET: recorder.socketPath });
    expect(result.stdout).toBe('{}');
    expect(recorder.connections()).toBe(0);
  });

  it('a wrong token is refused by the server and the helper still exits 0 with {}', async () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    router.issueToken('session-a');
    const socketPath = await statusServer(router);
    const result = await runHelper(['h', 'e'], '{}', { SEHD_TOKEN: 'b'.repeat(64), SEHD_SOCKET: socketPath });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('{}');
    expect(seen).toHaveLength(0);
  });
});

// Stub netcat binaries on PATH: each one records its own name in `log` and reads its stdin to the end.
// PATH is only this directory, so no system netcat (nc.openbsd on Debian/Ubuntu, nc on macOS) can be picked up.
function stubNetcats(dir: string, names: string[], log: string): void {
  fs.mkdirSync(dir, { recursive: true });
  for (const name of names) {
    fs.writeFileSync(path.join(dir, name), `#!/bin/sh\necho ${name} >> '${log}'\n/bin/cat >/dev/null\n`, { mode: 0o755 });
  }
}

describe('sehd-hook socket client choice (nc.openbsd first, then nc)', () => {
  it('sends through nc.openbsd when nc.openbsd and another nc are both on PATH', async () => {
    const dir = tempDir();
    const log = path.join(dir, 'calls.log');
    const bin = path.join(dir, 'bin');
    stubNetcats(bin, ['nc.openbsd', 'nc'], log);
    const result = await runHelper(['claude-code', 'Stop'], '{"a":1}', {
      PATH: bin,
      SEHD_TOKEN: TOKEN,
      SEHD_SOCKET: path.join(dir, 's.sock'),
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('{}');
    expect(fs.readFileSync(log, 'utf8')).toBe('nc.openbsd\n');
  });

  it('sends through nc when nc.openbsd is not on PATH', async () => {
    const dir = tempDir();
    const log = path.join(dir, 'calls.log');
    const bin = path.join(dir, 'bin');
    stubNetcats(bin, ['nc'], log);
    const result = await runHelper(['claude-code', 'Stop'], '{"a":1}', {
      PATH: bin,
      SEHD_TOKEN: TOKEN,
      SEHD_SOCKET: path.join(dir, 's.sock'),
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('{}');
    expect(fs.readFileSync(log, 'utf8')).toBe('nc\n');
  });

  it('with neither on PATH, prints {} and exits 0 without calling any socket client', async () => {
    const dir = tempDir();
    const log = path.join(dir, 'calls.log');
    const bin = path.join(dir, 'bin');
    fs.mkdirSync(bin, { recursive: true });
    fs.symlinkSync('/bin/bash', path.join(bin, 'bash'));
    const result = await runHelper(['claude-code', 'Stop'], '{"a":1}', {
      PATH: bin,
      SEHD_TOKEN: TOKEN,
      SEHD_SOCKET: path.join(dir, 's.sock'),
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('{}');
    expect(fs.existsSync(log)).toBe(false);
  });
});
