import { describe, expect, it, vi } from 'vitest';
import { NotificationDelivery, type SystemNotification } from '../../src/main/notify/delivery';

function setup(supported = true) {
  const handlers: Record<string, (...args: unknown[]) => void> = {};
  const timers: (() => void)[] = [];
  const changed = vi.fn();
  const delivery = new NotificationDelivery({
    supported: () => supported,
    create: () =>
      ({
        on: (event: string, listener: (...args: unknown[]) => void) => {
          handlers[event] = listener;
        },
        show: () => undefined,
      }) as unknown as SystemNotification,
    changed,
    log: () => undefined,
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => undefined,
  });
  return { delivery, handlers, timers, changed };
}

describe('notification delivery (012)', () => {
  it('reports a shown test and runs the click handler', async () => {
    const t = setup();
    const click = vi.fn();
    const result = t.delivery.test(click);
    t.handlers.show();
    expect(await result).toEqual({ ok: true });
    t.handlers.click();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('remembers a refusal until a later notification is shown', async () => {
    const t = setup();
    const result = t.delivery.test(() => undefined);
    t.handlers.failed({}, 'not allowed');
    expect(await result).toEqual({ ok: false, message: 'Could not send the test notification. not allowed' });
    expect(t.delivery.state()).toEqual({ failed: true });
    t.delivery.send({ title: 'a', body: 'b' }, () => undefined);
    t.handlers.show();
    expect(t.delivery.state()).toEqual({ failed: false });
    expect(t.changed).toHaveBeenCalledTimes(2);
  });

  it('says when the system never answers', async () => {
    const t = setup();
    const result = t.delivery.test(() => undefined);
    t.timers[0]();
    expect(await result).toEqual({ ok: false, message: 'The system did not confirm the test notification.' });
  });

  it('reports failure where notifications are not supported', async () => {
    const t = setup(false);
    expect((await t.delivery.test(() => undefined)).ok).toBe(false);
    expect(t.delivery.state()).toEqual({ failed: true });
  });
});
