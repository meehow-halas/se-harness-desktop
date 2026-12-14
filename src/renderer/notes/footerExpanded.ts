// The review notes footer's expanded state (060): one value for every footer (Changes and Files). It is stored in the
// ui_state store, so it survives a restart and a pane switch; a change in one mounted footer reaches the others at once.
import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'review.footerExpanded';
const EVENT = 'seh:review-footer-expanded';

// Reads the stored value; null when there is none or the store is not reachable (the footer then stays collapsed).
function readStored(): Promise<boolean | null> {
  try {
    return Promise.resolve(window.seh.uiState.get(KEY)).then(
      (value) => (typeof value === 'boolean' ? value : null),
      () => null,
    );
  } catch {
    return Promise.resolve(null);
  }
}

function store(value: boolean): void {
  try {
    window.seh.uiState.set(KEY, value).catch(() => undefined);
  } catch {
    // The store is not reachable: the value holds for this window only.
  }
}

// Sets the shared value for every mounted footer and stores it (also used by the palette, outside the footers).
export function setFooterExpanded(next: boolean): void {
  window.dispatchEvent(new CustomEvent<boolean>(EVENT, { detail: next }));
  store(next);
}

export function useFooterExpanded(): [boolean, (next: boolean) => void] {
  const [expanded, setLocal] = useState(false);
  // Set by a toggle: a stored value read after it is stale and is ignored.
  const touched = useRef(false);

  useEffect(() => {
    let live = true;
    const onChange = (e: Event) => setLocal((e as CustomEvent<boolean>).detail);
    window.addEventListener(EVENT, onChange);
    void readStored().then((value) => {
      if (live && value !== null && !touched.current) setLocal(value);
    });
    return () => {
      live = false;
      window.removeEventListener(EVENT, onChange);
    };
  }, []);

  const set = useCallback((next: boolean) => {
    touched.current = true;
    setLocal(next);
    setFooterExpanded(next);
  }, []);

  return [expanded, set];
}
