import { execFile } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { sehdBinDir } from '../../src/main/status/paths';
import { StatusRouter, type RequestDelivery } from '../../src/main/status/router';

import { startStatusServer } from '../../src/main/status/server';

// What the app answers: a body (200), or a refusal (the handler throws, which the router answers as 500).
type Outcome = { body: unknown } | { error: string };

// The real `sehd` script as a child process, against the real status socket (016). The router's request handler
// records what the app would receive and answers with a reply chosen per test. Only the app side is stubbed.
const SEHD = path.join(__dirname, '../../resources/bin/sehd');
const roots: string[] = [];
const closers: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const close of closers.splice(0)) await close();
  for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function run(args: string[], env: Record<string, string>): Promise<RunResult> {
  return new Promise((resolve) => {
    execFile('bash', [SEHD, ...args], { env: { PATH: process.env.PATH ?? '', ...env }, timeout: 10_000 }, (err, stdout, stderr) => {
      const code = err === null ? 0 : typeof err.code === 'number' ? err.code : 1;
      resolve({ code, stdout, stderr });
    });
  });
}

interface Harness {
  env: Record<string, string>;
  received: RequestDelivery[];
  reply(next: Outcome): void;
}

// A status router with one session's token, behind a real socket server. Requests get whatever `reply` was set to.
async function harness(sessionId: string): Promise<Harness> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-sehd-'));
  roots.push(root);
  const socketPath = path.join(root, 's.sock');
  const router = new StatusRouter({ log: () => undefined });
  const token = router.issueToken(sessionId);
  const received: RequestDelivery[] = [];
  let next: Outcome = { body: [] };
  router.onRequest((request) => {
    received.push(request);
    if ('error' in next) throw new Error(next.error);
    return next.body;
  });
  const server = await startStatusServer(router, socketPath);
  closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return {
    env: { SEHD_TOKEN: token, SEHD_SOCKET: socketPath },
    received,
    reply: (r) => {
      next = r;
    },
  };
}

describe('sehd session start (016)', () => {
  it('sends the prompt, name, harness and model as the payload, with the caller taken from the token', async () => {
    const h = await harness('caller-one');
    const prompt = 'say "hi"\\then\nnext\tline \u0001 done';
    const result = await run(['session', 'start', '--prompt', prompt, '--name', 'child "a"', '--harness', 'claude-code', '--model', 'opus-x'], h.env);
    expect(result.code).toBe(0);
    expect(h.received).toEqual([
      {
        sessionId: 'caller-one',
        name: 'session.start',
        payload: { prompt, name: 'child "a"', harness: 'claude-code', model: 'opus-x' },
      },
    ]);
  });

  it('omits the optional fields that were not given', async () => {
    const h = await harness('caller-two');
    const result = await run(['session', 'start', '--prompt', 'only this'], h.env);
    expect(result.code).toBe(0);
    expect(h.received[0]?.payload).toEqual({ prompt: 'only this' });
  });

  it('prints the reply body as JSON', async () => {
    const h = await harness('caller-three');
    h.reply({ body: { id: 'child-9', name: 'Fixer 2' } });
    const result = await run(['session', 'start', '--prompt', 'x'], h.env);
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ id: 'child-9', name: 'Fixer 2' });
  });

  it('exits 1 and prints the refusal reason on stderr', async () => {
    const h = await harness('caller-four');
    h.reply({ error: 'this session already has 3 live child sessions (limit 3)' });
    const result = await run(['session', 'start', '--prompt', 'x'], h.env);
    expect(result.code).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('sehd: this session already has 3 live child sessions (limit 3)\n');
  });

  it('requires a prompt: exits 2 without sending anything', async () => {
    const h = await harness('caller-five');
    const result = await run(['session', 'start', '--name', 'no prompt'], h.env);
    expect(result.code).toBe(2);
    expect(h.received).toEqual([]);
  });
});

