import { describe, expect, it } from 'vitest';
import { type Notice, Notifier, NOTIFY_WINDOW_MS, type NotifierPorts } from '../../src/main/notify/notifier';
import type { SessionStatus } from '../../src/main/status/adapters';
import { POSSIBLE_WAITING_ANNOTATION } from '../../src/main/status/store';

function setup(options: { visible?: string[]; off?: string[]; children?: string[]; gone?: string[] } = {}) {
  const visible = new Set(options.visible ?? []);
  const delivered: Notice[] = [];
  const timers: { fn: () => void; ms: number; cleared: boolean }[] = [];
  const ports: NotifierPorts = {
    enabled: (status) => !(options.off ?? []).includes(status),
    isVisible: (id) => visible.has(id),
    isChild: (id) => (options.children ?? []).includes(id),
    describe: (id) => ((options.gone ?? []).includes(id) ? null : { name: `name-${id}`, project: 'Pro', workspace: 'Work' }),
    deliver: (n) => delivered.push(n),
    setTimer: (fn, ms) => {
      timers.push({ fn, ms, cleared: false });
      return timers.length - 1;
    },
    clearTimer: (h) => {
      timers[h as number].cleared = true;
    },
  };
  const notifier = new Notifier(ports);
  const set = (id: string, status: SessionStatus, annotation: string | null = null) =>
    notifier.onChange({ sessionId: id, status, at: 0, annotation });
  const flush = () => {
    for (const t of timers.splice(0)) if (!t.cleared) t.fn();
  };
  return { notifier, set, flush, delivered, timers, visible };
}

const titles = (n: Notice[]) => n.map((x) => x.title);

describe('when a notification fires (012)', () => {
  it('raises one for a hidden session going to needs input, and none for the visible one', () => {
    const t = setup({ visible: ['seen'] });
    for (const id of ['hidden', 'seen']) {
      t.set(id, 'working');
      t.set(id, 'needs_input');
    }
    expect(t.timers[0].ms).toBe(NOTIFY_WINDOW_MS);
    t.flush();
    expect(t.delivered).toEqual([{ title: 'name-hidden needs input', body: 'Pro › Work', sessionId: 'hidden' }]);
  });

  it('says nothing when the session was opened while the notice waited', () => {
    const t = setup();
    t.set('s', 'working');
    t.set('s', 'error');
    t.visible.add('s');
    t.flush();
    expect(t.delivered).toEqual([]);
  });

  it('turning Idle off keeps needs input and error', () => {
    const t = setup({ off: ['idle'] });
    t.set('a', 'working');
    t.set('a', 'idle');
    t.set('b', 'needs_input');
    t.set('c', 'error');
    t.flush();
    expect(titles(t.delivered)).toEqual(['name-b needs input', 'name-c has an error']);
  });

  it('a child session raises no Idle notification but does for needs input', () => {
    const t = setup({ children: ['child'] });
    t.set('child', 'working');
    t.set('child', 'idle');
    t.set('child', 'needs_input');
    t.flush();
    expect(titles(t.delivered)).toEqual(['name-child needs input']);
  });

  it('after a restart, unknown → idle is silent; unknown → needs input and error are not', () => {
    const t = setup();
    for (const id of ['i', 'n', 'e']) t.set(id, 'unknown');
    t.set('i', 'idle');
    t.set('n', 'needs_input');
    t.set('e', 'error');
    t.flush();
    expect(titles(t.delivered)).toEqual(['name-n needs input', 'name-e has an error']);
  });

  it('notifies once per stay in a status, also when only the annotation changes', () => {
    const t = setup();
    t.set('s', 'working');
    t.set('s', 'idle');
    t.set('s', 'idle', 'may be out of date');
    t.flush();
    t.set('s', 'idle');
    t.flush();
    expect(titles(t.delivered)).toEqual(['name-s is idle']);
    t.set('s', 'working');
    t.set('s', 'idle', 'may be out of date');
    t.flush();
    expect(t.delivered[1].body).toBe('Ready for your next prompt. Pro › Work');
  });

  it('does not notify "maybe needs input", but does when it becomes definite, once', () => {
    const t = setup();
    t.set('s', 'working');
    t.set('s', 'needs_input', POSSIBLE_WAITING_ANNOTATION);
    t.flush();
    expect(t.delivered).toEqual([]);
    t.set('s', 'needs_input');
    t.set('s', 'needs_input', POSSIBLE_WAITING_ANNOTATION);
    t.set('s', 'needs_input');
    t.flush();
    expect(titles(t.delivered)).toEqual(['name-s needs input']);
  });

  it('keeps three transitions apart and collapses four into one that opens the canvas', () => {
    const three = setup();
    for (const id of ['a', 'b', 'c']) three.set(id, 'error');
    three.flush();
    expect(three.delivered).toHaveLength(3);

    const four = setup();
    for (const id of ['a', 'b', 'c', 'd']) four.set(id, 'error');
    four.flush();
    expect(four.delivered).toEqual([{ title: '4 sessions need you', body: 'Open the app to see them.', sessionId: null }]);
  });

  it('does not count suppressed transitions or a deleted session towards the burst', () => {
    const t = setup({ visible: ['d'], gone: ['e'] });
    for (const id of ['a', 'b', 'c', 'd', 'e']) t.set(id, 'error');
    t.flush();
    expect(t.delivered).toHaveLength(3);
  });

  it('delivers nothing after dispose', () => {
    const t = setup();
    t.set('s', 'error');
    t.notifier.dispose();
    t.flush();
    expect(t.delivered).toEqual([]);
  });
});
