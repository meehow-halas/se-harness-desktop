import { describe, expect, it } from 'vitest';
import type { CostAggregateDto, CostBreakdownRowDto } from '../../src/shared/api';
import { applyOrder, DEFAULT_SORT, nextSort, orderOf, sortBreakdown, sourceOf, takeOrder, type SortState } from '../../src/renderer/cost/breakdownRows';
import { NO_USAGE } from '../../src/renderer/cost/costFormat';

function agg(over: Partial<CostAggregateDto>): CostAggregateDto {
  return { ...NO_USAGE, records: 1, logRecords: 1, ...over };
}

function ws(id: string, name: string, costUsd: number, over: Partial<CostAggregateDto> = {}): CostBreakdownRowDto {
  return { kind: 'workspace', id, name, workspaceId: id, archived: false, aggregate: agg({ costUsd, ...over }) };
}

function s(id: string, workspaceId: string, name: string, costUsd: number, over: Partial<CostAggregateDto> = {}): CostBreakdownRowDto {
  return { kind: 'session', id, name, workspaceId, archived: false, aggregate: agg({ costUsd, ...over }) };
}

const COST_DESC: SortState = { key: 'cost', dir: 'desc' };

describe('sortBreakdown (015 D9)', () => {
  it('sorts workspaces among themselves and sessions within their own workspace, cost descending', () => {
    const rows = [
      ws('w1', 'Alpha', 1),
      s('s1a', 'w1', 'a', 1),
      s('s1b', 'w1', 'b', 5),
      ws('w2', 'Beta', 9),
      s('s2a', 'w2', 'c', 2),
    ];
    expect(sortBreakdown(rows, COST_DESC).map((r) => r.id)).toEqual(['w2', 's2a', 'w1', 's1b', 's1a']);
  });

  it('puts unpriced rows last whatever the direction', () => {
    const rows = [ws('w1', 'A', 1), ws('w2', 'B', 0, { records: 2, unpricedRecords: 2, logRecords: 2 }), ws('w3', 'C', 3)];
    expect(sortBreakdown(rows, COST_DESC).map((r) => r.id)).toEqual(['w3', 'w1', 'w2']);
    expect(sortBreakdown(rows, { key: 'cost', dir: 'asc' }).map((r) => r.id)).toEqual(['w1', 'w3', 'w2']);
  });

  it('sorts by name ascending by default when activated, and by token columns descending', () => {
    const rows = [ws('w1', 'Zulu', 1), ws('w2', 'Alpha', 2)];
    expect(sortBreakdown(rows, { key: 'name', dir: 'asc' }).map((r) => r.id)).toEqual(['w2', 'w1']);
    const tokens = [ws('w1', 'A', 0), ws('w2', 'B', 0)];
    tokens[0].aggregate = agg({ tokens: { ...NO_USAGE.tokens, input: 10 } });
    tokens[1].aggregate = agg({ tokens: { ...NO_USAGE.tokens, input: 99 } });
    expect(sortBreakdown(tokens, { key: 'input', dir: 'desc' }).map((r) => r.id)).toEqual(['w2', 'w1']);
  });
});

describe('applyOrder keeps the order through live refreshes (D9)', () => {
  it('keeps the sorted order when values change, and drops rows that are gone', () => {
    const before = [ws('w1', 'A', 1), s('s1', 'w1', 'x', 1), ws('w2', 'B', 9)];
    const order = orderOf(before, COST_DESC);
    expect(order).toEqual(['workspace:w2', 'workspace:w1', 'session:s1']);
    // Values flip: w1 becomes the biggest, but the kept order stays.
    const after = [ws('w1', 'A', 100), s('s1', 'w1', 'x', 100), ws('w2', 'B', 9)];
    expect(applyOrder(after, order).map((r) => r.id)).toEqual(['w2', 'w1', 's1']);
    // w2 disappears (archived and hidden): its key is dropped.
    expect(applyOrder([ws('w1', 'A', 100), s('s1', 'w1', 'x', 100)], order).map((r) => r.id)).toEqual(['w1', 's1']);
  });

  it('places a new session after the last row of its workspace, and a new workspace at the end', () => {
    const order = ['workspace:w1', 'session:s1', 'workspace:w2', 'session:s2'];
    const rows = [
      ws('w1', 'A', 1),
      s('s1', 'w1', 'x', 1),
      s('s1b', 'w1', 'y', 0),
      ws('w2', 'B', 1),
      s('s2', 'w2', 'z', 1),
      ws('w3', 'C', 0),
    ];
    expect(applyOrder(rows, order).map((r) => r.id)).toEqual(['w1', 's1', 's1b', 'w2', 's2', 'w3']);
  });
});

