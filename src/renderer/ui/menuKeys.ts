// Keyboard rules shared by every object menu (017).

// Arrow / Home / End movement between menu items. Returns the index to focus; wraps at both ends.
export function nextMenuIndex(current: number, key: string, count: number): number | null {
  if (count === 0) return null;
  switch (key) {
    case 'ArrowDown':
      return (current + 1) % count;
    case 'ArrowUp':
      return (current - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

// The keys that open the menu of the focused object: the ContextMenu key and Shift+F10.
export function isMenuKey(e: { key: string; shiftKey: boolean }): boolean {
  return e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10');
}

// What a key does in an open menu: move the focus, or close it. `preventDefault` is false for Tab, so focus first returns
// to the object and the browser then moves on from there. Null: the menu does nothing with the key.
export type MenuKeyAction = { kind: 'focus'; index: number } | { kind: 'close'; preventDefault: boolean } | null;

export function menuKeyAction(key: string, current: number, count: number): MenuKeyAction {
  if (key === 'Escape') return { kind: 'close', preventDefault: true };
  if (key === 'Tab') return { kind: 'close', preventDefault: false };
  const index = nextMenuIndex(current < 0 ? 0 : current, key, count);
  return index === null ? null : { kind: 'focus', index };
}

// One menu open at a time: claiming closes the menu that holds the claim. The result releases this claim.
export function createMenuClaim(): (close: () => void) => () => void {
  let holder: (() => void) | null = null;
  return (close) => {
    const previous = holder;
    holder = close;
    if (previous !== close) previous?.();
    return () => {
      if (holder === close) holder = null;
    };
  };
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const GAP = 4;
const EDGE = 8;

// Where a menu of this size goes so the window edge never clips it: under the anchor with the right edges aligned
// (`end`) or at its left edge (`start`); above it when there is no room below; always inside the window.
export function placeMenu(
  anchor: Box,
  size: { width: number; height: number },
  view: { width: number; height: number },
  align: 'start' | 'end',
): { left: number; top: number } {
  const clamp = (value: number, length: number, total: number): number => Math.max(EDGE, Math.min(value, total - length - EDGE));
  const left = clamp(align === 'end' ? anchor.right - size.width : anchor.left, size.width, view.width);
  const below = anchor.bottom + GAP;
  const fitsBelow = below + size.height <= view.height - EDGE;
  const top = clamp(fitsBelow ? below : anchor.top - GAP - size.height, size.height, view.height);
  return { left, top };
}
