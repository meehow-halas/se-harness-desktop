import { useEffect, useSyncExternalStore } from 'react';
import { DEFAULT_PANE_ORDER, PANE_ORDER_KEY, movePaneKind, paneOrderFrom } from './paneOrder';
import type { PaneKind } from './sessionLayout';

// The tab order held once for the app (118): read once, shared by every side pane, kept when a view unmounts.
export interface PaneOrderState {
  // false until the stored order was read; the strip shows no label before that.
  ready: boolean;
  order: readonly PaneKind[];
}

const INITIAL: PaneOrderState = { ready: false, order: DEFAULT_PANE_ORDER };

let state = INITIAL;
// The last order the settings store is known to hold: what a failed save goes back to.
let saved: readonly PaneKind[] = DEFAULT_PANE_ORDER;
let loading = false;
let latestSave = 0;
// The save that `saved` came from: an older answer arriving late does not replace a newer one.
let savedSave = 0;
const listeners = new Set<() => void>();

function set(next: PaneOrderState): void {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function snapshot(): PaneOrderState {
  return state;
}

function load(): void {
  if (loading) return;
  loading = true;
  const done = (value: unknown): void => {
    saved = paneOrderFrom(value);
    set({ ready: true, order: saved });
  };
  // An order that cannot be read is the default one, with no message.
  void Promise.resolve()
    .then(() => window.seh.settings.get(PANE_ORDER_KEY, null))
    .then(done, () => done(null));
}

// Moves a tab among the visible ones and saves the order. Rejects when it cannot be saved, after going back.
export async function movePaneTab(visible: readonly PaneKind[], moved: PaneKind, gap: number): Promise<void> {
  if (!state.ready) return;
  const next = movePaneKind(state.order, visible, moved, gap);
  if (next === null) return;
  const save = ++latestSave;
  set({ ready: true, order: next });
  try {
    await window.seh.settings.set(PANE_ORDER_KEY, next);
    if (save > savedSave) {
      saved = next;
      savedSave = save;
    }
  } catch (err) {
    // A later move carries the whole order: its own result decides.
    if (save !== latestSave) return;
    set({ ready: true, order: saved });
    throw err;
  }
}

export function usePaneOrder(): PaneOrderState {
  useEffect(load, []);
  return useSyncExternalStore(subscribe, snapshot);
}

// For tests: as at app start.
export function resetPaneOrder(): void {
  state = INITIAL;
  saved = DEFAULT_PANE_ORDER;
  loading = false;
  latestSave = 0;
  savedSave = 0;
}
