import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

// The commit form of one Changes view. In a seh view it is kept per project and worktree while the app runs (113), so
// a commit that is running or has failed is found again; elsewhere it ends with the view, as before.

export type ActionKind = 'commit' | 'push' | 'commitPush';

export interface CommitFormState {
  message: string;
  form: ActionKind | null;
  busy: ActionKind | null;
  error: string | null;
  // A success not yet announced by a mounted view.
  done: ActionKind | null;
}

const EMPTY: CommitFormState = { message: '', form: null, busy: null, error: null, done: null };
const kept = new Map<string, CommitFormState>();
const listeners = new Set<() => void>();
let local = 0;

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useCommitState(key: string, keep: boolean): { state: CommitFormState; read(): CommitFormState; set(patch: Partial<CommitFormState>): void } {
  const [own] = useState(() => `local:${(local += 1)}`);
  const at = keep ? key : own;
  const state = useSyncExternalStore(subscribe, () => kept.get(at) ?? EMPTY);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      kept.delete(own);
    };
  }, [own]);
  const read = (): CommitFormState => kept.get(at) ?? EMPTY;
  const set = (patch: Partial<CommitFormState>): void => {
    // A view that is gone and keeps nothing has nothing to write to.
    if (!keep && !mounted.current) return;
    kept.set(at, { ...read(), ...patch });
    for (const listener of listeners) listener();
  };
  return { state, read, set };
}

// A view that returns to its starting place takes the typed message with it, unless one is there already (124).
export function moveCommitMessage(from: string, to: string): void {
  const held = kept.get(from);
  if (held === undefined || held.message === '' || (kept.get(to)?.message ?? '') !== '') return;
  kept.set(to, { ...(kept.get(to) ?? EMPTY), message: held.message });
  kept.set(from, { ...held, message: '' });
  for (const listener of listeners) listener();
}
