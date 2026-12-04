import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  contextTierOf,
  estimateTokens,
  parsePriceTable,
  priceRecord,
  type UsageTokens,
} from '../../src/main/usage/pricing';

const table = parsePriceTable(readFileSync(join(__dirname, '../../resources/pricing/2026-11-30.json'), 'utf8'));

const zero: UsageTokens = { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheWriteUnknown: 0 };

describe('shipped price table (013 Q11)', () => {
  it('loads every listed model id as its own row and keeps the version', () => {
    expect(table.version).toBe('2026-11-30');
    expect(table.rows.some((r) => r.model === 'claude-opus-4-6' && r.provider === 'anthropic')).toBe(true);
    expect(table.rows.some((r) => r.model === 'claude-haiku-5-5' && r.contextTier === 'over_100k')).toBe(true);
  });

  it('a model not in the table has no price (null, never zero)', () => {
    expect(priceRecord(table, 'anthropic', 'claude-unknown-9', { ...zero, input: 1000 }, 'base')).toBeNull();
    expect(priceRecord(table, 'unknown', 'claude-opus-5-5', { ...zero, input: 1000 }, 'base')).toBeNull();
  });

  it('rejects a malformed table', () => {
    expect(() => parsePriceTable('{"version":"x","rows":[{"provider":"anthropic","models":["m"],"context_tier":"weird"}]}')).toThrow();
  });
});

describe('record cost = Σ tokens × price / 1,000,000 (013)', () => {
  it('prices every token type at its own row', () => {
    // Sonnet 5.5: input 2, cache write 5m 2.5, cache write 1h 4, cache read 0.1, output 10 USD per MTok.
    const tokens: UsageTokens = { input: 1_000_000, output: 1_000_000, cacheRead: 1_000_000, cacheWrite5m: 1_000_000, cacheWrite1h: 1_000_000, cacheWriteUnknown: 0 };
    const cost = priceRecord(table, 'anthropic', 'claude-sonnet-5-5', tokens, 'base');
    expect(cost).toEqual({ costUsd: 2 + 10 + 0.1 + 2.5 + 4, estimated: false });
  });

  it('cache_write_unknown is priced at the 5-minute price and marks the record as an estimate', () => {
    const tokens: UsageTokens = { ...zero, cacheWriteUnknown: 2_000_000 };
    expect(priceRecord(table, 'anthropic', 'claude-sonnet-5-5', tokens, 'base')).toEqual({ costUsd: 5, estimated: true });
  });

  it('changing the 1-hour price does not change a record that has only unknown-TTL cache writes', () => {
    const sonnet = table.rows.find((r) => r.model === 'claude-sonnet-5-5' && r.contextTier === 'base');
    if (!sonnet) throw new Error('sonnet row missing');
    const changed = { ...table, rows: table.rows.map((r) => (r === sonnet ? { ...r, cacheWrite1h: 999 } : r)) };
    const tokens: UsageTokens = { ...zero, cacheWriteUnknown: 1_000_000 };
    expect(priceRecord(changed, 'anthropic', 'claude-sonnet-5-5', tokens, 'base')?.costUsd).toBe(2.5);
  });
});

describe('Haiku 5.5 tier boundary at 100,000 prompt tokens (013 Q11)', () => {
  it('a prompt of exactly 100,000 tokens is base; 100,001 is over_100k', () => {
    expect(contextTierOf('claude-haiku-5-5', 100_000)).toBe('base');
    expect(contextTierOf('claude-haiku-5-5', 100_001)).toBe('over_100k');
  });

  it('the over_100k row prices all tokens of the request', () => {
    const tokens: UsageTokens = { ...zero, input: 1_000_000 };
    expect(priceRecord(table, 'anthropic', 'claude-haiku-5-5', tokens, 'base')?.costUsd).toBe(0.1);
    expect(priceRecord(table, 'anthropic', 'claude-haiku-5-5', tokens, 'over_100k')?.costUsd).toBe(0.5);
  });

  it('other models have no threshold: an Opus 4.6 prompt over 200,000 tokens stays base', () => {
    expect(contextTierOf('claude-opus-4-6', 250_000)).toBe('base');
  });

  it('a tier with no row falls back to base', () => {
    const tokens: UsageTokens = { ...zero, input: 1_000_000 };
    expect(priceRecord(table, 'anthropic', 'claude-opus-4-6', tokens, 'over_100k')?.costUsd).toBe(5);
  });
});

describe('estimate for harnesses that report no usage (013)', () => {
  it('stripped characters divided by 4, rounded down', () => {
    expect(estimateTokens(400)).toBe(100);
    expect(estimateTokens(403)).toBe(100);
    expect(estimateTokens(0)).toBe(0);
  });
});
