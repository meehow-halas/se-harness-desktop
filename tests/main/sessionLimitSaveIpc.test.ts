import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IPC } from '../../src/shared/api';
import { openDatabase, type Db } from '../../src/main/db/database';
import { KeyValueStore } from '../../src/main/db/keyValueStore';
import { runMigrations } from '../../src/main/db/migrate';
import { registerIpc, type IpcHandleTarget } from '../../src/main/ipc';
import { SESSION_LIMIT_GLOBAL_KEY, projectSessionLimitKey, workspaceSessionLimitKey } from '../../src/shared/sessionLimit';

// The main-process save of a session limit (045), driven through the real settings:set handler.
// The window can send anything; the main process must refuse what the rule does not allow and store nothing.

let dir: string;
let db: Db;
let settings: KeyValueStore;
let handlers: Map<string, (event: unknown, ...args: unknown[]) => unknown>;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-limit-save-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  settings = new KeyValueStore(db, 'settings');
  handlers = new Map();
  const target: IpcHandleTarget = {
    handle: (channel, listener) => {
      handlers.set(channel, listener);
    },
  };
  registerIpc(target, { uiState: new KeyValueStore(db, 'ui_state'), settings });
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function save(key: string, value: unknown): unknown {
  const handler = handlers.get(IPC.settingsSet);
  if (!handler) throw new Error('settings:set is not registered');
  return handler(null, key, value);
}

describe('main-process save of the session limit (045)', () => {
  it('refuses an out-of-range or non-integer global value and stores nothing', () => {
    for (const bad of [-1, 101, 1.5, null, '30']) {
      expect(() => save(SESSION_LIMIT_GLOBAL_KEY, bad)).toThrow(/0 to 100/);
    }
    expect(settings.get(SESSION_LIMIT_GLOBAL_KEY, 'unset')).toBe('unset');
  });

  it('stores a valid global value, including 0 (no limit)', () => {
    save(SESSION_LIMIT_GLOBAL_KEY, 12);
    expect(settings.get(SESSION_LIMIT_GLOBAL_KEY, null)).toBe(12);
    save(SESSION_LIMIT_GLOBAL_KEY, 0);
    expect(settings.get(SESSION_LIMIT_GLOBAL_KEY, null)).toBe(0);
  });

  it('refuses an invalid project or workspace override and keeps the previous value', () => {
    save(projectSessionLimitKey('p-1'), 8);
    expect(() => save(projectSessionLimitKey('p-1'), 150)).toThrow();
    expect(() => save(projectSessionLimitKey('p-1'), 2.5)).toThrow();
    expect(settings.get(projectSessionLimitKey('p-1'), null)).toBe(8);
    expect(() => save(workspaceSessionLimitKey('w-9'), -4)).toThrow();
    expect(settings.get(workspaceSessionLimitKey('w-9'), 'unset')).toBe('unset');
  });

  it('accepts null on an override key (clear = inherit) and a valid override', () => {
    save(workspaceSessionLimitKey('w-9'), 5);
    save(workspaceSessionLimitKey('w-9'), null);
    expect(settings.get(workspaceSessionLimitKey('w-9'), 'unset')).toBeNull();
    save(projectSessionLimitKey('p-1'), 0);
    expect(settings.get(projectSessionLimitKey('p-1'), null)).toBe(0);
  });

  it('leaves unrelated settings alone', () => {
    save('orchestration.maxChildren', 999);
    expect(settings.get('orchestration.maxChildren', null)).toBe(999);
  });
});
