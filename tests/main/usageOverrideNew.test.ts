import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePriceTable, priceRecord } from '../../src/main/usage/pricing';
import { recordCursorStop } from '../../src/main/usage/recorder';
import { tableWithOverrides, type PriceOverride } from '../../src/main/usage/overrides';

const shipped = parsePriceTable(readFileSync(join(__dirname, '../../resources/pricing/2026-11-30.json'), 'utf8'));
const override: PriceOverride = { provider: 'unknown', model: 'composer-2.5', input: 3, cacheWrite5m: 3, cacheWrite1h: 3, cacheRead: 0.3, output: 30 };

describe('overrides apply to new records (013 Q5)', () => {
  it('a new Cursor record for an overridden model is priced with the override, not as unpriced', () => {
    const stored: Array<{ costUsdEquiv: number | null; priceVersion: string | null }> = [];
    const current = tableWithOverrides(shipped, [override]);
    recordCursorStop(
      {
        store: { insert: (r) => void stored.push(r) },
        table: () => current,
        lookup: () => ({ sessionId: 's', sessionName: 'S', workspaceId: 'w', workspaceName: 'W', projectId: 'p', projectName: 'P', configModel: null, mode: 'standard' }),
        now: () => new Date(0),
        log: () => undefined,
      },
      's',
      { model: 'composer-2.5', input_tokens: 1_000_000, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0 },
    );
    expect(stored[0].costUsdEquiv).toBeCloseTo(3, 10);
  });

  it('a record without an override stays unpriced until one is saved', () => {
    expect(priceRecord(shipped, 'unknown', 'composer-2.5', { input: 1, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheWriteUnknown: 0 }, 'base')).toBeNull();
  });

  it('an unknown tier (null) prices at the base row and is an estimate', () => {
    const priced = priceRecord(shipped, 'anthropic', 'claude-haiku-5-5', { input: 1_000_000, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheWriteUnknown: 0 }, null);
    expect(priced).toEqual({ costUsd: 0.1, estimated: true });
  });
});
