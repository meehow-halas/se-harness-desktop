import { describe, expect, it } from 'vitest';
import { aggregate, rankOf, type StatusItem } from '../../src/main/status/aggregate';
import { UnreadTracker, type UnreadStore } from '../../src/main/status/unread';

function item(status: StatusItem['status'], extra: Partial<StatusItem> = {}): StatusItem {
  return { status, unread: false, ...extra };
}

function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]));
}

describe('aggregation priority (011)', () => {
  // Most urgent first; each row must rank strictly above the next one.
  const ordered: StatusItem[] = [
    item('needs_input'),
    item('error'),
    item('idle', { unread: true }),
    item('working'),
    item('idle'),
    item('unknown'),
    item('exited'),
  ];

  it('ranks needs_input > error > idle unread > working > idle > unknown > exited', () => {
    for (let i = 0; i < ordered.length - 1; i += 1) {
      expect(rankOf(ordered[i])).toBeGreaterThan(rankOf(ordered[i + 1]));
    }
  });

  it('starting ranks with working', () => {
    expect(rankOf(item('starting'))).toBe(rankOf(item('working')));
  });

  it('the top status does not depend on the order of the children (permutation test)', () => {
    const children = [item('working'), item('needs_input'), item('working')];
    for (const order of permutations(children)) {
      expect(aggregate(order).top).toBe('needs_input');
      expect(aggregate(order).summary).toBe('1 needs input · 2 working');
    }
  });

  it('the top status is the same for every order of a mixed set', () => {
    const children = [item('exited'), item('idle'), item('error'), item('working')];
    for (const order of permutations(children)) {
      expect(aggregate(order).top).toBe('error');
    }
  });

  it('an unread idle outranks a plain working when nothing needs input', () => {
    const children = [item('working'), item('idle', { unread: true })];
    for (const order of permutations(children)) {
      expect(aggregate(order).top).toBe('idle');
      expect(aggregate(order).summary).toBe('1 unread · 1 working');
    }
  });

  it('a needs_input that is only possible waiting gives "maybe needs input" at the top', () => {
    expect(aggregate([item('working'), item('needs_input', { possibleWaiting: true })]).top).toBe('maybe_needs_input');
    expect(
      aggregate([item('needs_input', { possibleWaiting: true }), item('needs_input')]).top,
    ).toBe('needs_input');
  });

  it('attention is needs_input + error + unread idle, and the summary has no zero segments', () => {
    const children = [item('needs_input'), item('error'), item('idle', { unread: true }), item('idle'), item('exited')];
    const result = aggregate(children);
    expect(result.attention).toBe(3);
    expect(result.summary).toBe('1 needs input · 1 error · 1 unread · 1 idle · 1 exited');
  });

  it('starting counts under working and unknown has its own segment', () => {
    expect(aggregate([item('starting'), item('unknown'), item('working')]).summary).toBe('2 working · 1 unknown');
  });

  it('an unread working session shows as an unread count, not as idle, and does not add attention', () => {
    const result = aggregate([item('working', { unread: true })]);
    expect(result.summary).toBe('1 unread · 1 working');
    expect(result.top).toBe('working');
    expect(result.attention).toBe(0);
  });

  it('no children gives no top status and an empty summary', () => {
    expect(aggregate([])).toMatchObject({ top: null, attention: 0, summary: '' });
  });
});

describe('unread marking (011)', () => {
  function memoryStore(initial: string[] = []): { store: UnreadStore; saved: string[][] } {
    let current = new Set(initial);
    const saved: string[][] = [];
    return {
      saved,
      store: {
        load: () => new Set(current),
        save: (ids) => {
          current = new Set(ids);
          saved.push([...ids]);
        },
      },
    };
  }

  it('output or a status change while the session is hidden marks it unread', () => {
    const { store } = memoryStore();
    const tracker = new UnreadTracker(store);
    tracker.noteChange('s1', false);
    expect(tracker.isUnread('s1')).toBe(true);
  });

  it('output in a visible session does not mark it', () => {
    const { store } = memoryStore();
    const tracker = new UnreadTracker(store);
    tracker.noteChange('s1', true);
    expect(tracker.isUnread('s1')).toBe(false);
  });

  it('only becoming Visible clears the mark', () => {
    const { store } = memoryStore();
    const tracker = new UnreadTracker(store);
    tracker.noteChange('s1', false);
    tracker.setVisible('s1', false);
    expect(tracker.isUnread('s1')).toBe(true);
    tracker.setVisible('s1', true);
    expect(tracker.isUnread('s1')).toBe(false);
  });

  it('marks survive a restart: a new tracker on the same store sees them', () => {
    const { store } = memoryStore();
    new UnreadTracker(store).noteChange('s1', false);
    expect(new UnreadTracker(store).isUnread('s1')).toBe(true);
  });

  it('forgetting a session removes its mark and persists that', () => {
    const { store } = memoryStore();
    const tracker = new UnreadTracker(store);
    tracker.noteChange('s1', false);
    tracker.forget('s1');
    expect(new UnreadTracker(store).isUnread('s1')).toBe(false);
  });
});
