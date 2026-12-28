import { Component, useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import { isMacPlatform } from '../terminal/chords';
import { swallowHeld, useMenu, type MenuItem, type MenuState } from './Menu';

// Reordering of a tab strip (118): dragging with the pointer, and "Move left" / "Move right" in the tab's menu.
// A strip has it only when its view passes `TabReorder`. The order itself belongs to the view.
export interface TabReorder {
  // The order is not read yet: no label is shown and nothing can move.
  pending: boolean;
  // `gap` counts the strip's tabs: 0 is before the first, their number is after the last.
  onMove(id: string, gap: number): void;
  menuLabel(tab: string): string;
  moveLeft: string;
  moveRight: string;
  movedText(tab: string, position: number, count: number): string;
}

export interface DropLine {
  left: number;
  top: number;
  height: number;
}

export const DRAG_START_PX = 4;
export const SCROLL_EDGE_PX = 24;
const SCROLL_STEP_PX = 8;
const SCROLL_TICK_MS = 16;
const LINE_PX = 2;

function tabOf(target: EventTarget, bar: HTMLElement | null): HTMLElement | null {
  const tab = target instanceof Element ? target.closest<HTMLElement>('[role="tab"]') : null;
  return tab && bar?.contains(tab) ? tab : null;
}

function idOf(tab: Element): string {
  return tab.querySelector<HTMLElement>('[data-tab-id]')?.dataset.tabId ?? '';
}

function tabById(bar: HTMLElement | null, id: string): HTMLElement | null {
  return [...(bar?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])].find((tab) => idOf(tab) === id) ?? null;
}

// A new order moves tab elements, which can drop the focus one of them had: it is given back. A class, because only
// getSnapshotBeforeUpdate reads the focus before React moves the elements.
export class KeepTabFocus extends Component<{ order: string; barRef: RefObject<HTMLDivElement | null> }> {
  getSnapshotBeforeUpdate(previous: { order: string }): string | null {
    const focused = document.activeElement;
    if (previous.order === this.props.order || !focused || !this.props.barRef.current?.contains(focused)) return null;
    return focused.getAttribute('role') === 'tab' ? idOf(focused) : null;
  }

  componentDidUpdate(_props: unknown, _state: unknown, id?: string | null): void {
    if (!id) return;
    // The tab list takes the new order one render later than this one.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body || document.activeElement === null) tabById(this.props.barRef.current, id)?.focus();
    });
  }

  render(): null {
    return null;
  }
}

