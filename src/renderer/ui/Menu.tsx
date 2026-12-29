import { Fragment, useCallback, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Menu as AriaMenu, MenuItem as AriaMenuItem, MenuSection, Popover, Separator } from 'react-aria-components';
import { Icon } from './Icon';

// One menu for every object (017, 026 D7): React Aria Menu inside a Popover. Opened from a button, from the
// keyboard (focus goes to the first enabled item), from the context-menu key or a right-click (anchored at a point).
// The popover is portalled to the body, so no pane or frame clips it; one menu is open at a time; Esc and an outside
// click close it and return focus to the object that opened it.

export type MenuKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M' | 'N' | 'O' | 'P' | 'Q' | 'R' | 'S' | 'T' | 'U' | 'V' | 'W' | 'X' | 'Y' | 'Z';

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
  // While the menu is open this key alone runs the item (097). Unlike `shortcut`, which only
  // shows a global chord.
  menuKey?: MenuKey;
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
  // With `group`: one of a set of which exactly one is checked (`menuitemradio`).
  checked?: boolean;
  // Names the radio set; its items stand next to each other (125).
  group?: string;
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
    // The ContextMenu key or Shift+F10 on the object; or a follow-up menu that gives focus back to `returnTo`.
    openAtElement(element: HTMLElement, returnTo: HTMLElement = element) {
      open({ box: element.getBoundingClientRect(), align: 'start', returnTo, toggle: null });
    },
    // A right-click on the object.
    openAtPoint(x: number, y: number, returnTo: HTMLElement | null) {
      open({ box: { left: x, right: x, top: y, bottom: y }, align: 'start', returnTo, toggle: null });
    },
  };
}

export type MenuState = ReturnType<typeof useMenu>;

// The press that ran an item goes no further: a held key would type into what the action opened (097). Also the
// Escape that ended a tab drag (118).
export function swallowHeld(code: string): void {
  const stop = (): void => {
    window.removeEventListener('keydown', down, true);
    window.removeEventListener('keyup', up, true);
    window.removeEventListener('blur', stop);
  };
  const down = (e: globalThis.KeyboardEvent): void => {
    if (e.code !== code) return;
    // A fresh press means the release was missed.
    if (!e.repeat) return stop();
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const up = (e: globalThis.KeyboardEvent): void => {
    if (e.code === code) stop();
  };
  window.addEventListener('keydown', down, true);
  window.addEventListener('keyup', up, true);
  window.addEventListener('blur', stop);
}

export function Menu({ menu, label, items, header }: { menu: MenuState; label: string; items: readonly MenuItem[]; header?: ReactNode }) {
  const { anchor, close } = menu;
  const anchorRef = useRef<HTMLSpanElement>(null);
  if (anchor === null) return null;
  const { box } = anchor;
  const ownerRef = anchor.toggle;
  const withKeys = items.some((item) => item.menuKey !== undefined);

  const run = (item: MenuItem): void => {
    // Focus returns to the object before the choice runs, so a dialog it opens restores it on close.
    if (!item.keepOpen) close(true);
    item.onSelect();
  };

  // Runs before React Aria's type-to-focus, which menus with keys do not have.
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (!withKeys || e.ctrlKey || e.metaKey || e.altKey) return;
    const item = items.find((candidate) => candidate.menuKey !== undefined && e.code === `Key${candidate.menuKey}`);
    // Arrows, Home, End, Enter, Space, Esc and Tab pass through.
    if (!item && (e.key.length !== 1 || e.key === ' ')) return;
    e.preventDefault();
    e.stopPropagation();
    if (!item || item.disabled || e.repeat) return;
    swallowHeld(e.code);
    // A click on the item is the mouse's own path, so focus and closing are exactly those of a mouse choice.
    e.currentTarget.querySelector<HTMLElement>(`[aria-keyshortcuts="${item.menuKey}"]`)?.click();
  };

  const entry = (item: MenuItem): ReactNode => (
    <Fragment key={item.key}>
      {item.separatorBefore ? <Separator className="menu__separator" /> : null}
      <AriaMenuItem
        id={item.key}
        textValue={item.label}
        aria-label={item.ariaLabel}
        isDisabled={item.disabled && !item.softDisabled}
        aria-describedby={item.describedBy}
        // React Aria drops these two as props.
        ref={(el: HTMLDivElement | null) => {
          if (item.softDisabled) el?.setAttribute('aria-disabled', 'true');
          if (item.menuKey !== undefined) el?.setAttribute('aria-keyshortcuts', item.menuKey);
        }}
        aria-description={item.hint}
        {...(item.hint ? { title: item.hint } : {})}
        className={({ isFocused, isDisabled }) =>
          ['menu__item', item.danger ? 'menu__item--danger' : null, item.group === undefined ? null : 'menu__item--radio', item.shortcut ? 'menu__item--shortcut' : null, isFocused ? 'is-focused' : null, isDisabled || item.softDisabled ? 'is-disabled' : null]
            .filter(Boolean)
            .join(' ')
        }
      >
        {item.group === undefined ? null : <span className="menu__check">{item.checked ? <Icon name="check" /> : null}</span>}
        <span title={item.hint}>{item.label}</span>
        {item.detail ? <span className="menu__detail">{item.detail}</span> : null}
        {item.shortcut ? <span className="menu__detail menu__chord">{item.shortcut}</span> : null}
        {item.menuKey !== undefined ? (
          <kbd className="menu__key" aria-hidden="true">
            {item.menuKey}
          </kbd>
        ) : null}
      </AriaMenuItem>
    </Fragment>
  );

  // The items of one radio set are one entry; every other item is its own.
  const sets: MenuItem[][] = [];
  for (const item of items) {
    const last = sets.at(-1);
    if (item.group !== undefined && last?.[0].group === item.group) last.push(item);
    else sets.push([item]);
  }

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
        <div className="menu__capture" onKeyDownCapture={onKey}>
          <AriaMenu
            aria-label={label}
            className={withKeys ? 'menu__items menu__items--keys' : 'menu__items'}
            autoFocus="first"
            onAction={(key) => {
              const item = items.find((candidate) => candidate.key === key);
              if (item && !item.disabled) run(item);
            }}
          >
            {sets.map((set) => {
              const [first] = set;
              if (first.group === undefined) return set.map(entry);
              return (
                <Fragment key={first.key}>
                  {first.separatorBefore ? <Separator className="menu__separator" /> : null}
                  <MenuSection aria-label={first.group} selectionMode="single" disallowEmptySelection selectedKeys={set.filter((item) => item.checked).map((item) => item.key)}>
                    {set.map((item) => entry({ ...item, separatorBefore: false }))}
                  </MenuSection>
                </Fragment>
              );
            })}
          </AriaMenu>
        </div>
      </Popover>
    </>
  );
}
