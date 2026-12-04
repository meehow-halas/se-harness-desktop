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