describe('sehd session list, get and wait (016)', () => {
  it('list sends session.list and prints the body', async () => {
    const h = await harness('caller-six');
    h.reply({ body: [{ id: 'a', status: 'idle' }] });
    const result = await run(['session', 'list'], h.env);
    expect(h.received.map((r) => r.name)).toEqual(['session.list']);
    expect(JSON.parse(result.stdout)).toEqual([{ id: 'a', status: 'idle' }]);
  });

  it('get sends the id it was given', async () => {
    const h = await harness('caller-seven');
    h.reply({ body: { id: 'child-x', last_reply: null } });
    const result = await run(['session', 'get', 'child-x'], h.env);
    expect(h.received[0]).toMatchObject({ name: 'session.get', payload: { id: 'child-x' } });
    expect(JSON.parse(result.stdout)).toEqual({ id: 'child-x', last_reply: null });
  });

  it('wait without a timeout sends an empty payload', async () => {
    const h = await harness('caller-eight');
    const result = await run(['session', 'wait'], h.env);
    expect(result.code).toBe(0);
    expect(h.received[0]).toMatchObject({ name: 'session.wait', payload: {} });
  });

  it('wait sends the whole-second timeout as a number', async () => {
    const h = await harness('caller-nine');
    const result = await run(['session', 'wait', '--timeout', '90'], h.env);
    expect(result.code).toBe(0);
    expect(h.received[0]).toMatchObject({ name: 'session.wait', payload: { timeout: 90 } });
  });

  it('wait reads a leading-zero timeout as base 10', async () => {
    const h = await harness('caller-timeout-zero');
    const result = await run(['session', 'wait', '--timeout', '007'], h.env);
    expect(result.code).toBe(0);
    expect(h.received[0]).toMatchObject({ name: 'session.wait', payload: { timeout: 7 } });
  });

  it('wait refuses a timeout too long for the arithmetic, before sending', async () => {
    const h = await harness('caller-timeout-huge');
    const result = await run(['session', 'wait', '--timeout', '99999999999999999999'], h.env);
    expect(result.code).toBe(2);
    expect(h.received).toEqual([]);
  });

  it('wait refuses a timeout that is not whole seconds, before sending', async () => {
    const h = await harness('caller-ten');
    const result = await run(['session', 'wait', '--timeout', '1.5'], h.env);
    expect(result.code).toBe(2);
    expect(h.received).toEqual([]);
  });

  it('get without an id is a usage error', async () => {
    const h = await harness('caller-eleven');
    const result = await run(['session', 'get'], h.env);
    expect(result.code).toBe(2);
    expect(h.received).toEqual([]);
  });
});

describe('sehd refusals and replies (016)', () => {
  it('shows the refusal text with its quotes and backslashes unescaped', async () => {
    const h = await harness('caller-quotes');
    h.reply({ error: 'name "a\\b" is taken' });
    const result = await run(['session', 'get', 'x'], h.env);
    expect(result.code).toBe(1);
    expect(result.stderr).toBe('sehd: name "a\\b" is taken\n');
  });

  it('exits 3 when the token is no longer known (the session ended)', async () => {
    const h = await harness('caller-known');
    const result = await run(['session', 'list'], { SEHD_TOKEN: 'b'.repeat(64), SEHD_SOCKET: h.env.SEHD_SOCKET ?? '' });
    expect(result.code).toBe(3);
    expect(h.received).toEqual([]);
  });

  it('exits 3 when the app closes the connection without a reply', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-sehd-'));
    roots.push(root);
    const socketPath = path.join(root, 'silent.sock');
    const server = net.createServer((socket) => {
      socket.on('error', () => undefined);
      socket.destroy();
    });
    await new Promise<void>((resolve) => server.listen(socketPath, () => resolve()));
    closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
    const result = await run(['session', 'list'], { SEHD_TOKEN: 'c'.repeat(64), SEHD_SOCKET: socketPath });
    expect(result.code).toBe(3);
    expect(result.stderr).toBe('sehd: no reply from the app\n');
  });
});

