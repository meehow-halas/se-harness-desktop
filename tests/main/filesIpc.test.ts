import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IPC, type FileEntryDto, type FilePreviewDto, type FileSearchDto } from '../../src/shared/api';
import { openDatabase, type Db } from '../../src/main/db/database';
import { KeyValueStore } from '../../src/main/db/keyValueStore';
import { runMigrations } from '../../src/main/db/migrate';
import { registerFilesIpc } from '../../src/main/files/ipc';
import { HIDDEN_PATTERNS_KEY } from '../../src/shared/filesSettings';
import type { IpcHandleTarget } from '../../src/main/ipc';

type Handler = (event: unknown, ...args: unknown[]) => unknown;

let dir: string;
let root: string;
let db: Db;
let handlers: Map<string, Handler>;

function setup(rootFor: (scope: { kind: 'session' | 'workspace' | 'project'; id: string }) => string | null) {
  const settings = new KeyValueStore(db, 'settings');
  const ipc: IpcHandleTarget = {
    handle: (channel, listener) => {
      handlers.set(channel, listener);
    },
  };
  registerFilesIpc(ipc, { rootFor, settings });
  return settings;
}

function list(scope: unknown, relPath: unknown): Promise<FileEntryDto[]> {
  const handler = handlers.get(IPC.filesList);
  if (!handler) throw new Error('files:list is not registered');
  return Promise.resolve().then(() => handler(undefined, scope, relPath) as FileEntryDto[]);
}

function preview(scope: unknown, relPath: unknown): Promise<FilePreviewDto> {
  const handler = handlers.get(IPC.filesReadPreview);
  if (!handler) throw new Error('files:readPreview is not registered');
  return Promise.resolve().then(() => handler(undefined, scope, relPath) as FilePreviewDto);
}

const PROJECT = { kind: 'project', id: 'p1' } as const;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-files-ipc-'));
  root = path.join(dir, 'project');
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.mkdirSync(path.join(root, '.git'));
  fs.writeFileSync(path.join(root, 'README.md'), '');
  db = openDatabase(path.join(dir, 'seh.db'));
  runMigrations(db);
  handlers = new Map();
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('files:list IPC', () => {
  it('lists the scope root with the default hidden list (.git not shown)', async () => {
    setup(() => root);
    const entries = await list({ kind: 'project', id: 'p1' }, '');
    expect(entries).toEqual([
      expect.objectContaining({ name: 'src', path: 'src', kind: 'directory' }),
      expect.objectContaining({ name: 'README.md', path: 'README.md', kind: 'file' }),
    ]);
  });

  it('applies the stored hidden list: removing .git shows it, adding a pattern hides matches', async () => {
    const settings = setup(() => root);
    settings.set(HIDDEN_PATTERNS_KEY, ['src']);
    const entries = await list({ kind: 'project', id: 'p1' }, '');
    expect(entries.map((e) => e.name)).toEqual(['.git', 'README.md']);
  });

  it('asks the scope rule for the root of the scope that was passed', async () => {
    const asked: string[] = [];
    setup((scope) => {
      asked.push(`${scope.kind}:${scope.id}`);
      return root;
    });
    await list({ kind: 'session', id: 's9' }, 'src');
    expect(asked).toEqual(['session:s9']);
  });

  it('refuses a scope without a directory', async () => {
    setup(() => null);
    await expect(list({ kind: 'workspace', id: 'w1' }, '')).rejects.toThrow('This scope has no directory');
  });

  it('refuses an unknown scope kind, a missing id and a non-string path', async () => {
    setup(() => root);
    await expect(list({ kind: 'file', id: 'x' }, '')).rejects.toThrow('The shell scope kind is not known');
    await expect(list({ kind: 'project', id: '' }, '')).rejects.toThrow('A shell scope id is required');
    await expect(list({ kind: 'project', id: 'p1' }, 42)).rejects.toThrow('A relative path is required');
  });

  it('refuses a path that leaves the root', async () => {
    setup(() => root);
    await expect(list({ kind: 'project', id: 'p1' }, '../')).rejects.toThrow('Path is outside the folder');
  });

  it('reports a missing root with its path', async () => {
    const gone = path.join(dir, 'gone');
    setup(() => gone);
    await expect(list({ kind: 'project', id: 'p1' }, '')).rejects.toThrow(`Folder not found: ${gone}`);
  });
});

