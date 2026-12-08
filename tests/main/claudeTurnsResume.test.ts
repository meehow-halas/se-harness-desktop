import { describe, expect, it } from 'vitest';
import { ClaudeTurnTracker, type TurnPorts } from '../../src/main/usage/claudeTurns';
import type { UsageRecord } from '../../src/main/usage/usageStore';

// 036: after --resume Claude's counters start again at zero. The first resumed turn must count from zero.
function tracker() {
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
  return { tracker: new ClaudeTurnTracker(ports), stored, advance };
}

const snap = (cost: number, input: number, output: number) => ({
  session_id: 's1',
  model: { id: 'claude-sonnet-5-5' },
  cost: { total_cost_usd: cost },
  context_window: { total_input_tokens: input, total_output_tokens: output },
});

// The earlier run ended at 0.9 USD / 4000 in / 500 out; the resumed run's first turn reports 0.2 / 1000 / 80 alone.
function resumedFirstTurn(forget: boolean) {
  const h = tracker();
  h.tracker.onStatusline('s1', snap(0.9, 4000, 500));
  if (forget) h.tracker.forget('s1');
  h.tracker.onPromptSubmit('s1');
  h.tracker.onStatusline('s1', snap(0.2, 1000, 80));
  h.tracker.onStop('s1');
  h.advance(2500);
  return h.stored;
}

describe('Claude turn after resume (036)', () => {
  it('after forget, the first resumed turn counts from zero', () => {
    expect(resumedFirstTurn(true)).toEqual([expect.objectContaining({ inputTokens: 1000, outputTokens: 80, costUsdEquiv: 0.2 })]);
  });

  it('without forget the same turn is dropped, because the counters went below the old baseline', () => {
    expect(resumedFirstTurn(false)).toHaveLength(0);
  });
});
