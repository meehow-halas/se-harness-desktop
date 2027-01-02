import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRefreshGate } from '../../src/renderer/changes/refreshGate';
import { startRefreshPolling } from '../../src/renderer/changes/refreshPolling';

describe('refresh gate', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('debounces: requests inside the delay start one run after the last request', async () => {
    const run = vi.fn(async () => undefined);
    const gate = createRefreshGate(run, 500);
    gate.request();
    await vi.advanceTimersByTimeAsync(300);
    gate.request();
    await vi.advanceTimersByTimeAsync(499);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('never overlaps: a request during a run starts exactly one more run after it ends', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    let finish: (() => void) | null = null;
    const run = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          inFlight += 1;
          maxInFlight = Math.max(maxInFlight, inFlight);
          finish = () => {
            inFlight -= 1;
            resolve();
          };
        }),
    );
    const gate = createRefreshGate(run, 500);
    gate.request();
    await vi.advanceTimersByTimeAsync(500);
    expect(run).toHaveBeenCalledTimes(1);
    gate.request();
    gate.request();
    await vi.advanceTimersByTimeAsync(5000);
    expect(run).toHaveBeenCalledTimes(1);
    finish?.();
    await vi.advanceTimersByTimeAsync(500);
    expect(run).toHaveBeenCalledTimes(2);
    finish?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(maxInFlight).toBe(1);
  });

  it('a failing run does not stop later runs', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    const gate = createRefreshGate(run, 100);
    gate.request();
    await vi.advanceTimersByTimeAsync(100);
    gate.request();
    await vi.advanceTimersByTimeAsync(100);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('cancel stops pending and follow-up runs', async () => {
    const run = vi.fn(async () => undefined);
    const gate = createRefreshGate(run, 100);
    gate.request();
    gate.cancel();
    await vi.advanceTimersByTimeAsync(1000);
    gate.request();
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).not.toHaveBeenCalled();
  });

  it('now() runs at once, replaces a waiting request, and never overlaps a run', async () => {
    let finish: (() => void) | null = null;
    const run = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const gate = createRefreshGate(run, 500);
    gate.request();
    gate.now();
    expect(run).toHaveBeenCalledTimes(1);
    // The waiting request is gone, and a second now() waits for the run in flight, not for the delay.
    await vi.advanceTimersByTimeAsync(1000);
    expect(run).toHaveBeenCalledTimes(1);
    gate.now();
    expect(run).toHaveBeenCalledTimes(1);
    finish?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(2);
  });
});

describe('first read of a view (137)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { addEventListener: () => undefined, removeEventListener: () => undefined });
    vi.stubGlobal('document', { hidden: false, hasFocus: () => true });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('starts without the delay; requests during it start one more run, and two never overlap', async () => {
    let finish: () => void = () => undefined;
    const run = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const polling = startRefreshPolling(run);
    expect(run).toHaveBeenCalledTimes(1);
    polling.gate.request();
    polling.gate.request();
    polling.gate.request();
    await vi.advanceTimersByTimeAsync(600);
    expect(run).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(600);
    expect(run).toHaveBeenCalledTimes(2);
    polling.stop();
  });
});
