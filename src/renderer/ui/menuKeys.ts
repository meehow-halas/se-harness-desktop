// Keys that open an object's menu, and list movement for the result lists (017). Inside an open menu React Aria
// handles the keys (026 D7).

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
