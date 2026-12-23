import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { shellScopeKey } from '../../shared/shellScope';
import type { SehSnapshotDto, SehTaskContextDto } from '../../shared/sehTasks';
import { reasonOf } from '../projects/reasonOf';

// The seh project of one view's scope (099), kept current: the config and task files are watched by the main process,
// so a config created later, a changed status or a removed file arrive without a manual refresh.

export interface SehTasksState {
  // null while the first read is in flight, or after it failed.
  snapshot: SehSnapshotDto | null;
  // Why the read failed.
  error: string | null;
  refresh(): Promise<void>;
}

export function useSehTasks(scope: ShellScopeDto | null): SehTasksState {
  const key = scope === null ? null : shellScopeKey({ kind: scope.kind, id: scope.id });
  const [read, setRead] = useState<{ key: string; snapshot: SehSnapshotDto | null; error: string | null } | null>(null);
  const loadRef = useRef<() => Promise<void>>(async () => undefined);
  const kind = scope?.kind;
  const id = scope?.id;

  useEffect(() => {
    if (kind === undefined || id === undefined || key === null) return;
    const target: ShellScopeDto = { kind, id };
    const api = window.seh.tasks;
    let cancelled = false;
    // Only the newest read is applied.
    let latest = 0;
    const load = async (): Promise<void> => {
      latest += 1;
      const mine = latest;
      try {
        const snapshot = await api.list(target);
        if (!cancelled && mine === latest) setRead({ key, snapshot, error: null });
      } catch (err) {
        if (!cancelled && mine === latest) setRead((prev) => ({ key, snapshot: prev?.key === key ? prev.snapshot : null, error: reasonOf(err) }));
      }
    };
    loadRef.current = load;
    const stop = api.onChanged((event) => {
      if (event.scopeKey === key) void load();
    });
    // Watched first, so a change made between the two is not missed.
    void api
      .watch(target)
      .catch(() => undefined)
      .then(() => (cancelled ? undefined : load()));
    return () => {
      cancelled = true;
      stop();
      void api.unwatch(target).catch(() => undefined);
    };
  }, [key, kind, id]);

  const current = read !== null && read.key === key ? read : null;
  const refresh = useCallback(() => loadRef.current(), []);
  return { snapshot: current?.snapshot ?? null, error: current?.error ?? null, refresh };
}

export interface SehTaskContextState {
  context: SehTaskContextDto | null;
  failed: boolean;
}

// The open sessions of the project's tasks and the workspaces a new one can start in (100). Read again with every new
// snapshot and whenever `revision` changes (a session or workspace changed). `context` is null until it is read; a
// failed read keeps the last answer.
export function useSehTaskContext(scope: ShellScopeDto | null, snapshot: SehSnapshotDto | null, revision: unknown): SehTaskContextState {
  const key = scope === null ? null : shellScopeKey({ kind: scope.kind, id: scope.id });
  const [read, setRead] = useState<{ key: string; context: SehTaskContextDto | null; failed: boolean } | null>(null);
  const kind = scope?.kind;
  const id = scope?.id;
  const inSeh = snapshot?.state === 'ok';
  useEffect(() => {
    if (kind === undefined || id === undefined || key === null || !inSeh) return;
    let cancelled = false;
    window.seh.tasks.context({ kind, id }).then(
      (context) => {
        if (!cancelled) setRead({ key, context, failed: false });
      },
      () => {
        if (!cancelled) setRead((last) => ({ key, context: last?.key === key ? last.context : null, failed: true }));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, kind, id, inSeh, snapshot, revision]);
  return read !== null && read.key === key ? read : { context: null, failed: false };
}
