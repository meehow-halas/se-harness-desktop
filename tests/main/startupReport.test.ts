import { describe, expect, it, vi } from 'vitest';
import { StartupReport } from '../../src/main/lifecycle/startupReport';
import { restoredText } from '../../src/renderer/app/LifecycleBanners';

function make(atStart: string[], running: string[]) {
  const restored = vi.fn(async (_ids: string[]) => undefined);
  const changed = vi.fn();
  const report = new StartupReport({ atStart, isRunning: (id) => running.includes(id), restored, changed });
  return { report, restored, changed, running };
}

describe('background sessions after an app start (007)', () => {
  it('counts survivors and ended sessions once, and hands over only the survivors', async () => {
    const { report, restored, running } = make(['a', 'b', 'c'], ['a', 'c']);
    await report.apply({ ok: true });
    expect(report.get()).toEqual({ restored: { restored: 2, ended: 1 }, unreachable: null });
    running.length = 0;
    await report.apply({ ok: true });
    expect(report.get().restored).toEqual({ restored: 2, ended: 1 });
    expect(restored.mock.calls).toEqual([[['a', 'c']]]);
  });

  it('shows the reason while tmux cannot be checked, and restores on the later success', async () => {
    const { report, restored, changed } = make(['a'], ['a']);
    await report.apply({ ok: false, reason: 'permission denied' });
    expect(report.get()).toEqual({ restored: null, unreachable: 'permission denied' });
    expect(restored).not.toHaveBeenCalled();
    await report.apply({ ok: true });
    expect(report.get()).toEqual({ restored: { restored: 1, ended: 0 }, unreachable: null });
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it('shows no banner without earlier sessions, and none again after Dismiss', async () => {
    const empty = make([], []);
    await empty.report.apply({ ok: true });
    expect(empty.report.get().restored).toBeNull();
    const one = make(['a'], ['a']);
    await one.report.apply({ ok: true });
    one.report.dismiss();
    await one.report.apply({ ok: true });
    expect(one.report.get().restored).toBeNull();
  });

  it('words the banner, with the second sentence only when sessions ended', () => {
    expect(restoredText(1, 0)).toBe('Restored 1 session.');
    expect(restoredText(3, 2)).toBe('Restored 3 sessions. 2 ended while the app was closed.');
  });
});
