import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { isMacPlatform } from '../terminal/chords';
import { swallowHeld } from '../ui/Menu';
import { isMenuKey } from '../ui/menuKeys';
import { DRAG_START_PX, SCROLL_EDGE_PX } from '../ui/useTabReorder';

// Dragging project and workspace rows in the sidebar tree (131). An item is the `li[data-block="p:<id>"|"w:<id>"]` that
// holds its row and the rows under it; its siblings in the same list are the places it can go.

const SCROLL_STEP_PX = 8;
const SCROLL_TICK_MS = 16;
const LINE_PX = 2;
const CLICK_AFTER_DRAG_MS = 200;

export interface TreeDropLine {
  left: number;
  top: number;
  width: number;
}

export interface TreeDrag {
  // "p:<id>" or "w:<id>".
  key: string;
  line: TreeDropLine | null;
}

function blockOf(area: HTMLElement, key: string): HTMLElement | null {
  return [...area.querySelectorAll<HTMLElement>('li[data-block]')].find((li) => li.dataset.block === key) ?? null;
}

// Where the pointer would put the item. Only its height counts: above or below the item's own list is its start or end.
function placeAt(area: HTMLElement, key: string, y: number): { gap: number; line: TreeDropLine | null } | null {
  const block = blockOf(area, key);
  if (!block?.parentElement) return null;
  const blocks = [...block.parentElement.children].filter((child): child is HTMLElement => child instanceof HTMLElement && child.dataset.block !== undefined);
  const from = blocks.indexOf(block);
  const rects = blocks.map((b) => b.getBoundingClientRect());
  const gap = rects.filter((rect) => rect.top + rect.height / 2 < y).length;
  // Releasing at either side of the dragged block changes nothing, so no line is shown there.
  if (gap === from || gap === from + 1) return { gap, line: null };
  const row = (block.querySelector<HTMLElement>('.tree-node') ?? block).getBoundingClientRect();
  const view = area.getBoundingClientRect();
  const boundary = gap < rects.length ? rects[gap].top : rects[rects.length - 1].bottom;
  // A gap outside the visible part of the sidebar is marked at that edge.
  const top = Math.min(view.bottom - LINE_PX, Math.max(view.top, boundary - LINE_PX / 2));
  return { gap, line: { left: row.left, top, width: row.width } };
}

function sameDrag(a: TreeDrag | null, b: TreeDrag): boolean {
  return a !== null && a.key === b.key && a.line?.top === b.line?.top && a.line?.left === b.line?.left && a.line?.width === b.line?.width;
}

export function useTreeReorder(areaRef: RefObject<HTMLDivElement | null>, onMove: (key: string, gap: number) => void) {
  const [drag, setDrag] = useState<TreeDrag | null>(null);
  // Ends the press that is being followed, without a change.
  const stop = useRef<(() => void) | null>(null);
  // The release after a drag is not a click on the row; the next press or key is its own.
  const dragged = useRef(false);
  // Clears `dragged` after a drop; a later drag must not be cleared by an earlier one's timer.
  const forget = useRef<number | undefined>(undefined);
  const latest = useRef(onMove);
  latest.current = onMove;

  useEffect(() => () => stop.current?.(), []);

  const follow = useCallback(
    (key: string, pointerId: number, startY: number): void => {
      let y = startY;
      let started = false;
      let timer: number | undefined;

      const update = (): void => {
        const area = areaRef.current;
        const place = area ? placeAt(area, key, y) : null;
        if (!place) return finish();
        const next = { key, line: place.line };
        setDrag((previous) => (sameDrag(previous, next) ? previous : next));
      };
      // Also notices that the item left the tree, and that rows moved under a still pointer.
      const tick = (): void => {
        const area = areaRef.current;
        if (!area) return finish();
        const rect = area.getBoundingClientRect();
        const step = y < rect.top + SCROLL_EDGE_PX ? -SCROLL_STEP_PX : y > rect.bottom - SCROLL_EDGE_PX ? SCROLL_STEP_PX : 0;
        if (step !== 0) area.scrollTop += step;
        update();
      };
      const begin = (): void => {
        started = true;
        dragged.current = true;
        window.clearTimeout(forget.current);
        areaRef.current?.setPointerCapture?.(pointerId);
        document.body.classList.add('tree-dragging');
        timer = window.setInterval(tick, SCROLL_TICK_MS);
      };

      const onPointerMove = (e: globalThis.PointerEvent): void => {
        if (e.pointerId !== pointerId) return;
        y = e.clientY;
        if (!started) {
          if (Math.abs(y - startY) < DRAG_START_PX) return;
          begin();
        }
        update();
      };
      const onUp = (e: globalThis.PointerEvent): void => {
        if (e.pointerId !== pointerId) return;
        const area = areaRef.current;
        const place = started && area ? placeAt(area, key, e.clientY) : null;
        finish();
        // A later click with no press of its own, as a screen reader sends it, is a click again. Not at once: React Aria
        // sends the release's click itself, 80 ms later, when the browser sends none.
        forget.current = window.setTimeout(() => (dragged.current = false), CLICK_AFTER_DRAG_MS);
        if (place?.line) latest.current(key, place.gap);
      };
      const onCancel = (e: globalThis.PointerEvent): void => {
        if (e.pointerId === pointerId) finish();
      };
      // The Escape or menu key that ends a drag does nothing else.
      const onKey = (e: globalThis.KeyboardEvent): void => {
        if (!started || !(e.key === 'Escape' || isMenuKey(e))) return;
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
        window.removeEventListener('pointermove', onPointerMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onCancel, true);
        window.removeEventListener('keydown', onKey, true);
        window.removeEventListener('contextmenu', onContextMenu, true);
        window.removeEventListener('blur', finish);
        window.clearInterval(timer);
        stop.current = null;
        if (!started) return;
        started = false;
        if (areaRef.current?.hasPointerCapture?.(pointerId)) areaRef.current.releasePointerCapture(pointerId);
        document.body.classList.remove('tree-dragging');
        setDrag(null);
        // The dragged row takes the focus, which makes it the tree's tab stop.
        document.getElementById(`tree-${key}`)?.focus();
      }

      window.addEventListener('pointermove', onPointerMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onCancel, true);
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('contextmenu', onContextMenu, true);
      window.addEventListener('blur', finish);
      stop.current = finish;
    },
    [areaRef],
  );

  const areaProps = {
    onPointerDownCapture(e: PointerEvent<HTMLDivElement>): void {
      stop.current?.();
      dragged.current = false;
      const target = e.target as Element;
      // The row is the handle; its chevron and "..." button are not. Session rows have no block of their own.
      if (target.closest('.tree-chevron, .node-menu')) return;
      const key = target.closest('.tree-node:not(.session-node)')?.parentElement?.dataset.block;
      if (key === undefined) return;
      if (e.button !== 0 || e.pointerType === 'touch' || !e.isPrimary || (e.ctrlKey && isMacPlatform())) return;
      follow(key, e.pointerId, e.clientY);
    },
    onKeyDownCapture(_e: KeyboardEvent<HTMLDivElement>): void {
      dragged.current = false;
    },
  };

  return { areaProps, drag, isClick: (): boolean => !dragged.current };
}
