// An overlay asked for from Settings (018): the palette or the shortcut list opens on the projects screen next.
const KEY = 'seh.overlayRequest';

export type OverlayRequest = 'palette' | 'shortcutList';

export function requestOverlay(kind: OverlayRequest): void {
  try {
    window.sessionStorage.setItem(KEY, kind);
  } catch {
    // Storage unavailable: the screen still opens, without the overlay.
  }
  window.location.hash = '#projects';
}

// Taken once, by the projects screen when it mounts.
export function takeOverlayRequest(): OverlayRequest | null {
  try {
    const value = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return value === 'palette' || value === 'shortcutList' ? value : null;
  } catch {
    return null;
  }
}
