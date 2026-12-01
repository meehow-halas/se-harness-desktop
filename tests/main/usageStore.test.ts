import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { UsageStore, type UsageRecord } from '../../src/main/usage/usageStore';

let dir: string;
let db: Db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-usage-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  // A project, a workspace and two sessions for the foreign keys of the sessions table are not needed: usage_records
  // holds denormalized ids only, so the store can be tested alone.
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function record(overrides: Partial<UsageRecord> = {}): UsageRecord {
  return {
    ts: '2026-12-01T10:00:00.000Z',
    projectId: 'p1',
    projectName: 'Project',
    workspaceId: 'w1',
    workspaceName: 'Workspace',
    sessionId: 's1',
    sessionName: 'Session',
    harness: 'cursor-agent',
    provider: 'unknown',
    model: 'some-model',
    modelSource: 'log',
    inputTokens: 100,
    outputTokens: 50,
    cacheReadTokens: 0,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    cacheWriteUnknownTokens: 0,
    contextTier: 'base',
    mode: 'standard',
    source: 'log',
    costUsdEquiv: null,
    priceVersion: null,
    ...overrides,
  };
}

describe('usage records (013)', () => {
  it('an unpriced record counts but adds no cost', () => {
    const store = new UsageStore(db);
    store.insert(record());
    expect(store.totalsForSession('s1')).toEqual({
      records: 1,
      costUsd: 0,
      unpricedRecords: 1,
      inputTokens: 100,
      outputTokens: 50,
    });
  });

  it('priced records sum; unpriced records are counted separately', () => {
    const store = new UsageStore(db);
    store.insert(record({ costUsdEquiv: 0.25, priceVersion: '2026-11-30' }));
    store.insert(record({ costUsdEquiv: 0.5, priceVersion: '2026-11-30', inputTokens: 1 }));
    store.insert(record({ costUsdEquiv: null }));
    const totals = store.totalsForSession('s1');
    expect(totals.records).toBe(3);
    expect(totals.costUsd).toBeCloseTo(0.75, 10);
    expect(totals.unpricedRecords).toBe(1);
    expect(totals.inputTokens).toBe(201);
  });

  it('totals are per session: another session does not leak into them', () => {
    const store = new UsageStore(db);
    store.insert(record({ sessionId: 's2', costUsdEquiv: 9 }));
    expect(store.totalsForSession('s1').records).toBe(0);
    expect(store.totalsForSession('s2').costUsd).toBe(9);
  });

  it('the schema rejects an unknown source value', () => {
    expect(() => new UsageStore(db).insert(record({ source: 'guess' as unknown as 'log' }))).toThrow();
  });
});
