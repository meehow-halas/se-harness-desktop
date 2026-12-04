import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { parsePriceTable } from '../../src/main/usage/pricing';
import {
  parseOverrides,
  removeOverride,
  tableWithOverrides,
  upsertOverride,
  type PriceOverride,
} from '../../src/main/usage/overrides';
import { UsageStore, type UsageRecord } from '../../src/main/usage/usageStore';

const shipped = parsePriceTable(JSON.stringify({ version: '2026-11-30', rows: [] }));
const override: PriceOverride = { provider: 'unknown', model: 'composer-2.5', input: 2, cacheWrite5m: 2.5, cacheWrite1h: 4, cacheRead: 0.1, output: 10 };

let dir: string;
let db: Db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-override-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function rec(over: Partial<UsageRecord>): UsageRecord {
  return {
    ts: '2026-12-01T10:00:00.000Z', projectId: 'p', projectName: 'P', workspaceId: 'w', workspaceName: 'W',
    sessionId: 's', sessionName: 'S', harness: 'cursor-agent', provider: 'unknown', model: 'composer-2.5',
    modelSource: 'log', inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0, cacheWriteUnknownTokens: 0, contextTier: 'base', mode: 'standard', source: 'log',
    costUsdEquiv: null, priceVersion: null, ...over,
  };
}

describe('price overrides (013 Q5, Q7)', () => {
  it('parse keeps only well-formed overrides', () => {
    expect(parseOverrides([override, { provider: 'x' }, { ...override, input: -1 }])).toEqual([override]);
    expect(parseOverrides('nope')).toEqual([]);
  });

  it('upsert replaces the override for the same model; remove deletes only that one', () => {
    const other: PriceOverride = { ...override, model: 'other' };
    const replaced = upsertOverride([override, other], { ...override, input: 9 });
    expect(replaced.find((o) => o.model === 'composer-2.5')?.input).toBe(9);
    expect(removeOverride(replaced, 'unknown', 'composer-2.5').map((o) => o.model)).toEqual(['other']);
  });

  it('save and reprice prices the N unpriced records and leaves the M priced ones unchanged', () => {
    const store = new UsageStore(db);
    store.insert(rec({ costUsdEquiv: null }));
    store.insert(rec({ costUsdEquiv: null, contextTier: 'base' }));
    store.insert(rec({ costUsdEquiv: 0.42, priceVersion: '2026-11-30' }));
    const table = tableWithOverrides(shipped, [override]);
    expect(store.repriceUnpriced(table, 'unknown', 'composer-2.5')).toBe(2);
    const totals = store.aggregate({ kind: 'session', id: 's' });
    expect(totals.unpricedRecords).toBe(0);
    // 2 × 1 USD (1,000,000 input at 2 USD/MTok) + the kept 0.42.
    expect(totals.costUsd).toBeCloseTo(2 + 2 + 0.42, 10);
  });

  it('the override applies to a tier that has no shipped row (context_tier any)', () => {
    const store = new UsageStore(db);
    store.insert(rec({ costUsdEquiv: null, contextTier: 'over_100k' }));
    expect(store.repriceUnpriced(tableWithOverrides(shipped, [override]), 'unknown', 'composer-2.5')).toBe(1);
  });

  it('a model with no override reprices nothing', () => {
    const store = new UsageStore(db);
    store.insert(rec({ costUsdEquiv: null }));
    expect(store.repriceUnpriced(tableWithOverrides(shipped, [override]), 'unknown', 'other-model')).toBe(0);
    expect(store.aggregate({ kind: 'session', id: 's' }).unpricedRecords).toBe(1);
  });

  it('if one record cannot be updated, the whole reprice is rolled back: no record changes', () => {
    const store = new UsageStore(db);
    store.insert(rec({ costUsdEquiv: null }));
    store.insert(rec({ costUsdEquiv: null }));
    db.exec(`CREATE TRIGGER fail_second BEFORE UPDATE ON usage_records WHEN NEW.id = 2 BEGIN SELECT RAISE(ABORT, 'boom'); END;`);
    expect(() => store.repriceUnpriced(tableWithOverrides(shipped, [override]), 'unknown', 'composer-2.5')).toThrow();
    expect(store.aggregate({ kind: 'session', id: 's' }).unpricedRecords).toBe(2);
  });
});
