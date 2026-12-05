import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createMenuClaim, menuKeyAction, placeMenu, type Box } from './menuKeys';

// One menu behaviour for every object (017): focus on the first item; Up, Down, Home, End; Esc or an outside click
// closes and returns focus; one menu open at a time. It is drawn on the page body, so no pane or frame clips it.

export interface MenuItem {
  key: string;
  label: string;
  // The accessible name when it says more than the label ("Edit <name>").
  ariaLabel?: string;
  // A second, muted line under the label.
  detail?: string;
  // A key chord, muted, at the end of the label's line.
  shortcut?: string;
  onSelect(): void;
  // Destructive: error colour.
  danger?: boolean;
  separatorBefore?: boolean;
  // The menu stays open after the choice (zoom in and out).
  keepOpen?: boolean;
  disabled?: boolean;
}

export interface MenuAnchor {
  box: Box;
  align: 'start' | 'end';
  // Gets focus back when the menu closes.
  returnTo: HTMLElement | null;
  // The "..." button: a click on it is its own toggle, not an outside click.
  toggle: HTMLElement | null;
}

const claimMenu = createMenuClaim();

export function useMenu() {
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  // The open anchor, read by close without waiting for a render.
  const current = useRef<MenuAnchor | null>(null);

  const open = useCallback((next: MenuAnchor | null) => {
    current.current = next;
    setAnchor(next);
  }, []);

  const close = useCallback(
    (restoreFocus = true) => {
      const was = current.current;
      if (!was) return;
      open(null);
      if (restoreFocus) was.returnTo?.focus();
    },
    [open],
  );

  return {
    anchor,
    isOpen: anchor !== null,
    close,
    // From the "..." button; a second click closes it. `returnTo` is the button unless another element is named.
    toggleFrom(button: HTMLElement, returnTo: HTMLElement | null = button) {
      if (anchor) close(true);
      else open({ box: button.getBoundingClientRect(), align: 'end', returnTo, toggle: button });
    },
    // The ContextMenu key or Shift+F10 on the object.
    openAtElement(element: HTMLElement) {
      open({ box: element.getBoundingClientRect(), align: 'start', returnTo: element, toggle: null });
    },
    // A right-click on the object.
    openAtPoint(x: number, y: number, returnTo: HTMLElement | null) {
      open({ box: { left: x, right: x, top: y, bottom: y }, align: 'start', returnTo, toggle: null });
    },
  };
}

export type MenuState = ReturnType<typeof useMenu>;

export function Menu({ menu, label, items, header }: { menu: MenuState; label: string; items: readonly MenuItem[]; header?: ReactNode }) {
  if (menu.anchor === null) return null;
  return <OpenMenu anchor={menu.anchor} close={menu.close} label={label} items={items} header={header} />;
}

function OpenMenu({
  anchor,
  close,
  label,
  items,
  header,
}: {
  anchor: MenuAnchor;
  close(restoreFocus?: boolean): void;
  label: string;
  items: readonly MenuItem[];
  header?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const itemsIn = (): HTMLElement[] => Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  // Placed before the first paint, then focus goes to the first item.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = placeMenu(anchor.box, { width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }, anchor.align);
    el.style.left = `${place.left}px`;
    el.style.top = `${place.top}px`;
    itemsIn()[0]?.focus();
  }, [anchor]);

  useEffect(() => {
    const release = claimMenu(() => close(false));
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || anchor.toggle?.contains(target)) return;
      close(false);
      // Focus returns unless the click itself put it on another control.
      requestAnimationFrame(() => {
        if (document.activeElement === null || document.activeElement === document.body) anchor.returnTo?.focus();
      });
    };
    const onResize = () => close(true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onResize);
    return () => {
      release();
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onResize);
    };
  }, [anchor, close]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    // The menu is a child of its object in the React tree: its keys must not move the tree or the frame.
    e.stopPropagation();
    const list = itemsIn();
    const action = menuKeyAction(
      e.key,
      list.findIndex((el) => el === document.activeElement),
      list.length,
    );
    if (action === null) return;
    if (action.kind === 'close') {
      if (action.preventDefault) e.preventDefault();
      close(true);
      return;
    }
    e.preventDefault();
    list[action.index].focus();
  }

  return createPortal(
    <div
      ref={ref}
      className="menu"
      onKeyDown={onKeyDown}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {header}
      <div role="menu" aria-label={label} className="menu__items">
        {items.map((item) => (
          <div key={item.key} role="none">
            {item.separatorBefore ? <hr className="menu__separator" /> : null}
            <button
              type="button"
              role="menuitem"
              aria-label={item.ariaLabel}
              tabIndex={-1}
              className={['menu__item', item.danger && 'menu__item--danger', item.shortcut && 'menu__item--shortcut'].filter(Boolean).join(' ')}
              // A disabled item stays focusable, so the keyboard never loses its place in an open menu.
              aria-disabled={item.disabled || undefined}
              onClick={() => {
                if (item.disabled) return;
                // Focus returns to the object before the choice runs, so a dialog it opens restores it on close.
                if (!item.keepOpen) close(true);
                item.onSelect();
              }}
            >
              <span>{item.label}</span>
              {item.detail ? <span className="menu__detail">{item.detail}</span> : null}
              {item.shortcut ? <span className="menu__detail">{item.shortcut}</span> : null}
            </button>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
