import { describe, expect, it } from 'vitest';
import { staleById, statusById } from '../../src/renderer/status/snapshot';
import { SessionStatusStore } from '../../src/main/status/store';

describe('held statuses for a window that mounts later (007)', () => {
  it('gives the latest status and stale mark of every session', () => {
    const store = new SessionStatusStore(() => undefined, () => 1);
    store.set('s1', 'working');
    store.set('s1', 'idle', 'may be out of date');
    store.set('s2', 'needs_input');
    expect(statusById(store.all())).toEqual({ s1: 'idle', s2: 'needs_input' });
    expect(staleById(store.all())).toEqual({ s1: true, s2: false });
  });
});
