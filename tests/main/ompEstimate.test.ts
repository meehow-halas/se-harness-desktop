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
    const record = estimator.onAgentEnd('s1');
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
    expect(estimator.onAgentEnd('s1')).toBeNull();
  });

  it('a turn with no text at all writes nothing', () => {
    const { estimator, stored } = setup();
    estimator.onAgentStart('s1');
    expect(estimator.onAgentEnd('s1')).toBeNull();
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
    expect(estimator.onAgentEnd('s1')).toMatchObject({ provider: 'unknown' });
  });
});
