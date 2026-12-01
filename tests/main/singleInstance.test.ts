import { describe, expect, it, vi } from 'vitest';
import { ensureSingleInstance, showMainWindow, type WindowLike } from '../../src/main/singleInstance';

function fakeApp(hasLock: boolean) {
  const listeners: Array<() => void> = [];
  return {
    listeners,
    requestSingleInstanceLock: vi.fn(() => hasLock),
    quit: vi.fn(),
    on: vi.fn((_event: 'second-instance', listener: () => void) => {
      listeners.push(listener);
    }),
  };
}

function fakeWindow(state: { destroyed?: boolean; minimized?: boolean } = {}) {
  const calls: string[] = [];
  const win: WindowLike & { calls: string[] } = {
    calls,
    isDestroyed: () => state.destroyed ?? false,
    isMinimized: () => state.minimized ?? false,
    restore: () => calls.push('restore'),
    show: () => calls.push('show'),
    focus: () => calls.push('focus'),
  };
  return win;
}

describe('ensureSingleInstance', () => {
  it('a second process gets no lock, quits, and registers no handler', () => {
    const app = fakeApp(false);
    const onSecond = vi.fn();
    expect(ensureSingleInstance(app, onSecond)).toBe(false);
    expect(app.quit).toHaveBeenCalledOnce();
    expect(app.on).not.toHaveBeenCalled();
    expect(onSecond).not.toHaveBeenCalled();
  });

  it('the primary process runs the callback on each second launch', () => {
    const app = fakeApp(true);
    const onSecond = vi.fn();
    expect(ensureSingleInstance(app, onSecond)).toBe(true);
    expect(app.quit).not.toHaveBeenCalled();
    app.listeners.forEach((l) => l());
    app.listeners.forEach((l) => l());
    expect(onSecond).toHaveBeenCalledTimes(2);
  });
});

describe('showMainWindow', () => {
  it('creates a window when none exists', () => {
    const created = fakeWindow();
    const create = vi.fn(() => created);
    expect(showMainWindow(null, create)).toBe(created);
    expect(create).toHaveBeenCalledOnce();
  });

  it('creates a window again when the last one was closed (destroyed)', () => {
    const old = fakeWindow({ destroyed: true });
    const fresh = fakeWindow();
    const create = vi.fn(() => fresh);
    expect(showMainWindow(old, create)).toBe(fresh);
    expect(create).toHaveBeenCalledOnce();
  });

  it('restores a minimized window, then shows and focuses it, without creating another', () => {
    const win = fakeWindow({ minimized: true });
    const create = vi.fn();
    expect(showMainWindow(win, create)).toBe(win);
    expect(create).not.toHaveBeenCalled();
    expect(win.calls).toEqual(['restore', 'show', 'focus']);
  });

  it('focuses a visible window without restoring it', () => {
    const win = fakeWindow();
    showMainWindow(win, vi.fn());
    expect(win.calls).toEqual(['show', 'focus']);
  });
});
