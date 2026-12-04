import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { costBreakdown, costSummary } from '../../src/main/usage/costQueries';
import { registerCostIpc, throttleTrailing } from '../../src/main/usage/costIpc';
import { parsePriceTable } from '../../src/main/usage/pricing';
import { tableWithOverrides, type PriceOverride } from '../../src/main/usage/overrides';
import { UsageStore, type UsageRecord } from '../../src/main/usage/usageStore';

const shipped = parsePriceTable(JSON.stringify({ version: '2026-11-30', rows: [] }));
const override: PriceOverride = { provider: 'unknown', model: 'm', input: 2, cacheWrite5m: 2.5, cacheWrite1h: 4, cacheRead: 0.1, output: 10 };

let dir: string;
let db: Db;
let store: UsageStore;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-cost-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  store = new UsageStore(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('h', 'H', 'h')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'h', '2026-12-01T00:00:00.000Z')`).run();
  // w1 active with s1 (active) and s2 (archived session); w2 archived workspace with s3; w3 active without records.
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w1', 'p1', 'Live', 'h', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at, deleted_at) VALUES ('w2', 'p1', 'Gone', 'h', '2026-12-01T00:00:00.000Z', '2026-12-02T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w3', 'p1', 'Empty', 'h', '2026-12-01T00:00:00.000Z')`).run();
  const session = (id: string, ws: string, deleted: string | null) =>
    db
      .prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at, deleted_at)
                VALUES (?, ?, 'h', ?, ?, 'exited', 0, '2026-12-01T10:00:00.000Z', ?)`)
      .run(id, ws, id, `seh-${id}`, deleted);
  session('s1', 'w1', null);
  session('s2', 'w1', '2026-12-02T00:00:00.000Z');
  session('s3', 'w2', null);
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
    workspaceName: 'Live',
    sessionId: 's1',
    sessionName: 's1',
    harness: 'cursor-agent',
    provider: 'anthropic',
    model: 'm',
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
    priceVersion: 'v',
    ...over,
  };
}

function seed(): void {
  store.insert(rec({ sessionId: 's1', workspaceId: 'w1', costUsdEquiv: 1.5 }));
  store.insert(rec({ sessionId: 's1', workspaceId: 'w1', costUsdEquiv: null, source: 'estimate', inputTokens: 40 }));
  store.insert(rec({ sessionId: 's2', workspaceId: 'w1', costUsdEquiv: 2 }));
  store.insert(rec({ sessionId: 's3', workspaceId: 'w2', costUsdEquiv: 4 }));
}

describe('cost summary (015 tree, frame header, tile, bar, archive rows)', () => {
  it('excludes archived items from workspace and project totals but keeps session values', () => {
    seed();
    const sum = costSummary(db, store, 'p1');
    // w1 without the archived s2 (a session archived inside an active workspace).
    expect(sum.workspaces.w1.costUsd).toBeCloseTo(1.5);
    expect(sum.workspaces.w2.costUsd).toBe(0); // archived workspace is excluded from the active total
    expect(sum.project.costUsd).toBeCloseTo(1.5);
    expect(sum.sessions.s2.costUsd).toBeCloseTo(2);
    expect(sum.sessions.s3.costUsd).toBeCloseTo(4);
  });

  it('keeps unpriced records out of the cost and counts them (never as 0)', () => {
    seed();
    const w1 = costSummary(db, store, 'p1').workspaces.w1;
    expect(w1.unpricedRecords).toBe(1);
    expect(w1.unpricedTokens).toBe(50); // input 40 + output 10 of that record
    expect(w1.estimateRecords).toBe(1);
    expect(w1.logRecords).toBe(1); // s2 (archived) is left out of the active workspace
    expect(w1.unpricedModels).toEqual([{ provider: 'anthropic', model: 'm', records: 1 }]);
  });
});

describe('cost breakdown (015 project details)', () => {
  it('hides archived rows by default and totals equal the sum of the workspace rows', () => {
    seed();
    const b = costBreakdown(db, store, 'p1', false);
    expect(b.rows.map((r) => r.id)).toEqual(['w1', 's1', 'w3']);
    const workspaceSum = b.rows.filter((r) => r.kind === 'workspace').reduce((acc, r) => acc + r.aggregate.costUsd, 0);
    expect(b.total.costUsd).toBeCloseTo(workspaceSum);
  });

  it('adds archived workspaces and sessions when included and changes the total', () => {
    seed();
    const off = costBreakdown(db, store, 'p1', false);
    const on = costBreakdown(db, store, 'p1', true);
    expect(on.rows.map((r) => r.id)).toEqual(['w1', 's1', 's2', 'w2', 's3', 'w3']);
    expect(on.rows.find((r) => r.id === 's2')?.archived).toBe(true);
    expect(on.rows.find((r) => r.id === 'w2')?.archived).toBe(true);
    expect(on.total.costUsd).toBeCloseTo(off.total.costUsd + 2 + 4);
    const workspaceSum = on.rows.filter((r) => r.kind === 'workspace').reduce((acc, r) => acc + r.aggregate.costUsd, 0);
    expect(on.total.costUsd).toBeCloseTo(workspaceSum);
  });

  it('does not leak records of another project', () => {
    seed();
    store.insert(rec({ projectId: 'p2', workspaceId: 'w9', sessionId: 'x', costUsdEquiv: 100 }));
    expect(costBreakdown(db, store, 'p1', true).total.costUsd).toBeCloseTo(1.5 + 2 + 4);
  });
});

describe('onChange hook (015 live updates)', () => {
  it('fires after an insert', () => {
    let calls = 0;
    store.onChange = () => calls++;
    store.insert(rec({ costUsdEquiv: null }));
    expect(calls).toBe(1);
  });

  it('fires after a reprice that priced records, and not when nothing was repriced', () => {
    let calls = 0;
    store.onChange = () => calls++;
    store.insert(rec({ costUsdEquiv: null, provider: 'unknown', model: 'm' }));
    const table = tableWithOverrides(shipped, [override]);
    expect(store.repriceUnpriced(table, 'unknown', 'other-model')).toBe(0);
    expect(calls).toBe(1); // only the insert
    expect(store.repriceUnpriced(table, 'unknown', 'm')).toBe(1);
    expect(calls).toBe(2);
  });
});

describe('cost IPC handlers (015)', () => {
  function handlers(): Map<string, (...args: unknown[]) => unknown> {
    const map = new Map<string, (...args: unknown[]) => unknown>();
    registerCostIpc({ handle: (channel, listener) => map.set(channel, (...a) => listener(null, ...a)) }, { db, store });
    return map;
  }

  it('usage:summary returns the summary for a project id and rejects a non-string', () => {
    seed();
    const summary = handlers().get('usage:summary');
    expect(summary).toBeDefined();
    const out = summary?.('p1') as ReturnType<typeof costSummary>;
    expect(out.project.costUsd).toBeCloseTo(1.5);
    expect(() => summary?.(42)).toThrow('A project id is required');
  });

  it('usage:breakdown passes includeArchived through and rejects a non-boolean', () => {
    seed();
    const breakdown = handlers().get('usage:breakdown');
    const on = breakdown?.('p1', true) as ReturnType<typeof costBreakdown>;
    const off = breakdown?.('p1', false) as ReturnType<typeof costBreakdown>;
    expect(on.rows.length).toBe(6);
    expect(off.rows.length).toBe(3);
    expect(() => breakdown?.('p1', 'yes')).toThrow('includeArchived must be a boolean');
  });
});

describe('throttleTrailing', () => {
  it('sends one trailing call for a burst, once the window passes', async () => {
    let sent = 0;
    const throttled = throttleTrailing(() => sent++, 20);
    throttled();
    throttled();
    throttled();
    expect(sent).toBe(0);
    await new Promise((r) => setTimeout(r, 40));
    expect(sent).toBe(1);
    throttled();
    await new Promise((r) => setTimeout(r, 40));
    expect(sent).toBe(2);
  });
});
