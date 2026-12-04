import { describe, expect, it } from 'vitest';
import { parsePriceTable, priceRecord, type UsageTokens } from '../../src/main/usage/pricing';
import { parseOverrides, tableWithOverrides, type PriceOverride } from '../../src/main/usage/overrides';

// Shipped: model m at 2 USD input, 10 output, 0.5 cache read, 3 cache write 5m, 6 cache write 1h, base tier only.
const shipped = parsePriceTable(
  JSON.stringify({
    version: '2026-11-30',
    rows: [{ provider: 'anthropic', context_tier: 'base', models: ['m'], input: 2, output: 10, cache_read: 0.5, cache_write_5m: 3, cache_write_1h: 6 }],
  }),
);

const tokens = (over: Partial<UsageTokens>): UsageTokens => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite5m: 0,
  cacheWrite1h: 0,
  cacheWriteUnknown: 0,
  ...over,
});

const onlyInput: PriceOverride = { provider: 'anthropic', model: 'm', input: 4, cacheWrite5m: null, cacheWrite1h: null, cacheRead: null, output: null };

describe('overrides with some prices (013, 015 D13)', () => {
  it('reads an entry with some prices, and drops one with none', () => {
    expect(parseOverrides([{ ...onlyInput }])).toEqual([onlyInput]);
    expect(parseOverrides([{ ...onlyInput, input: null }])).toEqual([]);
    expect(parseOverrides([{ ...onlyInput, input: -1 }])).toEqual([]);
    expect(parseOverrides([{ ...onlyInput, output: 'ten' }])).toEqual([]);
  });

  it('a price left out takes the shipped price of that model and tier', () => {
    const table = tableWithOverrides(shipped, [onlyInput]);
    // Input is 4 (the override), output 10 (shipped), cache read 0.5 (shipped): 1 M input + 1 M output = 14.
    const cost = priceRecord(table, 'anthropic', 'm', tokens({ input: 1_000_000, output: 1_000_000 }), 'base');
    expect(cost?.costUsd).toBeCloseTo(14);
  });

  it('a token type with no price anywhere is unpriced, never 0', () => {
    const table = tableWithOverrides(shipped, [{ provider: 'cursor', model: 'x', input: 1, cacheWrite5m: null, cacheWrite1h: null, cacheRead: null, output: null }]);
    expect(priceRecord(table, 'cursor', 'x', tokens({ input: 1000 }), 'base')?.costUsd).toBeCloseTo(0.001);
    expect(priceRecord(table, 'cursor', 'x', tokens({ input: 1000, output: 5 }), 'base')).toBeNull();
    // No tokens of the unpriced type: the record is still priced.
    expect(priceRecord(table, 'cursor', 'x', tokens({ input: 1000, output: 0 }), 'base')).not.toBeNull();
  });
});
