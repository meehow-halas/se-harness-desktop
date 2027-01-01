import { useLayoutEffect, useRef, useState, type HTMLAttributes, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';

// --space-4: the distance from the pointer on each axis, so the resize cursor does not cover the tooltip.
const OFFSET_PX = 16;

// Below and right of the pointer; on the other side where it would cross that edge; always inside the window.
export function dragTipPosition(
  pointer: { x: number; y: number },
  size: { width: number; height: number },
  view: { width: number; height: number },
): { left: number; top: number } {
  const place = (at: number, length: number, limit: number): number => {
    const after = at + OFFSET_PX;
    const wanted = after + length > limit ? at - OFFSET_PX - length : after;
    return Math.max(0, Math.min(wanted, limit - length));
  };
  return { left: place(pointer.x, size.width, view.width), top: place(pointer.y, size.height, view.height) };
}

interface Tip {
  x: number;
  y: number;
  pct: number;
}

// Rendered on the body: the panes would clip it. Visual only, the separator already exposes its value.
function DragTip({ x, y, pct }: Tip) {
  const ref = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const root = document.documentElement;
    const { left, top } = dragTipPosition({ x, y }, { width: el.offsetWidth, height: el.offsetHeight }, { width: root.clientWidth, height: root.clientHeight });
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  });
  return (
    <div ref={ref} className="tooltip drag-tooltip" aria-hidden="true">
      {`${Math.round(pct)}%`}
    </div>
  );
}

type Props = Omit<HTMLAttributes<HTMLDivElement>, 'onPointerMove'> & {
  // Handles a pointer move; returns the right section's width on screen while dragging, else null (no tooltip).
  onDragMove: (e: PointerEvent<HTMLDivElement>) => number | null;
};

// A splitter that shows the right section's percent next to the pointer while it is dragged (133). The tooltip is its
// own state, so it goes away with the splitter.
export function DragSplitter({ onDragMove, onPointerUp, onPointerCancel, onLostPointerCapture, ...props }: Props) {
  const [tip, setTip] = useState<Tip | null>(null);
  return (
    <>
      <div
        {...props}
        onPointerMove={(e) => {
          const pct = onDragMove(e);
          if (pct !== null) setTip({ x: e.clientX, y: e.clientY, pct });
        }}
        onPointerUp={(e) => {
          setTip(null);
          onPointerUp?.(e);
        }}
        onPointerCancel={(e) => {
          setTip(null);
          onPointerCancel?.(e);
        }}
        onLostPointerCapture={(e) => {
          setTip(null);
          onLostPointerCapture?.(e);
        }}
      />
      {tip === null ? null : createPortal(<DragTip {...tip} />, document.body)}
    </>
  );
}
