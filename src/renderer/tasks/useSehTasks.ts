import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  // In a seh directory (111): the project being switched to is shown empty until its tasks are read.
  switching: boolean;
  choose(name: string): void;
}

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

// The last answer of each view (134), in memory while the app runs: a view seen before shows it at once and reads
// again behind it. A read error is not held: it describes a read, not the list.
const heldLists = new Map<string, SehSnapshotDto>();
const heldContexts = new Map<string, SehTaskContextDto>();

// Forgets the held lists, between tests.
export function forgetHeldTasks(): void {
  heldLists.clear();
  heldContexts.clear();
}

// The snapshot names its project, so the previous one's rows are never shown under the chosen name.
function switchingTo(snapshot: Snapshot, name: string): Snapshot {
  const seh = snapshot.seh as NonNullable<Snapshot['seh']>;
  return { ...snapshot, tracker: null, tasks: [], items: undefined, groups: [], configError: null, folderErrors: [], unreadable: false, seh: { ...seh, project: name, taskDir: '', configErrors: [] } };
}

export function useSehTasks(scope: ShellScopeDto | null): SehTasksState {
  const key = scope === null ? null : shellScopeKey({ kind: scope.kind, id: scope.id });
  const [read, setRead] = useState<{ key: string; snapshot: SehSnapshotDto | null; error: string | null } | null>(null);
  const loadRef = useRef<() => Promise<void>>(async () => undefined);
  const [pending, setPending] = useState<{ key: string; name: string } | null>(null);
  // The choice the main process has answered: a read started after that settles it, whatever it shows.
  const answered = useRef<string | null>(null);
  // The views whose chosen project is not read yet: a view left in that state keeps no list of the project it left.
  const unread = useRef(new Map<string, string>());
  const kind = scope?.kind;
  const id = scope?.id;
  // Another view: what the last one read, its error included, is not kept for a return to it.
  if (read !== null && read.key !== key) setRead(null);

  useEffect(() => {
    if (kind === undefined || id === undefined || key === null) return;
    const target: ShellScopeDto = { kind, id };
    const api = window.seh.tasks;
    let cancelled = false;
    // Only the newest read is applied.
    let latest = 0;
    let newest: Promise<void> = Promise.resolve();
    // A read overtaken by another ends with it, so `refresh` never resolves before the list is current.
    const load = (): Promise<void> => (newest = read());
    const read = async (): Promise<void> => {
      latest += 1;
      const mine = latest;
      const settled = answered.current;
      try {
        const snapshot = await api.list(target);
        if (cancelled) return;
        if (mine !== latest) return newest;
        heldLists.set(key, snapshot);
        setRead({ key, snapshot, error: null });
        const seh = snapshot.state === 'ok' ? snapshot.seh : undefined;
        const chosen = unread.current.get(key);
        if (chosen === settled || chosen === seh?.project) unread.current.delete(key);
        // Arrived, or the chosen project is not there to wait for any more.
        setPending((p) => (p !== null && (p.name === settled || seh === undefined || seh.project === p.name || !seh.projects.some((x) => x.name === p.name)) ? null : p));
      } catch (err) {
        if (!cancelled && mine === latest) setRead({ key, snapshot: heldLists.get(key) ?? null, error: reasonOf(err) });
      }
    };
    const left = unread.current;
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
      if (left.has(key)) heldLists.delete(key);
      stop();
      void api.unwatch(target).catch(() => undefined);
    };
  }, [key, kind, id]);

  const current = read !== null && read.key === key ? read : null;
  const refresh = useCallback(() => loadRef.current(), []);
  const choose = useCallback(
    (name: string): void => {
      if (kind === undefined || id === undefined || key === null) return;
      answered.current = null;
      unread.current.set(key, name);
      setPending({ key, name });
      void window.seh.tasks
        .chooseProject({ kind, id }, name)
        // A refused choice is read like any other answer: the view shows the project that stands.
        .catch(() => undefined)
        .then(() => {
          answered.current = name;
          return loadRef.current();
        });
    },
    [key, kind, id],
  );
  const held = current?.snapshot ?? (key === null ? null : (heldLists.get(key) ?? null));
  const switching = held?.state === 'ok' && held.seh !== undefined && pending !== null && pending.key === key && held.seh.project !== pending.name;
  const snapshot = useMemo(() => (switching && pending !== null ? switchingTo(held as Snapshot, pending.name) : held), [switching, held, pending]);
  return { snapshot, error: current?.error ?? null, refresh, switching, choose };
}

export interface SehTaskContextState {
  context: SehTaskContextDto | null;
  failed: boolean;
}

// The open sessions of the project's tasks and the workspaces a new one can start in (100). Read again with every new
// snapshot and whenever `revision` changes (a session or workspace changed). `context` is null until a view's first
// read; a view seen before has its last one (134), and a failed read keeps it.
export function useSehTaskContext(scope: ShellScopeDto | null, snapshot: SehSnapshotDto | null, revision: unknown): SehTaskContextState {
  const key = scope === null ? null : shellScopeKey({ kind: scope.kind, id: scope.id });
  const [read, setRead] = useState<{ key: string; context: SehTaskContextDto | null; failed: boolean } | null>(null);
  const kind = scope?.kind;
  const id = scope?.id;
  const inSeh = snapshot?.state === 'ok';
  // Held per seh project too: task keys repeat across projects.
  const heldKey = `${key}\0${snapshot?.state === 'ok' ? (snapshot.seh?.project ?? '') : ''}`;
  if (read !== null && read.key !== heldKey) setRead(null);
  useEffect(() => {
    if (kind === undefined || id === undefined || key === null || !inSeh) return;
    let cancelled = false;
    window.seh.tasks.context({ kind, id }).then(
      (context) => {
        if (cancelled) return;
        heldContexts.set(heldKey, context);
        setRead({ key: heldKey, context, failed: false });
      },
      () => {
        if (!cancelled) setRead({ key: heldKey, context: heldContexts.get(heldKey) ?? null, failed: true });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, kind, id, inSeh, snapshot, revision, heldKey]);
  if (read !== null && read.key === heldKey) return read;
  return { context: heldContexts.get(heldKey) ?? null, failed: false };
}
