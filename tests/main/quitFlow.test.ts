import { describe, expect, it, vi } from 'vitest';
import { holdsClose } from '../../src/main/lifecycle/closeHint';
import { endAllSessions, quitPlan, staysRunningWithoutWindow } from '../../src/main/lifecycle/quit';
import { SYSTEM_QUIT_WINDOW_MS, watchSystemQuit } from '../../src/main/lifecycle/systemQuit';

const base = { live: 2, confirmed: false, hasWindow: true, canReopen: true, systemQuit: false };

describe('quit with live sessions (007)', () => {
  it('asks when sessions are live, the window is open and the user has not chosen yet', () => {
    expect(quitPlan(base)).toBe('ask');
  });

  it('quits at once with no live session', () => {
    expect(quitPlan({ ...base, live: 0, hasWindow: false })).toBe('quit');
  });

  it('quits once the user has chosen', () => {
    expect(quitPlan({ ...base, confirmed: true })).toBe('quit');
  });

  it('opens a window to ask when the app runs without one', () => {
    expect(quitPlan({ ...base, hasWindow: false })).toBe('reopen-and-ask');
  });

  it('quits without a window where the app cannot stay open without one', () => {
    expect(quitPlan({ ...base, hasWindow: false, canReopen: false })).toBe('quit');
  });

  it('does not ask on logout or shutdown', () => {
    expect(quitPlan({ ...base, systemQuit: true })).toBe('quit');
  });
});

describe('system quit (007)', () => {
  it('quits on the announcement, counts as a system quit, and expires if the logout was cancelled', () => {
    let announce: () => void = () => undefined;
    let clock = 1000;
    const quit = vi.fn();
    const isSystemQuit = watchSystemQuit({ on: (_e, listener) => (announce = listener) }, quit, () => clock);
    expect(isSystemQuit()).toBe(false);
    announce();
    expect(quit).toHaveBeenCalledTimes(1);
    expect(isSystemQuit()).toBe(true);
    clock += SYSTEM_QUIT_WINDOW_MS;
    expect(isSystemQuit()).toBe(false);
  });
});

describe('background run (007)', () => {
  it.each(['darwin', 'linux'] as const)('keeps running after the last window closes on %s', (platform) => {
    expect(staysRunningWithoutWindow(platform)).toBe(true);
  });

  it('does not claim it on a platform that is not a target', () => {
    expect(staysRunningWithoutWindow('win32')).toBe(false);
  });

  it.each(['darwin', 'linux'] as const)('holds the first close back on %s', (platform) => {
    expect(holdsClose({ staysRunning: staysRunningWithoutWindow(platform), quitting: false, shown: false, canAsk: true })).toBe(true);
  });
});

describe('first window close (007)', () => {
  const close = { staysRunning: true, quitting: false, shown: false, canAsk: true };

  it('is held back once, to show the dialog', () => {
    expect(holdsClose(close)).toBe(true);
  });

  it.each([{ shown: true }, { quitting: true }, { staysRunning: false }, { canAsk: false }])('goes through with %o', (change) => {
    expect(holdsClose({ ...close, ...change })).toBe(false);
  });
});

describe('End all sessions (007)', () => {
  it('ends every live session in order and reports success', async () => {
    const end = vi.fn(async () => undefined);
    const result = await endAllSessions(['a', 'b', 'c'], end);
    expect(end.mock.calls.map((c) => c[0])).toEqual(['a', 'b', 'c']);
    expect(result).toEqual({ ok: true });
  });

  it('asks every session to end without waiting for a slow one', async () => {
    let release = (): void => undefined;
    const end = vi.fn((id: string) => (id === 'a' ? new Promise<void>((r) => (release = r)) : Promise.resolve()));
    const result = endAllSessions(['a', 'b'], end);
    expect(end.mock.calls.map((c) => c[0])).toEqual(['a', 'b']);
    release();
    expect(await result).toEqual({ ok: true });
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
