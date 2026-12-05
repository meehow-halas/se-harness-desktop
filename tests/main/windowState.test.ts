import { describe, expect, it } from 'vitest';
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
  let close: () => void = () => undefined;
  const win: StatefulWindow = {
    getNormalBounds: () => now.bounds,
    isMaximized: () => now.maximized,
    isFullScreen: () => now.fullScreen,
    maximize: () => void calls.push('maximize'),
    setFullScreen: (flag) => void calls.push(`fullScreen ${flag}`),
    on: (_event, listener) => {
      close = listener;
    },
  };
  return { win, calls, close: () => close() };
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
