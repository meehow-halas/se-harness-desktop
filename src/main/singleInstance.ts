export interface SingleInstanceApp {
  requestSingleInstanceLock(): boolean;
  quit(): void;
  on(event: 'second-instance', listener: () => void): unknown;
}

export interface WindowLike {
  isDestroyed(): boolean;
  isMinimized(): boolean;
  restore(): void;
  show(): void;
  focus(): void;
}

// Returns true when this process is the primary instance. A second process quits at once;
// the primary runs `onSecondLaunch` each time another launch happens.
export function ensureSingleInstance(app: SingleInstanceApp, onSecondLaunch: () => void): boolean {
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return false;
  }
  app.on('second-instance', () => onSecondLaunch());
  return true;
}

// Shows the existing window (restored, focused) or creates one when there is none to show.
export function showMainWindow<W extends WindowLike>(current: W | null, create: () => W): W {
  if (!current || current.isDestroyed()) return create();
  if (current.isMinimized()) current.restore();
  current.show();
  current.focus();
  return current;
}

export interface RevealableWindow {
  show(): void;
  once(event: 'ready-to-show', listener: () => void): unknown;
  webContents: { once(event: 'did-finish-load' | 'did-fail-load', listener: () => void): unknown };
}

// Shows a window created hidden once its page is there. On Linux Wayland `ready-to-show` does not always fire for a
// window that was never shown, so the finished load shows it too; without that only a second request brings it up.
export function revealWhenLoaded(win: RevealableWindow, platform: NodeJS.Platform): void {
  let shown = false;
  const reveal = (): void => {
    if (shown) return;
    shown = true;
    win.show();
  };
  win.once('ready-to-show', reveal);
  if (platform === 'linux') win.webContents.once('did-finish-load', reveal);
  // A page that fails to load never paints: the window is still shown, so the app cannot start invisible.
  win.webContents.once('did-fail-load', reveal);
}
