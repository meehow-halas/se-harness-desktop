import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { KEY_STEP_PCT, MAX_WIDTH_PCT, MIN_WIDTH_PCT } from '../shells/sessionLayout';
import { DragSplitter } from '../ui/DragSplitter';
import { STRINGS } from '../projects/strings';
import { FIND_EVENT, FindBar } from '../find/FindBar';
import { PREVIEW_SPLIT_KEY, clampSplitForWidth, parsePreviewSplit, splitFromPointer, DEFAULT_PREVIEW_SPLIT_PCT } from './previewSplit';

// The Files area's two columns (032): the previewer on the left, the tree on the right. The splitter moves by pointer
// and by arrow keys; the chosen value is saved in the settings store and read back on the next launch.
export function FilesSplit({ preview, tree, documentKey = null }: { preview: ReactNode; tree: ReactNode; documentKey?: string | null }) {
  // The find field of the shown document (120): 0 when closed, grows with each request.
  const [find, setFind] = useState(0);
  const previewRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => setFind(0), [documentKey]);
  useEffect(() => {
    const el = previewRef.current;
    if (el === null) return;
    const open = (): void => setFind((n) => n + 1);
    el.addEventListener(FIND_EVENT, open);
    return () => el.removeEventListener(FIND_EVENT, open);
  }, []);
  const roots = (): HTMLElement[] => Array.from(previewRef.current?.querySelectorAll<HTMLElement>('[data-find-text]') ?? []);
  function closeFind(): void {
    previewRef.current?.querySelector<HTMLElement>('.files-preview__content')?.focus();
    setFind(0);
  }
  const [stored, setStored] = useState(DEFAULT_PREVIEW_SPLIT_PCT);
  const [bodyWidth, setBodyWidth] = useState(0);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const dragging = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void window.seh.settings
      .get(PREVIEW_SPLIT_KEY, DEFAULT_PREVIEW_SPLIT_PCT)
      .then((value) => {
        if (!cancelled) setStored(parsePreviewSplit(value));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const el = bodyRef.current;
    if (el === null) return;
    const update = () => setBodyWidth(el.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // The value on screen: the stored split, narrowed to what this width allows.
  const pct = clampSplitForWidth(stored, bodyWidth);

  function save(next: number) {
    setStored(next);
    void window.seh.settings.set(PREVIEW_SPLIT_KEY, next).catch(() => undefined);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const delta = e.key === 'ArrowLeft' ? -KEY_STEP_PCT : KEY_STEP_PCT;
    save(clampSplitForWidth(pct + delta, bodyWidth));
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  // Returns the right column's share for the drag tooltip (133).
  function onDragMove(e: PointerEvent<HTMLDivElement>): number | null {
    if (!dragging.current || bodyRef.current === null) return null;
    const rect = bodyRef.current.getBoundingClientRect();
    const next = splitFromPointer(rect.left, rect.width, e.clientX);
    setStored(next);
    return 100 - next;
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!dragging.current) return;
    dragging.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
    save(clampSplitForWidth(stored, bodyWidth));
  }

  return (
    <div className="files-split" ref={bodyRef}>
      <div className="files-split__preview" ref={previewRef} style={{ width: `${pct}%` }}>
        {preview}
        {find > 0 ? <FindBar hostRef={previewRef} viewport=".files-preview__content" roots={roots} label={STRINGS.find.inDocument} signal={find} onClose={closeFind} /> : null}
      </div>
      <DragSplitter
        role="separator"
        aria-orientation="vertical"
        aria-label={STRINGS.files.previewSplitter}
        aria-valuenow={Math.round(pct)}
        aria-valuemin={MIN_WIDTH_PCT}
        aria-valuemax={MAX_WIDTH_PCT}
        tabIndex={0}
        className="open-view__splitter"
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onDragMove={onDragMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onLostPointerCapture={onPointerUp}
      />
      <div className="files-split__tree">{tree}</div>
    </div>
  );
}
