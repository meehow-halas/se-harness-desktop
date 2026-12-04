import { describe, expect, it } from 'vitest';
import { KeepAwake, type SleepBlocker } from '../../src/main/lifecycle/keepAwake';

// The blocker the app would get from Electron's powerSaveBlocker, kept in memory.
function fakeBlocker(options: { failStart?: boolean } = {}) {
  const started = new Set<number>();
  const starts: string[] = [];
  let next = 1;
  const blocker: SleepBlocker = {
    start(type) {
      if (options.failStart) throw new Error('no power assertion');
      starts.push(type);
      const id = next++;
      started.add(id);
      return id;
    },
    stop(id) {
      started.delete(id);
    },
    isStarted(id) {
      return started.has(id);
    },
  };
  return { blocker, started, starts };
}

describe('keep the system awake while agents are working (007)', () => {
  it('holds no assertion when the setting is off, even while a session works', () => {
    const { blocker, starts } = fakeBlocker();
    const keep = new KeepAwake(blocker);
    keep.update(false, true);
    expect(starts).toEqual([]);
    expect(keep.state()).toBe('off');
  });

  it('holds an app-suspension assertion while the setting is on and a session works', () => {
    const { blocker, starts, started } = fakeBlocker();
    const keep = new KeepAwake(blocker);
    keep.update(true, true);
    expect(starts).toEqual(['prevent-app-suspension']);
    expect(started.size).toBe(1);
    expect(keep.state()).toBe('active');
  });

  it('releases the assertion when no session is working any more', () => {
    const { blocker, started } = fakeBlocker();
    const keep = new KeepAwake(blocker);
    keep.update(true, true);
    keep.update(true, false);
    expect(started.size).toBe(0);
    expect(keep.state()).toBe('idle');
  });

  it('releases the assertion when the setting is turned off while working', () => {
    const { blocker, started } = fakeBlocker();
    const keep = new KeepAwake(blocker);
    keep.update(true, true);
    keep.update(false, true);
    expect(started.size).toBe(0);
    expect(keep.state()).toBe('off');
  });

  it('does not start a second assertion while one is held', () => {
    const { blocker, starts } = fakeBlocker();
    const keep = new KeepAwake(blocker);
    keep.update(true, true);
    keep.update(true, true);
    keep.update(true, true);
    expect(starts).toHaveLength(1);
  });

  it('reports failed when the system refuses the assertion, and recovers when it works again', () => {
    const failing = fakeBlocker({ failStart: true });
    const keep = new KeepAwake(failing.blocker);
    keep.update(true, true);
    expect(keep.state()).toBe('failed');
    keep.update(true, false);
    expect(keep.state()).toBe('idle');
  });
});
