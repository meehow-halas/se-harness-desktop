import { describe, expect, it } from 'vitest';
import { parsePriceTable } from '../../src/main/usage/pricing';
import { charsToTokens, OmpTurnEstimator, stripAnsi, type OmpSessionInfo } from '../../src/main/usage/ompEstimate';
import type { UsageRecord } from '../../src/main/usage/usageStore';

const table = parsePriceTable(JSON.stringify({ version: '2026-11-30', rows: [] }));

const info: OmpSessionInfo = {
  sessionId: 's1',
  sessionName: 'omp 1',
  workspaceId: 'w1',
  workspaceName: 'W',
  projectId: 'p1',
  projectName: 'P',
  provider: 'openrouter',
  configModel: 'some/model',
  mode: 'standard',
};

function setup() {
  const stored: UsageRecord[] = [];
  const estimator = new OmpTurnEstimator({
    lookup: (id) => (id === 's1' ? info : null),
    table: () => table,
    store: { insert: (r) => void stored.push(r) },
    now: () => new Date('2026-12-01T10:00:00.000Z'),
  });
  return { estimator, stored };
}

describe('omp estimate (013)', () => {
  it('removes ANSI sequences before counting', () => {
    expect(stripAnsi('\u001b[31mred\u001b[0m text')).toBe('red text');
    expect(stripAnsi('\u001b]0;title\u0007plain')).toBe('plain');
    expect(stripAnsi('no escapes')).toBe('no escapes');
  });

  it('tokens are characters divided by 4, rounded down', () => {
    expect(charsToTokens(400)).toBe(100);
    expect(charsToTokens(403)).toBe(100);
    expect(charsToTokens(3)).toBe(0);
  });

  it('one estimate record per turn with the stripped character counts', () => {
    const { estimator, stored } = setup();
    estimator.onAgentStart('s1');
    estimator.onInput('s1', 'hello world!!!!'); // 15 chars → 3
    estimator.onOutput('s1', '\u001b[32m' + 'x'.repeat(40) + '\u001b[0m'); // 40 printed chars → 10
    const [record] = estimator.onAgentEnd('s1');
    expect(stored).toEqual([record]);
    expect(record).toMatchObject({
      harness: 'omp',
      provider: 'openrouter',
      model: 'some/model',
      modelSource: 'config',
      inputTokens: 3,
      outputTokens: 10,
      source: 'estimate',
      costUsdEquiv: null,
      priceVersion: null,
    });
  });

  it('text outside a turn is not counted', () => {
    const { estimator } = setup();
    estimator.onOutput('s1', 'x'.repeat(100));
    estimator.onAgentStart('s1');
    estimator.onAgentEnd('s1');
    estimator.onOutput('s1', 'y'.repeat(100));
    expect(estimator.onAgentEnd('s1')).toEqual([]);
  });

  it('a turn with no text at all writes nothing', () => {
    const { estimator, stored } = setup();
    estimator.onAgentStart('s1');
    expect(estimator.onAgentEnd('s1')).toEqual([]);
    expect(stored).toEqual([]);
  });

  it('a session without a profile provider is recorded as unknown', () => {
    const stored: UsageRecord[] = [];
    const estimator = new OmpTurnEstimator({
      lookup: () => ({ ...info, provider: null }),
      table: () => table,
      store: { insert: (r) => void stored.push(r) },
      now: () => new Date(0),
    });
    estimator.onAgentStart('s1');
    estimator.onOutput('s1', 'abcdefgh');
    expect(estimator.onAgentEnd('s1')).toMatchObject([{ provider: 'unknown' }]);
  });
});

describe('omp reported usage (013)', () => {
  const priced = parsePriceTable(
    JSON.stringify({
      version: '2026-11-30',
      rows: [{ provider: 'anthropic', models: ['claude-x'], context_tier: 'base', input: 1, cache_write_5m: 2, cache_write_1h: 4, cache_read: 1, output: 10 }],
    }),
  );
  const response = { model: 'claude-x', provider: 'anthropic', input: 4, output: 50, cacheRead: 8440, cacheWrite: 5576, cacheWrite1h: 5576, costUsd: 0.001225 };

  function run(payload: unknown) {
    const stored: UsageRecord[] = [];
    const estimator = new OmpTurnEstimator({
      lookup: () => info,
      table: () => priced,
      store: { insert: (r) => void stored.push(r) },
      now: () => new Date('2026-12-01T10:00:00.000Z'),
    });
    // No agent_start and no terminal text: a session that is not on screen.
    estimator.onAgentEnd('s1', payload);
    return stored;
  }

  it('one log record per response with omp’s tokens, model, provider and cost', () => {
    const stored = run({ usage: [response, { ...response, output: 3, costUsd: 0.5 }] });
    expect(stored).toHaveLength(2);
    expect(stored[0]).toMatchObject({
      harness: 'omp', provider: 'anthropic', model: 'claude-x', modelSource: 'log', source: 'log',
      inputTokens: 4, outputTokens: 50, cacheReadTokens: 8440, cacheWrite1hTokens: 5576, cacheWrite5mTokens: 0,
      cacheWriteUnknownTokens: 0, costUsdEquiv: 0.001225, priceVersion: 'reported by harness',
    });
    expect(stored[1]).toMatchObject({ outputTokens: 3, costUsdEquiv: 0.5 });
  });

  it('without a cost from omp it prices from the table; unsplit cache writes make it an estimate', () => {
    const [r] = run({ usage: [{ ...response, input: 1000, output: 100, cacheRead: 0, cacheWrite: 500, cacheWrite1h: undefined, costUsd: 0 }] });
    expect(r).toMatchObject({ cacheWriteUnknownTokens: 500, source: 'estimate', priceVersion: '2026-11-30' });
    expect(r?.costUsdEquiv).toBeCloseTo((1000 * 1 + 100 * 10 + 500 * 2) / 1_000_000, 12);
  });

  it('a model nobody prices stays unpriced, never 0', () => {
    const [r] = run({ usage: [{ ...response, model: 'other', costUsd: 0 }] });
    expect(r).toMatchObject({ costUsdEquiv: null, priceVersion: null, source: 'log' });
  });

  it('records a subagent’s usage without closing the session’s open turn', () => {
    const { estimator, stored } = setup();
    estimator.onAgentStart('s1');
    estimator.onInput('s1', 'abcdefgh');
    estimator.onSubagentUsage('s1', { usage: [response] });
    expect(stored).toMatchObject([{ source: 'log', outputTokens: 50 }]);
    // The turn is still open: without usage from the hook it is estimated as before.
    expect(estimator.onAgentEnd('s1')).toMatchObject([{ source: 'estimate', inputTokens: 2 }]);
  });

  it('writes nothing for an empty list or a response without tokens', () => {
    expect(run({ usage: [] })).toEqual([]);
    expect(run({ usage: [{ model: 'claude-x', provider: 'anthropic', input: 0, output: 0 }] })).toEqual([]);
  });
});
