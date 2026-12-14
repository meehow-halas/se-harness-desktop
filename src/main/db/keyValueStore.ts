import type { JsonValue } from '../../shared/api';
import type { Db } from './database';

export type KeyValueTable = 'ui_state' | 'settings';

const MAX_KEY_LENGTH = 200;

export function assertKey(key: unknown): asserts key is string {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_KEY_LENGTH) {
    throw new Error(`Invalid key: expected a string of 1..${MAX_KEY_LENGTH} characters`);
  }
}

export function isJsonValue(value: unknown): value is JsonValue {
  if (value === null) return true;
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return true;
    case 'number':
      return Number.isFinite(value);
    case 'object':
      if (Array.isArray(value)) return value.every(isJsonValue);
      return Object.values(value as Record<string, unknown>).every(isJsonValue);
    default:
      return false;
  }
}

// One store per table. The table name is a literal union, so it is safe to interpolate.
export class KeyValueStore {
  constructor(
    private readonly db: Db,
    private readonly table: KeyValueTable,
  ) {}

  // Returns the stored value, or `fallback` (undefined when none given) if the key was never written.
  get(key: unknown, fallback?: JsonValue): JsonValue | undefined {
    assertKey(key);
    const row = this.db.prepare(`SELECT value FROM ${this.table} WHERE key = ?`).get(key) as
      | { value: string }
      | undefined;
    return row ? (JSON.parse(row.value) as JsonValue) : fallback;
  }

  // Removes the key; a key that was never written is left alone.
  delete(key: unknown): void {
    assertKey(key);
    this.db.prepare(`DELETE FROM ${this.table} WHERE key = ?`).run(key);
  }

  set(key: unknown, value: unknown): void {
    assertKey(key);
    if (!isJsonValue(value)) throw new Error('Invalid value: not JSON-serialisable');
    this.db
      .prepare(
        `INSERT INTO ${this.table} (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(key, JSON.stringify(value));
  }
}
