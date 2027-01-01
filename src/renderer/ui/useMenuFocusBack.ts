import { useEffect, useRef } from 'react';
import type { MenuAnchor, MenuState } from './Menu';

// Escape closes a menu without restoring focus (Menu's popover calls close(false)). When a menu closes and focus has
// fallen to the document body, give it back to the object that opened the menu (129: canvas and empty card menus).
export function useMenuFocusBack(menu: MenuState): void {
  const last = useRef<MenuAnchor | null>(null);
  useEffect(() => {
    if (menu.anchor) {
      last.current = menu.anchor;
      return;
    }
    const was = last.current;
    last.current = null;
    if (!was?.returnTo) return;
    const active = document.activeElement;
    if (active === null || active === document.body) was.returnTo.focus();
  }, [menu.anchor]);
}