// Where the pointer would put the dragged tab. The pointer past the strip counts as at its edge.
function placeAt(bar: HTMLElement, id: string, x: number): { gap: number; line: DropLine | null } | null {
  const list = bar.querySelector<HTMLElement>('[role="tablist"]');
  if (!list) return null;
  const tabs = [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
  const from = tabs.findIndex((tab) => idOf(tab) === id);
  if (from < 0) return null;
  const rects = tabs.map((tab) => tab.getBoundingClientRect());
  const listRect = list.getBoundingClientRect();
  const at = Math.min(listRect.right, Math.max(listRect.left, x));
  const gap = rects.filter((rect) => rect.left + rect.width / 2 < at).length;
  // Releasing at either side of the dragged tab changes nothing, so no line is shown there.
  if (gap === from || gap === from + 1) return { gap, line: null };
  const barRect = bar.getBoundingClientRect();
  const boundary = gap < rects.length ? rects[gap].left : rects[rects.length - 1].right;
  const shown = Math.min(listRect.right, Math.max(listRect.left, boundary));
  const left = Math.min(barRect.width - LINE_PX, Math.max(0, shown - barRect.left - LINE_PX / 2));
  return { gap, line: { left, top: listRect.top - barRect.top, height: listRect.height } };
}

export function useTabReorder(reorder: TabReorder | undefined, items: readonly { id: string; label: string }[], barRef: RefObject<HTMLDivElement | null>) {
  const [drag, setDrag] = useState<{ id: string; line: DropLine | null } | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const menu: MenuState = useMenu();
  // Ends the press that is being followed, without a change.
  const stop = useRef<(() => void) | null>(null);
  // The release after a drag is not a click on the tab; the next press or key is its own.
  const dragged = useRef(false);
  const latest = useRef(reorder);
  latest.current = reorder;

  useEffect(() => () => stop.current?.(), []);

  const follow = useCallback(
    (id: string, pointerId: number, startX: number): void => {
      let x = startX;
      let started = false;
      let timer: number | undefined;
      let capture: HTMLElement | null = null;

      const update = (): void => {
        const bar = barRef.current;
        const place = bar ? placeAt(bar, id, x) : null;
        if (place) setDrag({ id, line: place.line });
        else finish();
      };
      const scroll = (): void => {
        const list = barRef.current?.querySelector<HTMLElement>('[role="tablist"]');
        if (!list) return finish();
        const rect = list.getBoundingClientRect();
        const step = x < rect.left + SCROLL_EDGE_PX ? -SCROLL_STEP_PX : x > rect.right - SCROLL_EDGE_PX ? SCROLL_STEP_PX : 0;
        if (step === 0) return;
        list.scrollLeft += step;
        update();
      };
      const begin = (): void => {
        started = true;
        dragged.current = true;
        capture = barRef.current?.querySelector<HTMLElement>('[role="tablist"]') ?? null;
        capture?.setPointerCapture?.(pointerId);
        document.body.classList.add('tab-dragging');
        timer = window.setInterval(scroll, SCROLL_TICK_MS);
      };

      const onMove = (e: globalThis.PointerEvent): void => {
        if (e.pointerId !== pointerId) return;
        x = e.clientX;
        if (!started) {
          if (Math.abs(x - startX) < DRAG_START_PX) return;
          begin();
        }
        update();
      };
      const onUp = (e: globalThis.PointerEvent): void => {
        if (e.pointerId !== pointerId) return;
        const bar = barRef.current;
        const place = started && bar ? placeAt(bar, id, e.clientX) : null;
        finish();
        if (place?.line) latest.current?.onMove(id, place.gap);
      };
      const onCancel = (e: globalThis.PointerEvent): void => {
        if (e.pointerId === pointerId) finish();
      };
      // The Escape that ends a drag does nothing else: it reaches no pane, terminal or view.
      const onKey = (e: globalThis.KeyboardEvent): void => {
        if (!started || e.key !== 'Escape') return;
        e.preventDefault();
        e.stopImmediatePropagation();
        // Held down, its repeats would reach what the first press did not.
        swallowHeld(e.code);
        finish();
      };
      const onContextMenu = (e: Event): void => {
        if (!started) return finish();
        e.preventDefault();
        e.stopImmediatePropagation();
        finish();
      };
      function finish(): void {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onCancel, true);
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('contextmenu', onContextMenu, true);
        window.removeEventListener('blur', finish);
        window.clearInterval(timer);
        stop.current = null;
        if (!started) return;
        if (capture?.hasPointerCapture?.(pointerId)) capture.releasePointerCapture(pointerId);
        document.body.classList.remove('tab-dragging');
        setDrag(null);
      }

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onCancel, true);
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('contextmenu', onContextMenu, true);
      window.addEventListener('blur', finish);
      stop.current = finish;
    },
    [barRef],
  );

  const openMenu = (id: string, open: () => void): void => {
    stop.current?.();
    setMenuId(id);
    open();
  };

  const barProps = reorder
    ? {
        onPointerDownCapture(e: PointerEvent<HTMLDivElement>): void {
          stop.current?.();
          dragged.current = false;
          const tab = tabOf(e.target, barRef.current);
          if (!tab) return;
          // Ctrl+click on macOS opens the menu, so the tab must not take it as a press.
          if (e.ctrlKey && isMacPlatform()) return e.stopPropagation();
          if (reorder.pending || e.button !== 0 || e.pointerType === 'touch' || !e.isPrimary) return;
          follow(idOf(tab), e.pointerId, e.clientX);
        },
        onKeyDownCapture(e: KeyboardEvent<HTMLDivElement>): void {
          dragged.current = false;
          if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
          const tab = tabOf(e.target, barRef.current);
          // While the order is not read there is no menu, and the key is left alone.
          if (!tab || reorder.pending) return;
          e.preventDefault();
          e.stopPropagation();
          openMenu(idOf(tab), () => menu.openAtElement(tab));
        },
        onContextMenu(e: MouseEvent<HTMLDivElement>): void {
          const tab = tabOf(e.target, barRef.current);
          if (!tab || reorder.pending) return;
          e.preventDefault();
          openMenu(idOf(tab), () => menu.openAtPoint(e.clientX, e.clientY, tab));
        },
      }
    : {};

  const index = items.findIndex((item) => item.id === menuId);
  const item = items[index];
  const move = (gap: number): void => {
    if (!reorder || !item) return;
    reorder.onMove(item.id, gap);
    const text = reorder.movedText(item.label, (gap > index ? gap - 1 : gap) + 1, items.length);
    // Cleared first: the same words twice are announced twice.
    setSaid('');
    requestAnimationFrame(() => setSaid(text));
  };
  const menuItems: MenuItem[] =
    reorder && item
      ? [
          { key: 'left', label: reorder.moveLeft, disabled: index === 0, onSelect: () => move(index - 1) },
          { key: 'right', label: reorder.moveRight, disabled: index === items.length - 1, onSelect: () => move(index + 2) },
        ]
      : [];

  return {
    barProps,
    drag,
    said,
    menu,
    menuLabel: reorder && item ? reorder.menuLabel(item.label) : '',
    menuItems,
    isClick: (): boolean => !dragged.current,
  };
}