describe('sehd outside a seh session', () => {
  it('exits 3 when the token is missing', async () => {
    const h = await harness('caller-twelve');
    const result = await run(['session', 'list'], { SEHD_SOCKET: h.env.SEHD_SOCKET ?? '' });
    expect(result.code).toBe(3);
    expect(h.received).toEqual([]);
  });

  it('exits 3 when the token is not 64 lowercase hex characters', async () => {
    const h = await harness('caller-thirteen');
    const result = await run(['session', 'list'], { SEHD_TOKEN: 'ABCDEF'.repeat(10) + 'abcd', SEHD_SOCKET: h.env.SEHD_SOCKET ?? '' });
    expect(result.code).toBe(3);
    expect(h.received).toEqual([]);
  });

  it('exits 3 when no app listens on the socket', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-sehd-'));
    roots.push(root);
    const result = await run(['session', 'list'], { SEHD_TOKEN: 'f'.repeat(64), SEHD_SOCKET: path.join(root, 'none.sock') });
    expect(result.code).toBe(3);
  });
});

describe('sehd location (016)', () => {
  it('a packed app finds the CLI under app.asar.unpacked, a dev run under the app path', () => {
    expect(sehdBinDir(true, '/x/app.asar', '/x/Resources')).toBe('/x/Resources/app.asar.unpacked/resources/bin');
    expect(sehdBinDir(false, '/repo', '/unused')).toBe('/repo/resources/bin');
  });
});

// Stub netcat on PATH: records its own name in `log` and answers the request with a 200 reply carrying `[]`.
// The PATH of these tests is only `dir` (plus bash and tr, which sehd needs), so no system netcat can be picked up.
function stubNetcat(dir: string, name: string, log: string): void {
  fs.mkdirSync(dir, { recursive: true });
  const body = `#!/bin/sh\necho ${name} >> '${log}'\n/bin/cat >/dev/null\nprintf '%s' '{"status":200,"body":[]}'\n`;
  fs.writeFileSync(path.join(dir, name), body, { mode: 0o755 });
  for (const tool of ['bash', 'tr']) {
    const link = path.join(dir, tool);
    if (!fs.existsSync(link)) fs.symlinkSync(`/${tool === 'bash' ? 'bin' : 'usr/bin'}/${tool}`, link);
  }
}

describe('sehd socket client choice (nc.openbsd first, then nc, 016)', () => {
  const TOKEN = 'c'.repeat(64);

  it('sends the request through nc.openbsd when it is on PATH, even with another nc', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-sehd-nc-'));
    roots.push(root);
    const bin = path.join(root, 'bin');
    const log = path.join(root, 'calls.log');
    stubNetcat(bin, 'nc.openbsd', log);
    stubNetcat(bin, 'nc', log);
    const result = await run(['session', 'list'], { PATH: bin, SEHD_TOKEN: TOKEN, SEHD_SOCKET: path.join(root, 's.sock') });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('[]\n');
    expect(fs.readFileSync(log, 'utf8')).toBe('nc.openbsd\n');
  });

  it('sends the request through nc when nc.openbsd is not on PATH', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-sehd-nc-'));
    roots.push(root);
    const bin = path.join(root, 'bin');
    const log = path.join(root, 'calls.log');
    stubNetcat(bin, 'nc', log);
    const result = await run(['session', 'list'], { PATH: bin, SEHD_TOKEN: TOKEN, SEHD_SOCKET: path.join(root, 's.sock') });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('[]\n');
    expect(fs.readFileSync(log, 'utf8')).toBe('nc\n');
  });

  it('with neither on PATH, exits 3 with "nc is not installed"', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-sehd-nc-'));
    roots.push(root);
    const bin = path.join(root, 'bin');
    fs.mkdirSync(bin, { recursive: true });
    fs.symlinkSync('/bin/bash', path.join(bin, 'bash'));
    fs.symlinkSync('/usr/bin/tr', path.join(bin, 'tr'));
    const result = await run(['session', 'list'], { PATH: bin, SEHD_TOKEN: TOKEN, SEHD_SOCKET: path.join(root, 's.sock') });
    expect(result.code).toBe(3);
    expect(result.stderr).toBe('sehd: nc is not installed\n');
  });
});