describe('sourceOf (015 D8)', () => {
  it('names the source of a row', () => {
    expect(sourceOf(agg({ logRecords: 2 }))).toBe('Log');
    expect(sourceOf(agg({ logRecords: 0, estimateRecords: 2 }))).toBe('Estimate');
    expect(sourceOf(agg({ logRecords: 1, estimateRecords: 1 }))).toBe('Partly estimated');
    expect(sourceOf(agg({ logRecords: 1, costReportedByHarness: true }))).toBe('Log (reported by harness)');
    expect(sourceOf(agg({ records: 0, logRecords: 0 }))).toBe('—');
  });
});

describe('takeOrder: the first rows set the default order (D9)', () => {
  it('stays open while the first load is empty, then takes the sorted order when rows arrive', () => {
    const first = takeOrder(null, []);
    expect(first).toBeNull();
    const later = takeOrder(first, [ws('w1', 'A', 1), ws('w2', 'B', 9)]);
    expect(later).toEqual(['workspace:w2', 'workspace:w1']);
  });

  it('keeps an order once taken, whatever later rows say', () => {
    const order = takeOrder(null, [ws('w1', 'A', 1), ws('w2', 'B', 9)]);
    expect(takeOrder(order, [ws('w1', 'A', 50), ws('w2', 'B', 9)])).toEqual(['workspace:w2', 'workspace:w1']);
  });
});

describe('nextSort: column activation (D9)', () => {
  it('starts a new column at its natural direction and flips the same column', () => {
    expect(nextSort(DEFAULT_SORT, 'name')).toEqual({ key: 'name', dir: 'asc' });
    expect(nextSort(DEFAULT_SORT, 'input')).toEqual({ key: 'input', dir: 'desc' });
    expect(nextSort({ key: 'name', dir: 'asc' }, 'name')).toEqual({ key: 'name', dir: 'desc' });
    expect(nextSort(DEFAULT_SORT, 'cost')).toEqual({ key: 'cost', dir: 'asc' });
  });
});

describe('sortBreakdown: the cache and name keys in both directions', () => {
  it('sorts cache tokens (reads and writes) and names', () => {
    const a = ws('w1', 'Bravo', 0);
    a.aggregate = agg({ tokens: { ...NO_USAGE.tokens, cacheRead: 5, cacheWrite5m: 5 } });
    const b = ws('w2', 'Alpha', 0);
    b.aggregate = agg({ tokens: { ...NO_USAGE.tokens, cacheWrite1h: 7 } });
    expect(sortBreakdown([a, b], { key: 'cache', dir: 'desc' }).map((r) => r.id)).toEqual(['w1', 'w2']);
    expect(sortBreakdown([a, b], { key: 'cache', dir: 'asc' }).map((r) => r.id)).toEqual(['w2', 'w1']);
    expect(sortBreakdown([a, b], { key: 'name', dir: 'desc' }).map((r) => r.id)).toEqual(['w1', 'w2']);
  });
});

describe('applyOrder: a session without its workspace row is left out', () => {
  it('matches sortBreakdown, so the rows and the total agree', () => {
    const rows = [ws('w1', 'A', 1), s('orphan', 'w-gone', 'x', 9)];
    expect(applyOrder(rows, ['workspace:w1', 'session:orphan']).map((r) => r.id)).toEqual(['w1']);
    expect(sortBreakdown(rows, DEFAULT_SORT).map((r) => r.id)).toEqual(['w1']);
  });
});
