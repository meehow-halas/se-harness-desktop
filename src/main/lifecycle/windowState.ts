// The main window's size, position, maximised and full screen state, kept in the `ui_state` table across restarts.

export const WINDOW_STATE_KEY = 'window.state';
export const DEFAULT_WINDOW_SIZE = { width: 1000, height: 640 };
// How much of a saved window must lie on a screen for its position to be used: enough title bar to grab.
const MIN_VISIBLE = { width: 100, height: 40 };
// A drag-resize fires on every frame; one write follows once the window has been still this long.
const SAVE_DELAY_MS = 500;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowState {
  bounds: Rect;
  maximized: boolean;
  fullScreen: boolean;
}

export interface StateStore {
  get(key: string, fallback: unknown): unknown;
  set(key: string, value: unknown): void;
}

export interface StatefulWindow {
  getNormalBounds(): Rect;
  isMaximized(): boolean;
  isFullScreen(): boolean;
  maximize(): void;
  setFullScreen(flag: boolean): void;
  on(event: 'resize', listener: () => void): unknown;
  on(event: 'move', listener: () => void): unknown;
  on(event: 'maximize', listener: () => void): unknown;
  on(event: 'unmaximize', listener: () => void): unknown;
  on(event: 'enter-full-screen', listener: () => void): unknown;
  on(event: 'leave-full-screen', listener: () => void): unknown;
  on(event: 'close', listener: () => void): unknown;
  on(event: 'closed', listener: () => void): unknown;
}

export function parseWindowState(value: unknown): WindowState | null {
  if (typeof value !== 'object' || value === null) return null;
  const { bounds, maximized, fullScreen } = value as Record<string, unknown>;
  if (typeof bounds !== 'object' || bounds === null) return null;
  const { x, y, width, height } = bounds as Record<string, unknown>;
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  if (!finite(x) || !finite(y) || !finite(width) || !finite(height) || width <= 0 || height <= 0) return null;
  return { bounds: { x, y, width, height }, maximized: maximized === true, fullScreen: fullScreen === true };
}

// Size and position for a new window. A saved position that is no longer on any screen (a monitor was unplugged) is
// dropped, so the system centres the window; the size never exceeds the screen it opens on.
export function windowBounds(saved: WindowState | null, workAreas: readonly Rect[]): { width: number; height: number; x?: number; y?: number } {
  if (saved === null) return { ...DEFAULT_WINDOW_SIZE };
  const b = saved.bounds;
  const overlap = (a: Rect) => ({
    width: Math.min(b.x + b.width, a.x + a.width) - Math.max(b.x, a.x),
    height: Math.min(b.y + b.height, a.y + a.height) - Math.max(b.y, a.y),
  });
  const screen = workAreas.find((a) => {
    const o = overlap(a);
    return o.width >= MIN_VISIBLE.width && o.height >= MIN_VISIBLE.height;
  });
  const limit = screen ?? workAreas[0];
  const width = limit ? Math.min(b.width, limit.width) : b.width;
  const height = limit ? Math.min(b.height, limit.height) : b.height;
  return screen ? { x: b.x, y: b.y, width, height } : { width, height };
}

export function readWindowState(store: StateStore): WindowState | null {
  return parseWindowState(store.get(WINDOW_STATE_KEY, null));
}

// Reapplies the saved maximised or full screen state and saves the state while the window changes (a logout or a killed
// process never closes the window) and at once when it is closed (also on quit).
export function keepWindowState(win: StatefulWindow, saved: WindowState | null, store: StateStore, canSave: () => boolean): void {
  if (saved?.maximized) win.maximize();
  if (saved?.fullScreen) win.setFullScreen(true);
  const save = () => {
    if (!canSave()) return;
    const state: WindowState = { bounds: win.getNormalBounds(), maximized: win.isMaximized(), fullScreen: win.isFullScreen() };
    store.set(WINDOW_STATE_KEY, state);
  };
  let pending: ReturnType<typeof setTimeout> | undefined;
  const saveLater = () => {
    clearTimeout(pending);
    pending = setTimeout(save, SAVE_DELAY_MS);
  };
  win.on('resize', saveLater);
  win.on('move', saveLater);
  win.on('maximize', saveLater);
  win.on('unmaximize', saveLater);
  win.on('enter-full-screen', saveLater);
  win.on('leave-full-screen', saveLater);
  // A destroyed window cannot be read any more. `close` can be held back (054), so later changes are saved again.
  win.on('close', () => {
    clearTimeout(pending);
    save();
  });
  win.on('closed', () => clearTimeout(pending));
}
