import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WINDOW_SIZE,
  WINDOW_STATE_KEY,
  keepWindowState,
  readWindowState,
  windowBounds,
  type Rect,
  type StatefulWindow,
  type StateStore,
  type WindowState,
} from '../../src/main/lifecycle/windowState';

const laptop: Rect = { x: 0, y: 25, width: 1470, height: 931 };
const external: Rect = { x: 1470, y: 0, width: 2560, height: 1440 };
const onExternal: WindowState = { bounds: { x: 1600, y: 100, width: 1800, height: 1200 }, maximized: false, fullScreen: false };

function memoryStore(initial?: unknown): StateStore {
  const rows = new Map<string, unknown>(initial === undefined ? [] : [[WINDOW_STATE_KEY, initial]]);
  return { get: (key, fallback) => (rows.has(key) ? rows.get(key) : fallback), set: (key, value) => void rows.set(key, value) };
}

function fakeWindow(now: WindowState) {
  const calls: string[] = [];
  const listeners = new Map<string, () => void>();
  const win: StatefulWindow = {
    getNormalBounds: () => now.bounds,
    isMaximized: () => now.maximized,
    isFullScreen: () => now.fullScreen,
    maximize: () => void calls.push('maximize'),
    setFullScreen: (flag) => void calls.push(`fullScreen ${flag}`),
    on: (event: string, listener: () => void) => void listeners.set(event, listener),
  };
  const emit = (event: string) => listeners.get(event)?.();
  return { win, calls, emit, close: () => emit('close') };
}

describe('window bounds', () => {
  it('uses the default size without a saved state', () => {
    expect(windowBounds(null, [laptop])).toEqual(DEFAULT_WINDOW_SIZE);
  });

  it('restores size and position on a connected screen', () => {
    expect(windowBounds(onExternal, [laptop, external])).toEqual(onExternal.bounds);
  });

  it('drops the position and shrinks to the screen when the monitor is gone', () => {
    expect(windowBounds(onExternal, [laptop])).toEqual({ width: 1470, height: 931 });
  });

  it('drops a position that leaves less than a grabbable strip on screen', () => {
    const edge: WindowState = { ...onExternal, bounds: { x: 1420, y: 100, width: 800, height: 600 } };
    expect(windowBounds(edge, [laptop])).toEqual({ width: 800, height: 600 });
  });
});

describe('window state across restarts', () => {
  it.each<[string, WindowState]>([
    ['normal', onExternal],
    ['maximised', { ...onExternal, maximized: true }],
    ['full screen', { ...onExternal, fullScreen: true }],
  ])('saves a %s window on close and reads it back', (_name, state) => {
    const store = memoryStore();
    const { win, close } = fakeWindow(state);
    keepWindowState(win, null, store, () => true);
    close();
    expect(readWindowState(store)).toEqual(state);
  });

  it('reapplies maximised and full screen, and nothing for a normal window', () => {
    const full = fakeWindow(onExternal);
    keepWindowState(full.win, { ...onExternal, maximized: true, fullScreen: true }, memoryStore(), () => true);
    expect(full.calls).toEqual(['maximize', 'fullScreen true']);
    const normal = fakeWindow(onExternal);
    keepWindowState(normal.win, onExternal, memoryStore(), () => true);
    expect(normal.calls).toEqual([]);
  });

  it('writes nothing once the database is closed', () => {
    const store = memoryStore();
    const { win, close } = fakeWindow(onExternal);
    keepWindowState(win, null, store, () => false);
    close();
    expect(readWindowState(store)).toBeNull();
  });

  it('ignores a damaged stored value', () => {
    for (const bad of ['x', { bounds: { x: 0, y: 0, width: 0, height: 10 } }, { bounds: { x: 'a', y: 0, width: 10, height: 10 } }]) {
      expect(readWindowState(memoryStore(bad))).toBeNull();
    }
  });
});

describe('window state saved while the window changes', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  function countingStore() {
    const store = memoryStore();
    const set = vi.fn(store.set);
    return { store: { get: store.get, set }, set };
  }

  it.each<[string, Partial<WindowState>]>([
    ['resize', { bounds: { x: 0, y: 30, width: 900, height: 700 } }],
    ['move', { bounds: { x: 40, y: 60, width: 1800, height: 1200 } }],
    ['maximize', { maximized: true }],
    ['unmaximize', { maximized: false, bounds: { x: 5, y: 30, width: 800, height: 600 } }],
    ['enter-full-screen', { fullScreen: true }],
    ['leave-full-screen', { fullScreen: false, bounds: { x: 5, y: 30, width: 810, height: 610 } }],
  ])('saves after %s without a close', (event, change) => {
    const now: WindowState = { ...onExternal };
    const store = memoryStore();
    const { win, emit } = fakeWindow(now);
    keepWindowState(win, null, store, () => true);
    Object.assign(now, change);
    emit(event);
    vi.runAllTimers();
    expect(readWindowState(store)).toEqual({ ...onExternal, ...change });
  });

  it('writes once, with the last state, for a burst of changes', () => {
    const now: WindowState = { ...onExternal };
    const { store, set } = countingStore();
    const { win, emit } = fakeWindow(now);
    keepWindowState(win, null, store, () => true);
    for (const width of [900, 950, 1000]) {
      now.bounds = { ...now.bounds, width };
      emit('resize');
      emit('move');
      vi.advanceTimersByTime(100);
    }
    vi.runAllTimers();
    expect(set).toHaveBeenCalledTimes(1);
    expect(readWindowState(store)?.bounds.width).toBe(1000);
  });

  it.each(['close', 'closed'])('drops the pending save on %s', (end) => {
    const { store, set } = countingStore();
    const { win, emit } = fakeWindow(onExternal);
    keepWindowState(win, null, store, () => true);
    emit('resize');
    emit(end);
    const written = set.mock.calls.length;
    vi.runAllTimers();
    expect(set).toHaveBeenCalledTimes(written);
  });

  it('writes nothing when the database closed before the pending save fires', () => {
    let open = true;
    const { store, set } = countingStore();
    const { win, emit } = fakeWindow(onExternal);
    keepWindowState(win, null, store, () => open);
    emit('resize');
    open = false;
    vi.runAllTimers();
    expect(set).not.toHaveBeenCalled();
  });
});
