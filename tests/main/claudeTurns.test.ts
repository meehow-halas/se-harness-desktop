import { describe, expect, it } from 'vitest';
import { CLOSE_AFTER_STOP_MS, ClaudeTurnTracker, type TurnPorts } from '../../src/main/usage/claudeTurns';
import type { UsageRecord } from '../../src/main/usage/usageStore';

// Fake timers: `advance` runs the timers that are due.
function harness() {
  const stored: UsageRecord[] = [];
  let now = 0;
  let next = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const ports: TurnPorts = {
    lookup: (id) => (id === 's1' ? { projectId: 'p', projectName: 'P', workspaceId: 'w', workspaceName: 'W', sessionId: 's1', sessionName: 'Claude 1', mode: 'standard' } : null),
    store: { insert: (r) => void stored.push(r) },
    now: () => new Date(now),
    setTimer: (fn, ms) => {
      const h = next++;
      timers.set(h, { at: now + ms, fn });
      return h;
    },
    clearTimer: (h) => void timers.delete(h as number),
  };
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      now = due[1].at;
      timers.delete(due[0]);
      due[1].fn();
    }
    now = end;
  };
  return { tracker: new ClaudeTurnTracker(ports), stored, advance, timerCount: () => timers.size };
}

const snap = (cost: number, input: number, output: number) => ({
  session_id: 's1',
  model: { id: 'claude-sonnet-5-5' },
  cost: { total_cost_usd: cost },
  context_window: { total_input_tokens: input, total_output_tokens: output },
});

describe('Claude turn records (013)', () => {
  it('a snapshot after Stop, within 2 s, is included in the turn', () => {
    const h = harness();
    h.tracker.onStatusline('s1', snap(0.5, 1000, 100));
    h.tracker.onPromptSubmit('s1');
    h.tracker.onStatusline('s1', snap(0.6, 2000, 150));
    h.tracker.onStop('s1');
    h.advance(1500);
    h.tracker.onStatusline('s1', snap(0.75, 3000, 400));
    expect(h.stored).toHaveLength(1);
    expect(h.stored[0]).toMatchObject({ inputTokens: 2000, outputTokens: 300, costUsdEquiv: 0.25 });
  });

  it('without a late snapshot, the turn closes 2 s after Stop on the last snapshot', () => {
    const h = harness();
    h.tracker.onStatusline('s1', snap(0.5, 1000, 100));
    h.tracker.onPromptSubmit('s1');
    h.tracker.onStatusline('s1', snap(0.9, 4000, 500));
    h.tracker.onStop('s1');
    h.advance(CLOSE_AFTER_STOP_MS - 1);
    expect(h.stored).toHaveLength(0);
    h.advance(1);
    expect(h.stored).toHaveLength(1);
    expect(h.stored[0]).toMatchObject({ inputTokens: 3000, costUsdEquiv: 0.4 });
    expect(h.timerCount()).toBe(0);
  });

  it('one record per turn: a second Stop or a later snapshot does not add another', () => {
    const h = harness();
    h.tracker.onStatusline('s1', snap(0, 0, 0));
    h.tracker.onPromptSubmit('s1');
    h.tracker.onStatusline('s1', snap(0.1, 100, 10));
    h.tracker.onStop('s1');
    h.tracker.onStop('s1');
    h.advance(CLOSE_AFTER_STOP_MS);
    h.tracker.onStatusline('s1', snap(0.2, 200, 20));
    h.advance(CLOSE_AFTER_STOP_MS);
    expect(h.stored).toHaveLength(1);
  });

  it('the next turn starts from the snapshot the previous one ended on', () => {
    const h = harness();
    h.tracker.onStatusline('s1', snap(0, 0, 0));
    h.tracker.onPromptSubmit('s1');
    h.tracker.onStatusline('s1', snap(0.1, 100, 10));
    h.tracker.onStop('s1');
    h.advance(CLOSE_AFTER_STOP_MS);
    h.tracker.onPromptSubmit('s1');
    h.tracker.onStatusline('s1', snap(0.3, 400, 30));
    h.tracker.onStop('s1');
    h.advance(CLOSE_AFTER_STOP_MS);
    expect(h.stored.map((r) => r.inputTokens)).toEqual([100, 300]);
    expect(h.stored.map((r) => r.costUsdEquiv)).toEqual([0.1, expect.closeTo(0.2, 10)]);
  });

  it('a session with no statusline snapshot at all writes nothing', () => {
    const h = harness();
    h.tracker.onPromptSubmit('s1');
    h.tracker.onStop('s1');
    h.advance(CLOSE_AFTER_STOP_MS);
    expect(h.stored).toEqual([]);
  });

  it('a first turn whose snapshot comes after the 2 s window is still recorded, from zero', () => {
    const h = harness();
    h.tracker.onPromptSubmit('s1');
    h.tracker.onStop('s1');
    h.advance(CLOSE_AFTER_STOP_MS);
    expect(h.stored).toEqual([]);
    h.tracker.onStatusline('s1', snap(0.25, 40, 7));
    expect(h.stored).toHaveLength(1);
    expect(h.stored[0]).toMatchObject({ sessionId: 's1', inputTokens: 40, outputTokens: 7 });
  });

  it('an unknown session writes nothing', () => {
    const h = harness();
    h.tracker.onStatusline('other', { ...snap(0, 0, 0), session_id: 'other' });
    h.tracker.onPromptSubmit('other');
    h.tracker.onStatusline('other', { ...snap(0.1, 10, 1), session_id: 'other' });
    h.tracker.onStop('other');
    h.advance(CLOSE_AFTER_STOP_MS);
    expect(h.stored).toEqual([]);
  });
});
