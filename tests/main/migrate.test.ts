import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { MigrationError, runMigrations, schemaVersion } from '../../src/main/db/migrate';
import type { Migration } from '../../src/main/db/migrations';
import { migrations } from '../../src/main/db/migrations';

let dir: string;
let db: Db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-migrate-'));
  db = openDatabase(path.join(dir, 'test.db'));
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function tableNames(): string[] {
  return (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[])
    .map((r) => r.name)
    .filter((n) => !n.startsWith('sqlite_'));
}

describe('runMigrations', () => {
  it('migrates a fresh database to the latest version and creates ui_state and settings', () => {
    const latest = Math.max(...migrations.map((m) => m.version));
    expect(runMigrations(db)).toBe(latest);
    expect(schemaVersion(db)).toBe(latest);
    expect(tableNames()).toEqual(expect.arrayContaining(['ui_state', 'settings']));
  });

  it('applies nothing on a second run (each migration once)', () => {
    const first: Migration[] = [{ version: 1, name: 'create t', up: 'CREATE TABLE t (id INTEGER);' }];
    runMigrations(db, first);
    // Re-applying would fail: the table already exists and CREATE has no IF NOT EXISTS.
    expect(() => runMigrations(db, first)).not.toThrow();
    expect(schemaVersion(db)).toBe(1);
  });

  it('applies only the migrations above the stored version, in order', () => {
    const list: Migration[] = [
      { version: 2, name: 'second', up: 'CREATE TABLE b (id INTEGER);' },
      { version: 1, name: 'first', up: 'CREATE TABLE a (id INTEGER);' },
    ];
    runMigrations(db, [list[1]]);
    expect(schemaVersion(db)).toBe(1);
    expect(runMigrations(db, list)).toBe(2);
    expect(tableNames()).toEqual(expect.arrayContaining(['a', 'b']));
  });

  it('a failing migration leaves the previous version and rolls back its own statements', () => {
    const list: Migration[] = [
      { version: 1, name: 'ok', up: 'CREATE TABLE ok_table (id INTEGER);' },
      { version: 2, name: 'broken', up: 'CREATE TABLE half_done (id INTEGER); SELECT * FROM does_not_exist;' },
    ];
    let thrown: unknown;
    try {
      runMigrations(db, list);
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(MigrationError);
    expect((thrown as MigrationError).version).toBe(2);
    expect((thrown as MigrationError).message).toContain('does_not_exist');
    expect(schemaVersion(db)).toBe(1);
    expect(tableNames()).toContain('ok_table');
    expect(tableNames()).not.toContain('half_done');
  });

  it('rejects a non-integer migration version', () => {
    expect(() => runMigrations(db, [{ version: 1.5, name: 'bad', up: 'SELECT 1;' }])).toThrow(/Invalid migration version/);
  });
});
