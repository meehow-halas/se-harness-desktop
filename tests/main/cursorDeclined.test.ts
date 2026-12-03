import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { KeyValueStore } from '../../src/main/db/keyValueStore';
import { runMigrations } from '../../src/main/db/migrate';
import { cursorDeclined, DECLINED_KEY, removeDeclined } from '../../src/main/status/cursorHooksIpc';

// The declined list is written by the consent flow (010 D5); a session in a declined folder must read as declined.
let dir: string;
let db: Db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-declined-'));
  db = openDatabase(path.join(dir, 'seh.db'));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('cursorDeclined', () => {
  it('is true only for a folder on the declined list', () => {
    const settings = new KeyValueStore(db, 'settings');
    settings.set(DECLINED_KEY, ['/work/alpha']);
    expect(cursorDeclined(settings, '/work/alpha')).toBe(true);
    expect(cursorDeclined(settings, '/work/beta')).toBe(false);
    expect(cursorDeclined(settings, '/work')).toBe(false);
  });

  it('matches a trailing-slash form of the same folder', () => {
    const settings = new KeyValueStore(db, 'settings');
    settings.set(DECLINED_KEY, ['/work/gamma/']);
    expect(cursorDeclined(settings, '/work/gamma')).toBe(true);
    expect(cursorDeclined(settings, '/work/gamma/')).toBe(true);
    expect(cursorDeclined(settings, '/work/gammas')).toBe(false);
  });

  it('is false when nothing was declined', () => {
    const settings = new KeyValueStore(db, 'settings');
    expect(cursorDeclined(settings, '/work/alpha')).toBe(false);
  });

  it('removeDeclined drops only the matching folder, by resolved path (D5 Set up)', () => {
    const settings = new KeyValueStore(db, 'settings');
    settings.set(DECLINED_KEY, ['/work/delta/', '/work/epsilon']);
    removeDeclined(settings, '/work/delta');
    expect(cursorDeclined(settings, '/work/delta')).toBe(false);
    expect(cursorDeclined(settings, '/work/epsilon')).toBe(true);
    expect(settings.get(DECLINED_KEY, [])).toEqual(['/work/epsilon']);
  });
});
