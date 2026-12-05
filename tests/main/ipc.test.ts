import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { KeyValueStore } from '../../src/main/db/keyValueStore';
import { runMigrations } from '../../src/main/db/migrate';
import { registerIpc, type IpcHandleTarget } from '../../src/main/ipc';
import { IPC } from '../../src/shared/api';

type Handler = (event: unknown, ...args: unknown[]) => unknown;

let dir: string;
let db: Db;
let handlers: Map<string, Handler>;

function invoke(channel: string, ...args: unknown[]): unknown {
  const h = handlers.get(channel);
  if (!h) throw new Error(`no handler for ${channel}`);
  return h({}, ...args);
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-ipc-'));
  db = openDatabase(path.join(dir, 'seh.db'));
  runMigrations(db);
  handlers = new Map();
  const target: IpcHandleTarget = {
    handle: (channel, listener) => handlers.set(channel, listener),
  };
  registerIpc(target, {
    uiState: new KeyValueStore(db, 'ui_state'),
    settings: new KeyValueStore(db, 'settings'),
  });
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('registerIpc', () => {
  it('ping round trip returns the main-process reply', () => {
    expect(invoke(IPC.ping)).toBe('pong');
  });

  it('ui_state set then get returns the value; an unknown key returns the given fallback', () => {
    invoke(IPC.uiStateSet, 'panel.width', 280);
    expect(invoke(IPC.uiStateGet, 'panel.width')).toBe(280);
    expect(invoke(IPC.uiStateGet, 'panel.missing')).toBeUndefined();
    expect(invoke(IPC.uiStateGet, 'panel.missing', 'default')).toBe('default');
  });

  it('settings set then get returns the value; an unknown key returns the owner default', () => {
    invoke(IPC.settingsSet, 'max.child.sessions', 3);
    expect(invoke(IPC.settingsGet, 'max.child.sessions', 5)).toBe(3);
    expect(invoke(IPC.settingsGet, 'screen.reader', false)).toBe(false);
  });

  it('rejects an invalid key coming from the renderer', () => {
    expect(() => invoke(IPC.settingsSet, 42, 'v')).toThrow(/Invalid key/);
    expect(() => invoke(IPC.uiStateGet, '')).toThrow(/Invalid key/);
  });
});
