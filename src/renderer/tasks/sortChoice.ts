import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { DEFAULT_SORT, parseSort, type SortChoice } from './taskSort';

// The sort of every Tasks view (125): one value for the app, in ui_state. It is read once, so a choice that could not be
// saved still holds until the app is closed.

const KEY = 'tasks.sort';

let choice: SortChoice | null = null;
let reading = false;
const listeners = new Set<() => void>();

function publish(next: SortChoice): void {
  choice = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function read(): void {
  if (choice !== null || reading) return;
  reading = true;
  void Promise.resolve()
    .then(() => window.seh.uiState.get(KEY))
    .then(parseSort, () => DEFAULT_SORT)
    .then((stored) => {
      reading = false;
      if (choice === null) publish(stored);
    });
}

function store(next: SortChoice): void {
  publish(next);
  // Not saved: it holds in memory.
  void Promise.resolve()
    .then(() => window.seh.uiState.set(KEY, { ...next }))
    .catch(() => undefined);
}

// For tests: what a restart of the app forgets.
export function forgetSortChoice(): void {
  choice = null;
  reading = false;
}

// null until the saved choice is read.
export function useSortChoice(): [SortChoice | null, (next: SortChoice) => void] {
  const current = useSyncExternalStore(subscribe, () => choice);
  useEffect(read, []);
  return [current, useCallback(store, [])];
}
