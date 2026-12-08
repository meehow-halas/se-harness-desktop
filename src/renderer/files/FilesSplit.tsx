import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { KEY_STEP_PCT, MAX_WIDTH_PCT, MIN_WIDTH_PCT } from '../shells/sessionLayout';
import { STRINGS } from '../projects/strings';
import { PREVIEW_SPLIT_KEY, clampSplitForWidth, parsePreviewSplit, splitFromPointer, DEFAULT_PREVIEW_SPLIT_PCT } from './previewSplit';

// The Files area's two columns (032): the previewer on the left, the tree on the right. The splitter moves by pointer
// and by arrow keys; the chosen value is saved in the settings store and read back on the next launch.
export function FilesSplit({ preview, tree }: { preview: ReactNode; tree: ReactNode }) {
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

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragging.current || bodyRef.current === null) return;
    const rect = bodyRef.current.getBoundingClientRect();
    setStored(splitFromPointer(rect.left, rect.width, e.clientX));
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!dragging.current) return;
    dragging.current = false;
    e.currentTarget.releasePointerCapture(e.pointerId);
    save(clampSplitForWidth(stored, bodyWidth));
  }

  return (
    <div className="files-split" ref={bodyRef}>
      <div className="files-split__preview" style={{ width: `${pct}%` }}>
        {preview}
      </div>
      <div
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
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      <div className="files-split__tree">{tree}</div>
    </div>
  );
}
