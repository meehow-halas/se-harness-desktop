import type { Db } from './database';
import { migrations as defaultMigrations, type Migration } from './migrations';

export class MigrationError extends Error {
  constructor(
    readonly version: number,
    readonly migrationName: string,
    cause: unknown,
  ) {
    super(`Migration ${version} (${migrationName}) failed: ${cause instanceof Error ? cause.message : String(cause)}`, {
      cause,
    });
    this.name = 'MigrationError';
  }
}

export function schemaVersion(db: Db): number {
  return Number(db.pragma('user_version', { simple: true }));
}

// Applies every migration above the stored schema version, in order. Each migration and its
// version bump run in one transaction: a failure rolls back and leaves the previous version.
export function runMigrations(db: Db, list: readonly Migration[] = defaultMigrations): number {
  const sorted = [...list].sort((a, b) => a.version - b.version);
  for (const m of sorted) {
    if (!Number.isInteger(m.version) || m.version < 1) {
      throw new Error(`Invalid migration version: ${m.version}`);
    }
  }
  for (const m of sorted) {
    if (m.version <= schemaVersion(db)) continue;
    const apply = db.transaction(() => {
      db.exec(m.up);
      db.pragma(`user_version = ${m.version}`);
    });
    try {
      apply();
    } catch (err) {
      throw new MigrationError(m.version, m.name, err);
    }
  }
  return schemaVersion(db);
}
