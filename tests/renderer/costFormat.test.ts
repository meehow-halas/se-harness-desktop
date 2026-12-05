import { describe, expect, it } from 'vitest';
import type { CostAggregateDto } from '../../src/shared/api';
import { compactTokens, formatCost, fullUsd, slotAmount } from '../../src/renderer/cost/costFormat';

function agg(over: Partial<CostAggregateDto>): CostAggregateDto {
  return {
    records: 1,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheWriteUnknown: 0 },
    costUsd: 0,
    logRecords: 1,
    estimateRecords: 0,
    unpricedRecords: 0,
    unpricedTokens: 0,
    costReportedByHarness: false,
    unpricedModels: [],
    ...over,
  };
}

describe('slot amount (015 D2)', () => {
  it.each([
    [0, '$0.00'],
    [0.004, '<$0.01'],
    [0.01, '$0.01'],
    [1.234, '$1.23'],
    [9.999, '$10.00'],
    [12.4, '$12'],
    [845, '$845'],
    [999.4, '$999'],
    [999.5, '$1.0k'],
    [999.99, '$1.0k'],
    [1200, '$1.2k'],
    [12000, '$12k'],
  ])('%s shows %s', (usd, text) => {
    expect(slotAmount(usd)).toBe(text);
  });
});

describe('tooltip numbers (015 D2)', () => {
  it('uses two decimals and thousands separators', () => {
    expect(fullUsd(1234.5)).toBe('$1,234.50');
  });

  it('compacts tokens for tight places', () => {
    expect(compactTokens(845)).toBe('845');
    expect(compactTokens(12300)).toBe('12.3k');
    expect(compactTokens(1_200_000)).toBe('1.2M');
  });
});

describe('cost text and marks (015 D3, D4)', () => {
  it('log-only shows no mark and names the API price equivalent', () => {
    const c = formatCost(agg({ costUsd: 1.234 }));
    expect(c.state).toBe('value');
    expect(c.text).toBe('$1.23');
    expect(c.description).toContain('API price equivalent');
    expect(c.description).not.toContain('estimated');
  });

  it('estimate-only is prefixed with "~" and says estimated', () => {
    const c = formatCost(agg({ costUsd: 1.23, logRecords: 0, estimateRecords: 2 }));
    expect(c.text).toBe('~$1.23');
    expect(c.description).toContain('estimated');
  });

  it('a mix of log and estimate is "~" and "*" and says partly estimated', () => {
    const c = formatCost(agg({ costUsd: 1.23, logRecords: 1, estimateRecords: 1 }));
    expect(c.text).toBe('~$1.23*');
    expect(c.description).toContain('partly estimated');
  });

  it('some unpriced records replace "~" with "≥" and the tooltip counts them', () => {
    const c = formatCost(agg({ costUsd: 1.23, records: 4, unpricedRecords: 3, estimateRecords: 1, logRecords: 3 }));
    expect(c.text).toBe('≥$1.23*');
    expect(c.description).toContain('3 records have no price');
    const one = formatCost(agg({ costUsd: 1.23, records: 2, unpricedRecords: 1 }));
    expect(one.description).toContain('1 record has no price');
  });

  it('a harness-reported cost is named in the tooltip', () => {
    const c = formatCost(agg({ costUsd: 2, costReportedByHarness: true }));
    expect(c.description).toContain('Reported by harness');
  });

  it('records with no price show "No price", never a zero cost', () => {
    const c = formatCost(agg({ costUsd: 0, records: 2, unpricedRecords: 2, logRecords: 2 }));
    expect(c.state).toBe('noPrice');
    expect(c.text).toBe('No price');
    expect(c.text).not.toContain('$0');
    expect(c.description).toContain('Settings > Prices');
  });

  it('a true zero with priced records is $0.00', () => {
    expect(formatCost(agg({ costUsd: 0 })).text).toBe('$0.00');
  });

  it('no usage records show a dash and the text alternative', () => {
    const c = formatCost(agg({ records: 0, logRecords: 0 }));
    expect(c.state).toBe('none');
    expect(c.text).toBe('—');
    expect(c.description).toBe('No usage recorded yet');
  });

  it('loading (no aggregate yet) is an empty slot; an error is a dash with the retry hint', () => {
    expect(formatCost(undefined)).toEqual({ state: 'loading', text: '', description: '', summary: '' });
    expect(formatCost(null).state).toBe('loading');
    const e = formatCost(agg({}), { error: true });
    expect(e.state).toBe('error');
    expect(e.text).toBe('—');
    expect(e.description).toBe('Cost unavailable. Open project details to retry.');
  });
});
