import { describe, expect, it } from 'vitest';
import {
  claudeTurnRecord,
  parseStatuslineSnapshot,
  REPORTED_BY_HARNESS,
  turnDelta,
  type ClaudeRecordContext,
} from '../../src/main/usage/claudeStatusline';

// The shape captured from Claude Code 2.1.326 (013 probe), trimmed to the fields the reader uses.
function payload(over: { cost?: number; input?: number; output?: number; model?: string; session?: string } = {}) {
  return {
    session_id: over.session ?? 's-claude',
    model: { id: over.model ?? 'claude-sonnet-5-5', display_name: 'Sonnet 5.5' },
    cost: { total_cost_usd: over.cost ?? 0.5 },
    context_window: {
      total_input_tokens: over.input ?? 1000,
      total_output_tokens: over.output ?? 100,
      context_window_size: 1_000_000,
    },
  };
}

const ctx: ClaudeRecordContext = {
  ts: '2026-12-01T10:00:00.000Z',
  projectId: 'p1',
  projectName: 'Project',
  workspaceId: 'w1',
  workspaceName: 'Workspace',
  sessionId: 's1',
  sessionName: 'Claude 1',
  mode: 'standard',
};

describe('Claude statusline snapshot (013)', () => {
  it('reads the cumulative fields of a captured payload', () => {
    expect(parseStatuslineSnapshot(payload({ cost: 0.0076, input: 37955, output: 4 }))).toEqual({
      sessionId: 's-claude',
      modelId: 'claude-sonnet-5-5',
      costUsd: 0.0076,
      totalInputTokens: 37955,
      totalOutputTokens: 4,
    });
  });

  it('a payload missing any of the counters is refused, not read as zero', () => {
    const noCost = { ...payload(), cost: undefined };
    expect(parseStatuslineSnapshot(noCost)).toBeNull();
    expect(parseStatuslineSnapshot({ ...payload(), model: undefined })).toBeNull();
    expect(parseStatuslineSnapshot(payload({ input: -5 }))).toBeNull();
    expect(parseStatuslineSnapshot(payload({ output: 1.5 }))).toBeNull();
  });
});

describe('turn = difference of two snapshots (013 decision 1)', () => {
  it('input and output are the token deltas; cost is the harness cost delta', () => {
    const before = parseStatuslineSnapshot(payload({ cost: 0.5, input: 1000, output: 100 }));
    const after = parseStatuslineSnapshot(payload({ cost: 0.75, input: 3000, output: 400 }));
    if (!before || !after) throw new Error('fixture');
    expect(turnDelta(before, after)).toEqual({ modelId: 'claude-sonnet-5-5', inputTokens: 2000, outputTokens: 300, costUsd: 0.25 });
  });

  it('a decrease in any counter (reset, other session) gives no turn', () => {
    const before = parseStatuslineSnapshot(payload({ input: 5000 }));
    const after = parseStatuslineSnapshot(payload({ input: 4000 }));
    if (!before || !after) throw new Error('fixture');
    expect(turnDelta(before, after)).toBeNull();
    const other = parseStatuslineSnapshot(payload({ session: 'another', input: 9000 }));
    if (!other) throw new Error('fixture');
    expect(turnDelta(before, other)).toBeNull();
  });
});

describe('record from a turn (013)', () => {
  it('stores the delta as a log record with the cost reported by the harness', () => {
    const before = parseStatuslineSnapshot(payload({ cost: 0.5, input: 1000, output: 100 }));
    const after = parseStatuslineSnapshot(payload({ cost: 0.75, input: 3000, output: 400 }));
    if (!before || !after) throw new Error('fixture');
    const delta = turnDelta(before, after);
    if (!delta) throw new Error('fixture');
    const record = claudeTurnRecord(ctx, delta);
    expect(record).toMatchObject({
      harness: 'claude-code',
      provider: 'anthropic',
      model: 'claude-sonnet-5-5',
      inputTokens: 2000,
      outputTokens: 300,
      cacheReadTokens: 0,
      cacheWriteUnknownTokens: 0,
      source: 'log',
      costUsdEquiv: 0.25,
      priceVersion: REPORTED_BY_HARNESS,
      contextTier: 'base',
    });
  });

  it('a Haiku 5.5 turn whose input exceeds 100,000 tokens gets the over_100k tier', () => {
    const before = parseStatuslineSnapshot(payload({ model: 'claude-haiku-5-5', input: 0, output: 0, cost: 0 }));
    const after = parseStatuslineSnapshot(payload({ model: 'claude-haiku-5-5', input: 100_001, output: 0, cost: 0.1 }));
    if (!before || !after) throw new Error('fixture');
    const delta = turnDelta(before, after);
    if (!delta) throw new Error('fixture');
    expect(claudeTurnRecord(ctx, delta).contextTier).toBe('over_100k');
  });
});
