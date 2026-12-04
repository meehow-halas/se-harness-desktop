import { describe, expect, it, vi } from 'vitest';
import { endAllSessions, quitPlan } from '../../src/main/lifecycle/quit';

describe('quit with live sessions (007)', () => {
  it('asks when sessions are live, the window is open and the user has not chosen yet', () => {
    expect(quitPlan(2, false, true)).toBe('ask');
  });

  it('quits at once with no live session', () => {
    expect(quitPlan(0, false, true)).toBe('quit');
  });

  it('quits once the user has chosen', () => {
    expect(quitPlan(2, true, true)).toBe('quit');
  });

  it('quits without a window, since nothing can be asked (sessions stay in tmux)', () => {
    expect(quitPlan(2, false, false)).toBe('quit');
  });
});

describe('End all sessions (007)', () => {
  it('ends every live session in order and reports success', async () => {
    const end = vi.fn(async () => undefined);
    const result = await endAllSessions(['a', 'b', 'c'], end);
    expect(end.mock.calls.map((c) => c[0])).toEqual(['a', 'b', 'c']);
    expect(result).toEqual({ ok: true });
  });

  it('keeps going after a failure and reports how many did not end, with the first reason', async () => {
    const end = vi.fn(async (id: string) => {
      if (id === 'b') throw new Error('tmux did not answer');
      if (id === 'd') throw new Error('second failure');
    });
    const result = await endAllSessions(['a', 'b', 'c', 'd'], end);
    expect(end).toHaveBeenCalledTimes(4);
    expect(result).toEqual({ ok: false, failed: 2, total: 4, reason: 'tmux did not answer' });
  });

  it('with no live sessions it succeeds without ending anything', async () => {
    const end = vi.fn(async () => undefined);
    expect(await endAllSessions([], end)).toEqual({ ok: true });
    expect(end).not.toHaveBeenCalled();
  });
});
