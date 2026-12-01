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
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-agg-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function rec(over: Partial<UsageRecord>): UsageRecord {
  return {
    ts: '2026-12-01T10:00:00.000Z',
    projectId: 'p1',
    projectName: 'P',
    workspaceId: 'w1',
    workspaceName: 'W1',
    sessionId: 's1',
    sessionName: 'S1',
    harness: 'cursor-agent',
    provider: 'anthropic',
    model: 'claude-sonnet-5-5',
    modelSource: 'log',
    inputTokens: 100,
    outputTokens: 10,
    cacheReadTokens: 0,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    cacheWriteUnknownTokens: 0,
    contextTier: 'base',
    mode: 'standard',
    source: 'log',
    costUsdEquiv: 1,
    priceVersion: '2026-11-30',
    ...over,
  };
}

// Project p1: workspace w1 with s1 (priced log + unpriced estimate of an omp-like model) and s2 (Claude harness cost),
// workspace w2 with s3 (unpriced Cursor record). Project p2 has its own record that must not leak in.
function seed(store: UsageStore) {
  store.insert(rec({ sessionId: 's1', costUsdEquiv: 1, inputTokens: 100, outputTokens: 10 }));
  store.insert(rec({ sessionId: 's1', costUsdEquiv: null, provider: 'unknown', model: 'composer-2.5', source: 'estimate', inputTokens: 40, outputTokens: 4, priceVersion: null }));
  store.insert(rec({ sessionId: 's2', workspaceId: 'w1', workspaceName: 'W1', harness: 'claude-code', costUsdEquiv: 0.5, cacheWriteUnknownTokens: 7, inputTokens: 50, outputTokens: 5 }));
  store.insert(rec({ sessionId: 's3', workspaceId: 'w2', workspaceName: 'W2', costUsdEquiv: null, provider: 'unknown', model: 'composer-2.5', inputTokens: 1, outputTokens: 2 }));
  store.insert(rec({ sessionId: 'x', projectId: 'p2', workspaceId: 'w9', costUsdEquiv: 100 }));
}

describe('015 aggregates per scope (013 Q5)', () => {
  it('a session: tokens by type, the priced cost only, counts by source, unpriced tokens', () => {
    const store = new UsageStore(db);
    seed(store);
    const s1 = store.aggregate({ kind: 'session', id: 's1' });
    expect(s1.records).toBe(2);
    expect(s1.tokens).toMatchObject({ input: 140, output: 14 });
    expect(s1.costUsd).toBe(1);
    expect(s1.logRecords).toBe(1);
    expect(s1.estimateRecords).toBe(1);
    expect(s1.unpricedRecords).toBe(1);
    expect(s1.unpricedTokens).toBe(44);
    expect(s1.costReportedByHarness).toBe(false);
    expect(s1.unpricedModels).toEqual([{ provider: 'unknown', model: 'composer-2.5', records: 1 }]);
  });

  it('a workspace equals the sum of its sessions and includes the harness-reported flag', () => {
    const store = new UsageStore(db);
    seed(store);
    const w1 = store.aggregate({ kind: 'workspace', id: 'w1' });
    const parts = [store.aggregate({ kind: 'session', id: 's1' }), store.aggregate({ kind: 'session', id: 's2' })];
    expect(w1.costUsd).toBeCloseTo(parts.reduce((a, p) => a + p.costUsd, 0), 10);
    expect(w1.records).toBe(parts.reduce((a, p) => a + p.records, 0));
    expect(w1.tokens.cacheWriteUnknown).toBe(7);
    expect(w1.costReportedByHarness).toBe(true);
  });

  it('a project covers all its workspaces and not the other project', () => {
    const store = new UsageStore(db);
    seed(store);
    const p1 = store.aggregate({ kind: 'project', id: 'p1' });
    expect(p1.records).toBe(4);
    expect(p1.costUsd).toBe(1.5);
    expect(store.aggregate({ kind: 'project', id: 'p2' }).costUsd).toBe(100);
  });

  it('unpriced records never add 0 cost: a scope with only unpriced records has cost 0 and a count', () => {
    const store = new UsageStore(db);
    seed(store);
    const w2 = store.aggregate({ kind: 'workspace', id: 'w2' });
    expect(w2).toMatchObject({ costUsd: 0, unpricedRecords: 1, unpricedTokens: 3 });
    expect(w2.unpricedModels).toEqual([{ provider: 'unknown', model: 'composer-2.5', records: 1 }]);
  });
});
