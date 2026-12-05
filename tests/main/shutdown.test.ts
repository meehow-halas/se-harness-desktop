import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Shutdown } from '../../src/main/lifecycle/shutdown';
import { StatusRouter } from '../../src/main/status/router';
import { startStatusServer, stopStatusServer } from '../../src/main/status/server';

describe('app shutdown', () => {
  it('runs the steps last-added first, once, and keeps going after a failing one', () => {
    const order: string[] = [];
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const shutdown = new Shutdown();
    shutdown.add(() => order.push('database'));
    shutdown.add(() => {
      throw new Error('boom');
    });
    shutdown.add(() => order.push('timer'));
    shutdown.run();
    shutdown.run();
    expect(order).toEqual(['timer', 'database']);
    warn.mockRestore();
  });

  it('a hook line sent on an open connection after the stop never reaches the router', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-stop-'));
    const socketPath = path.join(root, 'run', 'status.sock');
    const router = new StatusRouter();
    const handle = vi.spyOn(router, 'handle');
    const server = await startStatusServer(router, socketPath);
    const client = net.createConnection(socketPath);
    client.on('error', () => undefined);
    await new Promise<void>((r) => client.once('connect', () => r()));
    // Let the server accept the connection before it is stopped.
    await new Promise((r) => setTimeout(r, 50));
    const closed = new Promise<void>((r) => client.once('close', () => r()));
    stopStatusServer(server);
    client.write('{"late":true}\n');
    await closed;
    expect(handle).not.toHaveBeenCalled();
    fs.rmSync(root, { recursive: true, force: true });
  });
});
