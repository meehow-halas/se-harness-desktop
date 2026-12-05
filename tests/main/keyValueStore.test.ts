import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { KeyValueStore } from '../../src/main/db/keyValueStore';
import { runMigrations } from '../../src/main/db/migrate';
import type { JsonValue } from '../../src/shared/api';

let dir: string;
let file: string;
let db: Db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-kv-'));
  file = path.join(dir, 'seh.db');
  db = openDatabase(file);
  runMigrations(db);
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('KeyValueStore', () => {
  it('returns no value for a key never written, or the fallback when given', () => {
    const ui = new KeyValueStore(db, 'ui_state');
    expect(ui.get('never.written')).toBeUndefined();
    expect(ui.get('never.written', 'owner-default')).toBe('owner-default');
  });

  it('round-trips JSON values of each shape', () => {
    const store = new KeyValueStore(db, 'ui_state');
    const samples: JsonValue[] = ['text', 0, 42.5, true, false, null, [1, 'a', null], { nested: { width: 320 } }];
    samples.forEach((value, i) => {
      store.set(`k${i}`, value);
      expect(store.get(`k${i}`)).toEqual(value);
    });
  });

  it('overwrites an existing key', () => {
    const store = new KeyValueStore(db, 'settings');
    store.set('keep.awake', true);
    store.set('keep.awake', false);
    expect(store.get('keep.awake')).toBe(false);
  });

  it('keeps ui_state and settings apart', () => {
    new KeyValueStore(db, 'ui_state').set('shared', 'view');
    new KeyValueStore(db, 'settings').set('shared', 'setting');
    expect(new KeyValueStore(db, 'ui_state').get('shared')).toBe('view');
    expect(new KeyValueStore(db, 'settings').get('shared')).toBe('setting');
  });

  it('values survive closing and reopening the database file (app restart)', () => {
    new KeyValueStore(db, 'ui_state').set('tree.expanded', ['p1', 'p2']);
    new KeyValueStore(db, 'settings').set('notifications.enabled', false);
    db.close();

    db = openDatabase(file);
    runMigrations(db);
    expect(new KeyValueStore(db, 'ui_state').get('tree.expanded')).toEqual(['p1', 'p2']);
    expect(new KeyValueStore(db, 'settings').get('notifications.enabled')).toBe(false);
    expect(new KeyValueStore(db, 'ui_state').get('other.key')).toBeUndefined();
  });

  it.each([
    ['empty string', ''],
    ['number', 7],
    ['null', null],
    ['overlong', 'x'.repeat(201)],
  ])('rejects an invalid key (%s)', (_label, key) => {
    expect(() => new KeyValueStore(db, 'ui_state').set(key, 'v')).toThrow(/Invalid key/);
    expect(() => new KeyValueStore(db, 'ui_state').get(key)).toThrow(/Invalid key/);
  });

  it('rejects a value that is not JSON (undefined, NaN, function)', () => {
    const store = new KeyValueStore(db, 'settings');
    expect(() => store.set('a', undefined)).toThrow(/Invalid value/);
    expect(() => store.set('a', Number.NaN)).toThrow(/Invalid value/);
    expect(() => store.set('a', () => 1)).toThrow(/Invalid value/);
  });
});
