import { describe, expect, it, vi } from 'vitest';
import { ensureSingleInstance, revealWhenLoaded, showMainWindow, type WindowLike } from '../../src/main/singleInstance';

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

// Stands for Electron and the compositor: the events a new hidden window gets.
function hiddenWindow() {
  // The window and its webContents are two emitters.
  const emitter = () => {
    const listeners = new Map<string, () => void>();
    return {
      once: (event: string, listener: () => void): void => void listeners.set(event, listener),
      emit: (event: string): void => listeners.get(event)?.(),
    };
  };
  const window = emitter();
  const contents = emitter();
  return {
    show: vi.fn(),
    once: window.once,
    webContents: { once: contents.once },
    emit: (event: string) => (event === 'ready-to-show' ? window : contents).emit(event),
  };
}

describe('revealWhenLoaded', () => {
  it('shows a Linux window that finishes loading but never gets ready-to-show', () => {
    const win = hiddenWindow();
    revealWhenLoaded(win, 'linux');
    expect(win.show).not.toHaveBeenCalled();
    win.emit('did-finish-load');
    expect(win.show).toHaveBeenCalled();
  });

  it.each([
    ['ready-to-show', 'did-finish-load'],
    ['did-finish-load', 'ready-to-show'],
  ])('shows a Linux window once when %s comes before %s', (first, second) => {
    const win = hiddenWindow();
    revealWhenLoaded(win, 'linux');
    win.emit(first);
    win.emit(second);
    expect(win.show).toHaveBeenCalledTimes(1);
  });

  it('waits for the first paint on macOS', () => {
    const win = hiddenWindow();
    revealWhenLoaded(win, 'darwin');
    win.emit('did-finish-load');
    expect(win.show).not.toHaveBeenCalled();
    win.emit('ready-to-show');
    expect(win.show).toHaveBeenCalledTimes(1);
  });

  it.each(['linux', 'darwin'] as const)('shows a %s window whose page fails to load', (platform) => {
    const win = hiddenWindow();
    revealWhenLoaded(win, platform);
    win.emit('did-fail-load');
    expect(win.show).toHaveBeenCalledTimes(1);
  });
});
