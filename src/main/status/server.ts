import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { MAX_MESSAGE_BYTES, type Reply, type StatusRouter } from './router';

// A client that sends nothing for this long gets 400 and is disconnected.
export const IDLE_TIMEOUT_MS = 5_000;

// Unix socket server for the status endpoint (008). The directory is 0700, so only this user can reach the socket.
// Each connection carries one line of JSON; the reply is one line of JSON, then the connection closes.
export async function startStatusServer(router: StatusRouter, socketPath: string): Promise<net.Server> {
  const dir = path.dirname(socketPath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.chmodSync(dir, 0o700);
  removeStaleSocket(socketPath);

  const open = new Set<net.Socket>();
  // allowHalfOpen: a client may half-close after its line; the socket stays writable until the reply is sent.
  const server = net.createServer({ allowHalfOpen: true }, (socket) => {
    const framer = new LineFramer();
    open.add(socket);
    socket.on('close', () => open.delete(socket));
    let answered = false;
    const answer = (reply: Reply): void => {
      if (answered) return;
      answered = true;
      socket.setTimeout(0);
      socket.end(`${JSON.stringify(reply)}\n`);
    };
    // A request may take longer than the idle limit (016 start creates a session): the reply waits for it, not the timer.
    // One line is dispatched once: a later 'end' must not send a second (empty) line that answers first.
    let dispatched = false;
    const dispatch = (line: string): void => {
      dispatched = true;
      socket.setTimeout(0);
      const reply = router.handle(line);
      if (reply instanceof Promise) reply.then(answer, (err: unknown) => answer({ status: 500, error: String(err) }));
      else answer(reply);
    };
    socket.on('error', () => undefined);
    socket.setTimeout(IDLE_TIMEOUT_MS, () => answer({ status: 400, error: 'timed out' }));
    socket.on('data', (chunk: Buffer) => {
      if (answered || dispatched) return;
      const result = framer.push(chunk);
      if (result === null) return;
      if (result.kind === 'too-large') answer({ status: 413, error: 'payload too large' });
      else dispatch(result.line);
    });
    socket.on('end', () => {
      if (!answered && !dispatched) dispatch(framer.drain());
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(socketPath, () => {
      server.off('error', reject);
      resolve();
    });
  });
  fs.chmodSync(socketPath, 0o600);
  connections.set(server, open);
  return server;
}

const connections = new WeakMap<net.Server, Set<net.Socket>>();

// Stops listening and drops every open connection: nothing reaches the router afterwards (app quit).
export function stopStatusServer(server: net.Server): void {
  server.close();
  for (const socket of connections.get(server) ?? []) socket.destroy();
}

export type FramerResult = { kind: 'line'; line: string } | { kind: 'too-large' };

// Splits one connection's bytes into the first line. Bytes are kept only until a result: after a line or an overflow
// the framer keeps nothing, so a client that keeps writing cannot grow memory (008, C1.1).
export class LineFramer {
  private buffered: Buffer = Buffer.alloc(0);
  private finished = false;

  get bufferedBytes(): number {
    return this.buffered.length;
  }

  push(chunk: Buffer): FramerResult | null {
    if (this.finished) return null;
    this.buffered = Buffer.concat([this.buffered, chunk]);
    const newline = this.buffered.indexOf(0x0a);
    if (newline === -1 && this.buffered.length <= MAX_MESSAGE_BYTES) return null;
    if (newline === -1 || newline > MAX_MESSAGE_BYTES) return this.finish({ kind: 'too-large' });
    const line = this.buffered.subarray(0, newline).toString('utf8');
    return this.finish({ kind: 'line', line });
  }

  // The connection ended without a newline: the bytes so far are the message.
  drain(): string {
    if (this.finished) return '';
    const line = this.buffered.toString('utf8');
    this.finish(null);
    return line;
  }

  private finish<T extends FramerResult | null>(result: T): T {
    this.finished = true;
    this.buffered = Buffer.alloc(0);
    return result;
  }
}

// A socket file left by a previous run blocks listen(). Anything else at that path is not ours to remove.
function removeStaleSocket(socketPath: string): void {
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(socketPath);
  } catch {
    return;
  }
  if (!stat.isSocket()) throw new Error(`${socketPath} exists and is not a socket; remove it or choose another path`);
  fs.unlinkSync(socketPath);
}
