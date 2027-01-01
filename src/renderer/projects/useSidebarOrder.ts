import { useCallback, useRef, useState } from 'react';
import { NO_SIDEBAR_ORDER, SIDEBAR_ORDER_KEY, sidebarOrderFrom, type SidebarOrder } from '../../shared/sidebarOrder';

// The sidebar order as the view holds it (131): shown at once, saved behind, and put back when it cannot be saved.
export function useSidebarOrder() {
  const [order, setOrder] = useState<SidebarOrder>(NO_SIDEBAR_ORDER);
  const current = useRef(order);
  // The last order the store is known to hold: what a failed save goes back to.
  const saved = useRef(order);
  const latestSave = useRef(0);
  // The save that `saved` came from: an older answer arriving late does not replace a newer one.
  const savedSave = useRef(0);

  const show = useCallback((next: SidebarOrder) => {
    current.current = next;
    setOrder(next);
  }, []);

  // The value read from the store.
  const restore = useCallback(
    (value: unknown) => {
      saved.current = sidebarOrderFrom(value);
      show(saved.current);
    },
    [show],
  );

  // `onRevert` runs just before the saved order is shown again.
  const save = useCallback(
    async (change: (order: SidebarOrder) => SidebarOrder, onRevert: () => void): Promise<void> => {
      const next = change(current.current);
      const id = ++latestSave.current;
      show(next);
      try {
        await window.seh.uiState.set(SIDEBAR_ORDER_KEY, {
          projects: [...next.projects],
          workspaces: Object.fromEntries(Object.entries(next.workspaces).map(([key, ids]) => [key, [...ids]])),
        });
        if (id > savedSave.current) {
          saved.current = next;
          savedSave.current = id;
        }
      } catch (err) {
        // A later move carries the whole order: its own result decides.
        if (id !== latestSave.current) return;
        onRevert();
        show(saved.current);
        throw err;
      }
    },
    [show],
  );

  return { order, restore, save };
}
