import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

// The one toast region of the app (020 D6): fixed in the top-right corner, over the content, so a toast never moves the
// sidebar or the canvas. Toasts portal into it, so they stack in one place whichever view owns them. The region is a
// sibling of the content, not its parent: it must not become a flex item of the layout.
const ToastTargetContext = createContext<HTMLElement | null>(null);

export function useToastTarget(): HTMLElement | null {
  return useContext(ToastTargetContext);
}

export function ToastScope({ children }: { children: ReactNode }) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  return (
    <ToastTargetContext.Provider value={element}>
      {children}
      <div className="toast-region" ref={setElement} />
    </ToastTargetContext.Provider>
  );
}

export interface ToastPause {
  paused: boolean;
  bind: { onMouseEnter: () => void; onMouseLeave: () => void; onFocus: () => void; onBlur: () => void };
}

// Auto-dismiss pauses while the pointer is over a toast or focus is inside it (020 D7, WCAG 2.2.1). Hover and focus are
// tracked apart, so leaving one does not resume while the other holds. The flags are cleared only when no toast is
// shown: the element unmounted, so no mouseleave or blur will come. A toast replaced on the same element keeps them,
// since the pointer may still be on it.
export function useToastPause(active: boolean): ToastPause {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (active) return;
    setHovered(false);
    setFocused(false);
  }, [active]);
  return {
    paused: hovered || focused,
    bind: {
      onMouseEnter: () => setHovered(true),
      onMouseLeave: () => setHovered(false),
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    },
  };
}
