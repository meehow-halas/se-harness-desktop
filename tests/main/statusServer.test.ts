import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MAX_MESSAGE_BYTES, StatusRouter } from '../../src/main/status/router';
import { LineFramer, startStatusServer } from '../../src/main/status/server';

// Real unix sockets in a throwaway directory. The client is a plain net socket: one line in, one line out.
const tmpRoots: string[] = [];
const servers: net.Server[] = [];

afterEach(async () => {
  for (const server of servers.splice(0)) await new Promise<void>((r) => server.close(() => r()));
  for (const root of tmpRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function tempSocket(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-status-'));
  tmpRoots.push(root);
  return path.join(root, 'run', 'status.sock');
}

async function start(router: StatusRouter, socketPath: string): Promise<void> {
  servers.push(await startStatusServer(router, socketPath));
}

// Polls until the predicate holds, for a few seconds.
async function eventually(check: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 50));
  if (!check()) throw new Error('condition not reached');
}

// Sends the bytes, half-closes, and resolves with the one line the server wrote back.
function send(socketPath: string, bytes: string | Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const client = net.createConnection(socketPath);
    let reply = '';
    client.on('data', (d) => (reply += d.toString('utf8')));
    client.on('error', reject);
    client.on('close', () => resolve(reply.trim()));
    client.end(bytes);
  });
}

describe('status server on a unix socket (008)', () => {
  it('creates the socket directory with mode 0700 and the socket owner-only', async () => {
    const socketPath = tempSocket();
    await start(new StatusRouter(), socketPath);
    expect(fs.statSync(path.dirname(socketPath)).mode & 0o777).toBe(0o700);
    expect(fs.statSync(socketPath).mode & 0o777).toBe(0o600);
  });

  it('an event with a valid token is accepted and reaches the bus', async () => {
    const socketPath = tempSocket();
    const router = new StatusRouter();
    const seen: string[] = [];
    router.subscribe('claude-code', 'Stop', (d) => seen.push(d.sessionId));
    const token = router.issueToken('session-a');
    await start(router, socketPath);
    const reply = await send(socketPath, `${JSON.stringify({ token, kind: 'event', harness: 'claude-code', event: 'Stop', payload: {} })}\n`);
    expect(JSON.parse(reply)).toEqual({ status: 200 });
    expect(seen).toEqual(['session-a']);
  });

  it('no token gets 401 over the socket', async () => {
    const socketPath = tempSocket();
    await start(new StatusRouter(), socketPath);
    const reply = await send(socketPath, '{"kind":"event","harness":"h","event":"e","payload":{}}\n');
    expect(JSON.parse(reply).status).toBe(401);
  });

  it('malformed JSON gets 400 over the socket', async () => {
    const socketPath = tempSocket();
    await start(new StatusRouter(), socketPath);
    expect(JSON.parse(await send(socketPath, '{oops\n'))).toMatchObject({ status: 400 });
  });

  it('a payload over 1 MB gets 413 over the socket', async () => {
    const socketPath = tempSocket();
    const router = new StatusRouter();
    const token = router.issueToken('s');
    await start(router, socketPath);
    const big = `${JSON.stringify({ token, kind: 'event', harness: 'h', event: 'e', payload: { pad: 'x'.repeat(MAX_MESSAGE_BYTES) } })}\n`;
    expect(JSON.parse(await send(socketPath, big)).status).toBe(413);
  });

  it('a request gets one JSON response on the same connection', async () => {
    const socketPath = tempSocket();
    const router = new StatusRouter();
    router.onRequest((req) => ({ name: req.name }));
    const token = router.issueToken('s');
    await start(router, socketPath);
    const reply = await send(socketPath, `${JSON.stringify({ token, kind: 'request', harness: 'sehd', event: 'list' })}\n`);
    expect(JSON.parse(reply)).toEqual({ status: 200, body: { name: 'list' } });
  });

  it('replaces a stale socket left by a process that died without cleaning up', async () => {
    const socketPath = tempSocket();
    fs.mkdirSync(path.dirname(socketPath), { recursive: true });
    // A child process listens and is killed with SIGKILL: no close, so the socket file stays behind.
    const child = spawn(process.execPath, ['-e', `require('net').createServer().listen(${JSON.stringify(socketPath)})`], {
      stdio: 'ignore',
    });
    await eventually(() => fs.existsSync(socketPath));
    child.kill('SIGKILL');
    await new Promise((r) => child.on('exit', r));
    expect(fs.lstatSync(socketPath).isSocket()).toBe(true);
    await start(new StatusRouter(), socketPath);
    const reply = await send(socketPath, '{}\n');
    expect(JSON.parse(reply).status).toBe(401);
  });

  it('tightens a directory that already exists with a looser mode', async () => {
    const socketPath = tempSocket();
    const dir = path.dirname(socketPath);
    fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
    fs.chmodSync(dir, 0o755);
    await start(new StatusRouter(), socketPath);
    expect(fs.statSync(dir).mode & 0o777).toBe(0o700);
  });

  it('a valid event without a trailing newline is accepted when the client closes', async () => {
    const socketPath = tempSocket();
    const router = new StatusRouter();
    const token = router.issueToken('s');
    await start(router, socketPath);
    const reply = await send(socketPath, JSON.stringify({ token, kind: 'event', harness: 'h', event: 'e', payload: {} }));
    expect(JSON.parse(reply)).toEqual({ status: 200 });
  });

  it('more than 1 MB with no newline gets 413 while the client is still connected', async () => {
    const socketPath = tempSocket();
    const router = new StatusRouter();
    await start(router, socketPath);
    const client = net.createConnection(socketPath);
    const reply = new Promise<string>((resolve) => {
      let got = '';
      client.on('data', (d) => (got += d.toString('utf8')));
      client.on('close', () => resolve(got.trim()));
      client.on('error', () => resolve(got.trim()));
    });
    // Keep writing without a newline; the server must answer and stop reading, not wait for the client to finish.
    const chunk = 'x'.repeat(64 * 1024);
    for (let i = 0; i < 20; i++) {
      if (client.destroyed || !client.writable) break;
      client.write(chunk);
      await new Promise((r) => setTimeout(r, 2));
    }
    const body = await reply;
    client.destroy();
    expect(JSON.parse(body).status).toBe(413);
  });

  it('refuses to remove a regular file at the socket path', async () => {
    const socketPath = tempSocket();
    fs.mkdirSync(path.dirname(socketPath), { recursive: true });
    fs.writeFileSync(socketPath, 'not a socket');
    await expect(start(new StatusRouter(), socketPath)).rejects.toThrow(/not a socket/);
    expect(fs.readFileSync(socketPath, 'utf8')).toBe('not a socket');
  });
});

