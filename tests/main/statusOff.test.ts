import { describe, expect, it } from 'vitest';
import { aggregate, rankOf } from '../../src/main/status/aggregate';
import { StatusMonitor } from '../../src/main/status/monitor';
import { SessionStatusStore, type StatusChange } from '../../src/main/status/store';

// Status off (010 D5/D9, 011 D12): a Cursor session in a folder where the user declined the hooks has no hook events,
// so it is `off` from the start: no timers, no monitor state, and it ranks and counts as unknown.
function monitorWithTimers() {
  const published: StatusChange[] = [];
  const store = new SessionStatusStore((c) => published.push(c), () => 0);
  let timersSet = 0;
  const monitor = new StatusMonitor({
    store,
    tmuxName: (id) => `seh-${id}`,
    paneText: async () => null,
    windowActivity: async () => null,
    trust: {},
    cursor: null,
    setTimer: () => {
      timersSet += 1;
      return timersSet;
    },
    clearTimer: () => undefined,
  });
  return { monitor, store, timers: () => timersSet };
}

describe('Status off for a declined Cursor folder', () => {
  it('starts a declined cursor-agent session as off, with no timers', () => {
    const { monitor, store, timers } = monitorWithTimers();
    monitor.started('s1', 'cursor-agent', null, { off: true });
    expect(store.get('s1')?.status).toBe('off');
    expect(timers()).toBe(0);
  });

  it('ignores hook events for an off session', () => {
    const { monitor, store } = monitorWithTimers();
    monitor.started('s1', 'cursor-agent', null, { off: true });
    monitor.onHook('s1', 'cursor-agent', 'stop', {});
    monitor.onHook('s1', 'cursor-agent', 'beforeSubmitPrompt', {});
    expect(store.get('s1')?.status).toBe('off');
  });

  it('starts a tracked cursor-agent session as starting when not declined', () => {
    const { monitor, store } = monitorWithTimers();
    monitor.started('s2', 'cursor-agent', null, { off: false });
    expect(store.get('s2')?.status).toBe('starting');
  });

  it('ranks off exactly as unknown and counts it in the unknown counter', () => {
    expect(rankOf({ status: 'off', unread: false })).toBe(rankOf({ status: 'unknown', unread: false }));
    const withOff = aggregate([{ status: 'off', unread: false }, { status: 'working', unread: false }]);
    const withUnknown = aggregate([{ status: 'unknown', unread: false }, { status: 'working', unread: false }]);
    expect(withOff.top).toBe('working');
    expect(withOff.summary).toBe(withUnknown.summary);
  });
});
