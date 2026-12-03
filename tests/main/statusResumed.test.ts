import { describe, expect, it } from 'vitest';
import { StatusMonitor } from '../../src/main/status/monitor';
import { SessionStatusStore } from '../../src/main/status/store';

// A session that survived an app restart: the monitor must track its hooks again, without the trust check.

function monitorWith() {
  let now = 0;
  let handle = 1;
  const timers = new Map<number, () => void>();
  const store = new SessionStatusStore(() => undefined, () => now);
  const monitor = new StatusMonitor({
    store,
    tmuxName: (id) => `seh-${id}`,
    paneText: async () => null,
    windowActivity: async () => null,
    trust: { claude: { patterns: [/Quick safety check/], afterMs: 10_000 } },
    setTimer: (fn) => {
      timers.set(handle, fn);
      return handle++;
    },
    clearTimer: (h) => {
      timers.delete(h as number);
    },
  });
  return { monitor, store, timers };
}

describe('resumed sessions after an app restart (016)', () => {
  it('a hook event for a session that was never tracked changes nothing (the bug)', () => {
    const { monitor, store } = monitorWith();
    monitor.onHook('s1', 'claude-code', 'Stop', {});
    expect(store.get('s1')).toBeNull();
  });

  it('a resumed session is unknown until its next hook event, which then sets the status', () => {
    const { monitor, store } = monitorWith();
    monitor.resumed('s1', 'claude-code', null);
    expect(store.get('s1')?.status).toBe('unknown');
    monitor.onHook('s1', 'claude-code', 'Stop', {});
    expect(store.get('s1')?.status).toBe('idle');
  });

  it('a resumed session starts no trust check', () => {
    const { monitor, timers } = monitorWith();
    monitor.resumed('s1', 'claude-code', null);
    expect(timers.size).toBe(0);
  });

  it('a resumed session declined for Cursor status tracking stays off', () => {
    const { monitor, store } = monitorWith();
    monitor.resumed('s1', 'cursor-agent', null, { off: true });
    expect(store.get('s1')?.status).toBe('off');
  });
});
