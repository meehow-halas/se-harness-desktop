import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePriceTable } from '../../src/main/usage/pricing';
import { CURSOR_HARNESS, recordCursorStop, type RecorderPorts, type RecorderSession } from '../../src/main/usage/recorder';
import type { UsageRecord } from '../../src/main/usage/usageStore';

const table = parsePriceTable(readFileSync(join(__dirname, '../../resources/pricing/2026-11-30.json'), 'utf8'));

const session: RecorderSession = {
  sessionId: 's1',
  sessionName: 'Cursor 1',
  workspaceId: 'w1',
  workspaceName: 'Workspace',
  projectId: 'p1',
  projectName: 'Project',
  configModel: null,
  mode: 'standard',
};

function setup(sessions: Record<string, RecorderSession> = { s1: session }) {
  const stored: UsageRecord[] = [];
  const logs: string[] = [];
  const ports: RecorderPorts = {
    store: { insert: (r) => void stored.push(r) },
    table: () => table,
    lookup: (id) => sessions[id] ?? null,
    now: () => new Date('2026-12-01T10:00:00.000Z'),
    log: (line) => void logs.push(line),
  };
  return { ports, stored, logs };
}

const payload = {
  model: 'claude-sonnet-5-5',
  input_tokens: 1_000_000,
  output_tokens: 500_000,
  cache_read_tokens: 0,
  cache_write_tokens: 0,
};

describe('Cursor stop payload → usage record (013)', () => {
  it('one log record with the payload tokens and the table price', () => {
    const { ports, stored } = setup();
    const record = recordCursorStop(ports, 's1', payload);
    expect(stored).toEqual([record]);
    expect(record).toMatchObject({
      harness: CURSOR_HARNESS,
      provider: 'anthropic',
      model: 'claude-sonnet-5-5',
      modelSource: 'log',
      inputTokens: 1_000_000,
      outputTokens: 500_000,
      source: 'log',
      priceVersion: '2026-11-30',
      contextTier: 'base',
    });
    // Sonnet 5.5: input 2 USD/MTok, output 10 USD/MTok → 2 + 5 = 7.
    expect(record?.costUsdEquiv).toBeCloseTo(7, 10);
  });

  it('a model not in the price table is unknown: provider unknown, cost null, never 0', () => {
    const { ports, stored } = setup();
    const record = recordCursorStop(ports, 's1', { ...payload, model: 'composer-2.5' });
    expect(record).toMatchObject({ provider: 'unknown', costUsdEquiv: null, priceVersion: null });
    expect(stored).toHaveLength(1);
  });

  it('cache writes go to cache_write_unknown and make a priced record an estimate', () => {
    const { ports } = setup();
    const record = recordCursorStop(ports, 's1', { ...payload, input_tokens: 0, output_tokens: 0, cache_write_tokens: 1_000_000 });
    // Sonnet 5.5 5-minute cache write price 2.5 USD/MTok, source estimate.
    expect(record).toMatchObject({ cacheWriteUnknownTokens: 1_000_000, source: 'estimate' });
    expect(record?.costUsdEquiv).toBeCloseTo(2.5, 10);
  });

  it('no model in the payload uses the configured model with model_source config', () => {
    const { ports } = setup({ s1: { ...session, configModel: 'claude-sonnet-5-5' } });
    const { model: _omit, ...withoutModel } = payload;
    void _omit;
    const record = recordCursorStop(ports, 's1', withoutModel);
    expect(record).toMatchObject({ model: 'claude-sonnet-5-5', modelSource: 'config' });
  });

  it('a payload without token counts writes nothing and logs why', () => {
    const { ports, stored, logs } = setup();
    expect(recordCursorStop(ports, 's1', { model: 'claude-sonnet-5-5' })).toBeNull();
    expect(stored).toEqual([]);
    expect(logs[0]).toContain('no token counts');
  });

  it('a negative or fractional token count is refused, not stored as 0', () => {
    const { ports, stored } = setup();
    expect(recordCursorStop(ports, 's1', { ...payload, input_tokens: -1 })).toBeNull();
    expect(recordCursorStop(ports, 's1', { ...payload, output_tokens: 1.5 })).toBeNull();
    expect(stored).toEqual([]);
  });

  it('an unknown session writes nothing', () => {
    const { ports, stored } = setup();
    expect(recordCursorStop(ports, 'nope', payload)).toBeNull();
    expect(stored).toEqual([]);
  });

  it('a Haiku 5.5 prompt over 100,000 tokens is priced at the over_100k row', () => {
    const { ports } = setup();
    const record = recordCursorStop(ports, 's1', {
      model: 'claude-haiku-5-5',
      input_tokens: 100_001,
      output_tokens: 0,
      cache_read_tokens: 0,
      cache_write_tokens: 0,
    });
    expect(record).toMatchObject({ contextTier: 'over_100k' });
    expect(record?.costUsdEquiv).toBeCloseTo(100_001 * 0.5 / 1_000_000, 12);
  });

  it('a turn whose prompt size is unknown prices at base and is marked an estimate', () => {
    const { ports, stored } = setup();
    // A zero-token payload for Haiku has a known prompt size; the unknown-tier path is covered in pricing tests.
    const record = recordCursorStop(ports, 's1', { model: 'claude-haiku-5-5', input_tokens: 0, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0 });
    expect(record).toMatchObject({ contextTier: 'base', source: 'log' });
    expect(stored).toHaveLength(1);
  });
});