describe('line framer: bounded buffering (008)', () => {
  it('after an overflow it keeps no bytes, however much more the client writes', () => {
    const framer = new LineFramer();
    const chunk = Buffer.alloc(64 * 1024, 0x78);
    let result = null;
    for (let i = 0; i < 40 && result === null; i++) result = framer.push(chunk);
    expect(result).toEqual({ kind: 'too-large' });
    expect(framer.bufferedBytes).toBe(0);
    for (let i = 0; i < 100; i++) expect(framer.push(chunk)).toBeNull();
    expect(framer.bufferedBytes).toBe(0);
  });

  it('keeps bytes while waiting for a newline, up to the limit', () => {
    const framer = new LineFramer();
    expect(framer.push(Buffer.from('{"a":'))).toBeNull();
    expect(framer.bufferedBytes).toBe(5);
    expect(framer.push(Buffer.from('1}\nrest'))).toEqual({ kind: 'line', line: '{"a":1}' });
    expect(framer.bufferedBytes).toBe(0);
  });

  it('a line with its newline inside the first chunk is returned at once and later input is ignored', () => {
    const framer = new LineFramer();
    expect(framer.push(Buffer.from('one\ntwo\n'))).toEqual({ kind: 'line', line: 'one' });
    expect(framer.push(Buffer.from('more'))).toBeNull();
    expect(framer.bufferedBytes).toBe(0);
  });

  it('drain returns the bytes of a connection that ended without a newline, once', () => {
    const framer = new LineFramer();
    framer.push(Buffer.from('{"token":"t"}'));
    expect(framer.drain()).toBe('{"token":"t"}');
    expect(framer.drain()).toBe('');
  });

  // 016: a request whose handler is still pending when the client half-closes is answered once, with its own reply.
  it('a pending request answers once with the handler result after the client half-closes', async () => {
    const socketPath = tempSocket();
    const router = new StatusRouter();
    const token = router.issueToken('session-a');
    router.onRequest(async (request) => {
      await new Promise((r) => setTimeout(r, 150));
      return { echoed: request.name };
    });
    await start(router, socketPath);
    const line = JSON.stringify({ token, kind: 'request', event: 'session.start', payload: { prompt: 'x' } });
    const reply = JSON.parse(await send(socketPath, `${line}\n`)) as { status: number; body?: unknown };
    expect(reply).toEqual({ status: 200, body: { echoed: 'session.start' } });
  });
});
