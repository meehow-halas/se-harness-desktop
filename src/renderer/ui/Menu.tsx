import { Fragment, useCallback, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Menu as AriaMenu, MenuItem as AriaMenuItem, Popover, Separator } from 'react-aria-components';

// One menu for every object (017, 026 D7): React Aria Menu inside a Popover. Opened from a button, from the
// keyboard (focus goes to the first enabled item), from the context-menu key or a right-click (anchored at a point).
// The popover is portalled to the body, so no pane or frame clips it; one menu is open at a time; Esc and an outside
// click close it and return focus to the object that opened it.

export interface MenuItem {
  key: string;
  label: string;
  // The accessible name when it says more than the label ("Edit <name>").
  ariaLabel?: string;
  // A second, muted line under the label.
  detail?: string;
  // Why the item is disabled: a tooltip and accessible description, not a visible line.
  hint?: string;
  // A key chord, muted, at the end of the label's line.
  shortcut?: string;
  onSelect(): void;
  // Destructive: error colour.
  danger?: boolean;
  separatorBefore?: boolean;
  // The menu stays open after the choice (zoom in and out).
  keepOpen?: boolean;
  disabled?: boolean;
  // With `disabled`: the item stays focusable (aria-disabled) and is not run; `describedBy` names the element that says why.
  softDisabled?: boolean;
  describedBy?: string;
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface MenuAnchor {
  box: Box;
  align: 'start' | 'end';
  // Gets focus back when the menu closes.
  returnTo: HTMLElement | null;
  // The "..." button: a click on it is its own toggle, not an outside click.
  toggle: HTMLElement | null;
}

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
  const { anchor, close } = menu;
  const anchorRef = useRef<HTMLSpanElement>(null);
  if (anchor === null) return null;
  const { box } = anchor;
  const ownerRef = anchor.toggle;

  // The anchor is a zero-size box at the point or over the button: the popover positions itself against it.
  const anchorEl = createPortal(
    <span
      ref={anchorRef}
      aria-hidden="true"
      className="menu-anchor"
      style={{ position: 'fixed', left: box.left, top: box.top, width: Math.max(0, box.right - box.left), height: Math.max(0, box.bottom - box.top), pointerEvents: 'none' }}
    />,
    document.body,
  );

  return (
    <>
      {anchorEl}
      <Popover
        triggerRef={anchorRef}
        isOpen
        placement={anchor.align === 'end' ? 'bottom end' : 'bottom start'}
        className="menu"
        // An outside click on the opener is its own toggle (the button's onPress closes it).
        shouldCloseOnInteractOutside={(element) => !(ownerRef?.contains(element) ?? false)}
        onOpenChange={(open) => {
          if (!open) close(false);
        }}
      >
        {header}
        <AriaMenu
          aria-label={label}
          className="menu__items"
          autoFocus="first"
          onAction={(key) => {
            const item = items.find((candidate) => candidate.key === key);
            if (!item || item.disabled) return;
            // Focus returns to the object before the choice runs, so a dialog it opens restores it on close.
            if (!item.keepOpen) close(true);
            item.onSelect();
          }}
        >
          {items.map((item) => (
            <Fragment key={item.key}>
              {item.separatorBefore ? <Separator className="menu__separator" /> : null}
              <AriaMenuItem
                id={item.key}
                textValue={item.label}
                aria-label={item.ariaLabel}
                isDisabled={item.disabled && !item.softDisabled}
                aria-describedby={item.describedBy}
                ref={item.softDisabled ? (el: HTMLDivElement | null) => el?.setAttribute('aria-disabled', 'true') : undefined}
                aria-description={item.hint}
                {...(item.hint ? { title: item.hint } : {})}
                className={({ isFocused, isDisabled }) =>
                  ['menu__item', item.danger ? 'menu__item--danger' : null, item.shortcut ? 'menu__item--shortcut' : null, isFocused ? 'is-focused' : null, isDisabled || item.softDisabled ? 'is-disabled' : null]
                    .filter(Boolean)
                    .join(' ')
                }
              >
                <span title={item.hint}>{item.label}</span>
                {item.detail ? <span className="menu__detail">{item.detail}</span> : null}
                {item.shortcut ? <span className="menu__detail">{item.shortcut}</span> : null}
              </AriaMenuItem>
            </Fragment>
          ))}
        </AriaMenu>
      </Popover>
    </>
  );
}