describe('files:readPreview IPC', () => {
  it('returns the text of a plain file', async () => {
    setup(() => root);
    fs.writeFileSync(path.join(root, 'notes.txt'), 'hello\nworld\n');
    const result = await preview(PROJECT, 'notes.txt');
    expect(result).toEqual(expect.objectContaining({ kind: 'text', text: 'hello\nworld\n', size: 12 }));
  });

  it('returns a data URL with the MIME type for an image, and keeps the bytes', async () => {
    setup(() => root);
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]);
    fs.writeFileSync(path.join(root, 'logo.PNG'), bytes);
    const result = await preview(PROJECT, 'logo.PNG');
    expect(result).toEqual(expect.objectContaining({ kind: 'image', mime: 'image/png' }));
    if (result.kind !== 'image') throw new Error('expected an image');
    expect(result.dataUrl).toBe(`data:image/png;base64,${bytes.toString('base64')}`);
  });

  it('returns an SVG as an image payload, never as text', async () => {
    setup(() => root);
    fs.writeFileSync(path.join(root, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const result = await preview(PROJECT, 'icon.svg');
    expect(result).toEqual(expect.objectContaining({ kind: 'image', mime: 'image/svg+xml' }));
  });

  it('refuses a binary file with metadata only and no bytes', async () => {
    setup(() => root);
    fs.writeFileSync(path.join(root, 'data.bin'), Buffer.from([0x50, 0x4b, 0, 0x03, 0x04]));
    const result = await preview(PROJECT, 'data.bin');
    expect(result).toEqual({ kind: 'none', reason: 'binary', size: 5, mtimeMs: expect.any(Number), limit: 1024 * 1024 });
    expect(result).not.toHaveProperty('text');
  });

  it('treats a NUL byte after the first 8 KB as text, not binary', async () => {
    setup(() => root);
    const body = Buffer.alloc(9000, 0x61);
    body[8500] = 0;
    fs.writeFileSync(path.join(root, 'late-nul.txt'), body);
    const result = await preview(PROJECT, 'late-nul.txt');
    expect(result.kind).toBe('text');
  });

  it('treats bytes that are not UTF-8 as binary', async () => {
    setup(() => root);
    fs.writeFileSync(path.join(root, 'latin1.txt'), Buffer.from([0x63, 0x61, 0x66, 0xe9]));
    const result = await preview(PROJECT, 'latin1.txt');
    expect(result).toEqual(expect.objectContaining({ kind: 'none', reason: 'binary' }));
  });

  it('refuses a file over 1 MB without reading its content', async () => {
    setup(() => root);
    fs.writeFileSync(path.join(root, 'big.log'), Buffer.alloc(1024 * 1024 + 1, 0x61));
    const result = await preview(PROJECT, 'big.log');
    expect(result).toEqual({ kind: 'none', reason: 'too-large', size: 1024 * 1024 + 1, mtimeMs: expect.any(Number), limit: 1024 * 1024 });
  });

  it('accepts a file of exactly 1 MB', async () => {
    setup(() => root);
    fs.writeFileSync(path.join(root, 'edge.log'), Buffer.alloc(1024 * 1024, 0x61));
    const result = await preview(PROJECT, 'edge.log');
    expect(result.kind).toBe('text');
  });

  it('reports a missing file as an error with its path', async () => {
    setup(() => root);
    await expect(preview(PROJECT, 'gone.md')).rejects.toThrow(`File not found: ${path.join(root, 'gone.md')}`);
  });

  it('refuses a path that leaves the root', async () => {
    setup(() => root);
    await expect(preview(PROJECT, '../outside.txt')).rejects.toThrow('Path is outside the folder');
  });

  it('refuses a symbolic link that points outside the root', async () => {
    setup(() => root);
    const outside = path.join(dir, 'secret.txt');
    fs.writeFileSync(outside, 'secret');
    fs.symlinkSync(outside, path.join(root, 'link.txt'));
    await expect(preview(PROJECT, 'link.txt')).rejects.toThrow('Path is outside the folder');
  });

  it('refuses a file reached through a symbolic link directory', async () => {
    setup(() => root);
    fs.mkdirSync(path.join(dir, 'elsewhere'));
    fs.writeFileSync(path.join(dir, 'elsewhere', 'a.txt'), 'a');
    fs.symlinkSync(path.join(dir, 'elsewhere'), path.join(root, 'linkdir'));
    await expect(preview(PROJECT, 'linkdir/a.txt')).rejects.toThrow('Path is outside the folder');
  });

  it('refuses a directory as a preview target', async () => {
    setup(() => root);
    await expect(preview(PROJECT, 'src')).rejects.toThrow('File not found');
  });

  it('refuses a file hidden by the stored hidden-pattern list, and a file inside a hidden folder', async () => {
    const settings = setup(() => root);
    settings.set(HIDDEN_PATTERNS_KEY, ['secret.txt', 'vendor']);
    fs.writeFileSync(path.join(root, 'secret.txt'), 'x');
    fs.mkdirSync(path.join(root, 'vendor'));
    fs.writeFileSync(path.join(root, 'vendor', 'lib.js'), 'x');
    await expect(preview(PROJECT, 'secret.txt')).rejects.toThrow('File not found');
    await expect(preview(PROJECT, 'vendor/lib.js')).rejects.toThrow('File not found');
  });

  it('previews a git-ignored file that is still in the tree', async () => {
    setup(() => root);
    fs.writeFileSync(path.join(root, '.env.example'), 'KEY=value');
    const result = await preview(PROJECT, '.env.example');
    expect(result).toEqual(expect.objectContaining({ kind: 'text', text: 'KEY=value' }));
  });
});

describe('files:search IPC', () => {
  const search = (query: unknown): Promise<FileSearchDto> =>
    Promise.resolve().then(() => handlers.get(IPC.filesSearch)?.(undefined, PROJECT, query) as FileSearchDto);

  it('searches the scope root with the stored hidden list', async () => {
    fs.writeFileSync(path.join(root, 'src', 'readme.txt'), '');
    const settings = setup(() => root);
    expect((await search('readme')).entries.map((e) => e.path)).toEqual(['src', 'README.md', 'src/readme.txt']);
    settings.set(HIDDEN_PATTERNS_KEY, ['src']);
    expect((await search('readme')).entries.map((e) => e.path)).toEqual(['README.md']);
  });

  it('stops an older search of the same view when a newer one starts', async () => {
    setup(() => root);
    const [older, newer] = await Promise.all([search('readme'), search('src')]);
    expect(older.entries).toEqual([]);
    expect(newer.entries.map((e) => e.path)).toEqual(['src']);
  });
});
