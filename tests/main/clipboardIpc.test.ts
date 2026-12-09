import { describe, expect, it } from 'vitest';
import { IPC } from '../../src/shared/api';
import { MAX_CLIPBOARD_CHARS, registerClipboardIpc, type ClipboardPort } from '../../src/main/clipboard';
import type { IpcHandleTarget } from '../../src/main/ipc';

// The port is the only stub (Electron's clipboard, whose methods return Promises). Handlers are called as Electron
// would call them.

function harness(initial: string, files: string[] = []) {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const target: IpcHandleTarget = { handle: (channel, listener) => handlers.set(channel, listener) };
  const written: string[] = [];
  const port: ClipboardPort = {
    writeText: (text) => {
      written.push(text);
      return Promise.resolve();
    },
    readText: () => Promise.resolve(initial),
    readFilePaths: () => Promise.resolve(files),
  };
  registerClipboardIpc(target, port);
  const call = (channel: string, ...args: unknown[]): Promise<unknown> => {
    const handler = handlers.get(channel);
    if (!handler) throw new Error(`no handler for ${channel}`);
    return Promise.resolve().then(() => handler({}, ...args));
  };
  return { call, written };
}

describe('clipboard IPC', () => {
  it('writes the text it was given, unchanged', async () => {
    const h = harness('');
    await h.call(IPC.clipboardWrite, 'línea 1\nlínea 2');
    expect(h.written).toEqual(['línea 1\nlínea 2']);
  });

  it('reads the clipboard text back', async () => {
    const h = harness('from the system');
    expect(await h.call(IPC.clipboardRead)).toBe('from the system');
  });

  it('returns the file paths the port reads from the clipboard', async () => {
    const h = harness('', ['/Users/me/a.txt', '/Users/me/My Folder']);
    expect(await h.call(IPC.clipboardReadFiles)).toEqual(['/Users/me/a.txt', '/Users/me/My Folder']);
  });

  it('returns an empty list when the clipboard holds no file', async () => {
    const h = harness('plain text');
    expect(await h.call(IPC.clipboardReadFiles)).toEqual([]);
  });

  it('refuses a non-string and writes nothing', async () => {
    const h = harness('');
    await expect(h.call(IPC.clipboardWrite, 42)).rejects.toThrow('must be a string');
    expect(h.written).toEqual([]);
  });

  it('refuses a copy over the limit instead of truncating it', async () => {
    const h = harness('');
    const tooLarge = 'x'.repeat(MAX_CLIPBOARD_CHARS + 1);
    await expect(h.call(IPC.clipboardWrite, tooLarge)).rejects.toThrow('too large');
    expect(h.written).toEqual([]);
    await h.call(IPC.clipboardWrite, 'x'.repeat(MAX_CLIPBOARD_CHARS));
    expect(h.written[0]).toHaveLength(MAX_CLIPBOARD_CHARS);
  });
});
