import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IPC, type FileEntryDto } from '../../src/shared/api';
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
