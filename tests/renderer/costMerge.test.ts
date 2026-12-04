import { describe, expect, it } from 'vitest';
import type { CostAggregateDto, CostSummaryDto } from '../../src/shared/api';
import { NO_USAGE } from '../../src/renderer/cost/costFormat';
import { mergeSummaries, valueFor } from '../../src/renderer/cost/useCostSummary';

function agg(costUsd: number): CostAggregateDto {
  return { ...NO_USAGE, records: 1, logRecords: 1, costUsd };
}

function summary(project: number, workspaces: Record<string, number>, sessions: Record<string, number>): CostSummaryDto {
  const wsAgg: Record<string, CostAggregateDto> = {};
  for (const [k, v] of Object.entries(workspaces)) wsAgg[k] = agg(v);
  const sAgg: Record<string, CostAggregateDto> = {};
  for (const [k, v] of Object.entries(sessions)) sAgg[k] = agg(v);
  return { project: agg(project), workspaces: wsAgg, sessions: sAgg };
}

describe('mergeSummaries (015 tree values per project)', () => {
  it('keys each project total by its own id, in the order of the ids', () => {
    const maps = mergeSummaries(
      ['pB', 'pA'],
      [summary(7, { w2: 7 }, { s2: 7 }), summary(3, { w1: 3 }, { s1: 3 })],
    );
    expect(maps.projects).toEqual({ pB: agg(7), pA: agg(3) });
  });

  it('merges workspace and session maps of every project', () => {
    const maps = mergeSummaries(
      ['pA', 'pB'],
      [summary(3, { w1: 3 }, { s1: 1, s2: 2 }), summary(9, { w9: 9 }, { s9: 9 })],
    );
    expect(Object.keys(maps.workspaces).sort()).toEqual(['w1', 'w9']);
    expect(maps.workspaces.w9.costUsd).toBe(9);
    expect(Object.keys(maps.sessions).sort()).toEqual(['s1', 's2', 's9']);
    expect(maps.sessions.s2.costUsd).toBe(2);
  });

  it('leaves an id out when its summary has not arrived, rather than guessing', () => {
    const maps = mergeSummaries(['pA', 'pB'], [summary(3, {}, {})]);
    expect(maps.projects.pA.costUsd).toBe(3);
    expect(maps.projects.pB).toBeUndefined();
  });

  it('uses no ids and no summaries as an empty map', () => {
    expect(mergeSummaries([], [])).toEqual({ projects: {}, workspaces: {}, sessions: {} });
  });
});

describe('valueFor (015 loading and missing ids)', () => {
  const maps = mergeSummaries(['pA'], [summary(3, { w1: 3 }, { s1: 3 })]);

  it('is undefined while the first summary loads', () => {
    expect(valueFor(null, 'sessions', 's1')).toBeUndefined();
  });

  it('returns the aggregate of a listed id', () => {
    expect(valueFor(maps, 'workspaces', 'w1')?.costUsd).toBe(3);
  });

  it('treats an id missing from a loaded summary as no usage, not as loading', () => {
    expect(valueFor(maps, 'sessions', 'created-later')).toBe(NO_USAGE);
  });
});
