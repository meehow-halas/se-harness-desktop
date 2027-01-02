import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SessionDto, WorkspaceDto } from '../../shared/api';
import { VISIT_AFTER_MS, VISITS_KEY, parseVisits, visited, visitMarks, type VisitMarks, type VisitRef, type VisitState } from './visitHistory';

interface VisitSources {
  // Workspaces by id of every project whose list was read.
  projectOf: ReadonlyMap<string, string>;
  allProjectsRead: boolean;
  sessions: Readonly<Record<string, readonly SessionDto[]>>;
}

const NO_SOURCES: VisitSources = { projectOf: new Map(), allProjectsRead: false, sessions: {} };

// The visit history (135): loaded once from ui_state, saved on every visit. A failed read or save is silent.
export function useVisitHistory(input: {
  // The session on screen.
  open: Pick<SessionDto, 'id' | 'workspaceId'> | null;
  projects: readonly { id: string }[];
  // The lists of the shown project; they are newer than what this hook reads itself.
  shownProjectId: string | null;
  shownWorkspaces: readonly WorkspaceDto[];
  sessionsByWorkspace: Readonly<Record<string, readonly SessionDto[]>>;
  // Changes when sessions or workspaces may have changed, so the other projects are read again.
  revision: unknown;
}): { history: readonly VisitRef[]; marks: VisitMarks; recordOpen(): void } {
  const { open, projects, shownProjectId, shownWorkspaces, sessionsByWorkspace, revision } = input;
  const openId = open?.id ?? null;
  const [history, setHistory] = useState<readonly VisitRef[]>([]);
  // The stored history, null until it is read; visits made before that are merged on top of it.
  const stored = useRef<VisitRef[] | null>(null);
  const early = useRef<VisitRef[]>([]);
  const openRef = useRef(open);
  openRef.current = open;

  const save = useCallback((next: VisitRef[]) => {
    stored.current = next;
    setHistory(next);
    void window.seh.uiState.set(VISITS_KEY, next.map((v) => ({ ...v }))).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loaded = (value: unknown) => {
      if (cancelled) return;
      const merged = early.current.reduce(visited, parseVisits(value));
      if (early.current.length > 0) save(merged);
      else {
        stored.current = merged;
        setHistory(merged);
      }
      early.current = [];
    };
    void Promise.resolve(window.seh.uiState.get(VISITS_KEY)).then(loaded, () => loaded(null));
    return () => {
      cancelled = true;
    };
  }, [save]);

  const recordOpen = useCallback(() => {
    const session = openRef.current;
    if (session === null) return;
    const ref = { sessionId: session.id, workspaceId: session.workspaceId };
    // Kept oldest first, so that the load can replay them on top of the stored history.
    if (stored.current === null) early.current = [...early.current.filter((v) => v.sessionId !== ref.sessionId), ref];
    else if (stored.current[0]?.sessionId !== ref.sessionId) save(visited(stored.current, ref));
  }, [save]);

  useEffect(() => {
    if (openId === null) return;
    const timer = window.setTimeout(recordOpen, VISIT_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [openId, recordOpen]);

  // Every project's workspaces, and the sessions of the workspaces in the history: also for projects never expanded.
  const [sources, setSources] = useState<VisitSources>(NO_SOURCES);
  const projectIds = projects.map((p) => p.id).join(' ');
  const workspaceIds = [...new Set(history.map((v) => v.workspaceId))].sort().join(' ');
  const historyIds = history.map((v) => v.sessionId).sort().join(' ');
  useEffect(() => {
    if (workspaceIds === '') return;
    let cancelled = false;
    void (async () => {
      const ids = projectIds === '' ? [] : projectIds.split(' ');
      const lists = await Promise.allSettled(ids.map(async (id) => window.seh.projects.listWorkspaces(id)));
      const projectOf = new Map<string, string>();
      lists.forEach((list, at) => {
        if (list.status === 'fulfilled') for (const ws of list.value) projectOf.set(ws.id, ids[at]!);
      });
      const wanted = workspaceIds.split(' ').filter((id) => projectOf.has(id));
      const read = await Promise.allSettled(wanted.map(async (id) => window.seh.sessions.list(id)));
      const sessions: Record<string, SessionDto[]> = {};
      read.forEach((list, at) => {
        if (list.status === 'fulfilled') sessions[wanted[at]!] = list.value;
      });
      if (!cancelled) setSources({ projectOf, allProjectsRead: lists.every((l) => l.status === 'fulfilled'), sessions });
    })();
    return () => {
      cancelled = true;
    };
  }, [projectIds, workspaceIds, historyIds, revision]);

  const marks = useMemo(() => {
    const live = new Set(projects.map((p) => p.id));
    const projectOf = (workspaceId: string): string | undefined =>
      shownWorkspaces.some((w) => w.id === workspaceId) ? (shownProjectId ?? undefined) : sources.projectOf.get(workspaceId);
    const stateOf = (ref: VisitRef): VisitState => {
      const project = projectOf(ref.workspaceId);
      if (project === undefined) return sources.allProjectsRead ? 'gone' : 'unknown';
      // The shown project's list no longer has it, or its project is gone.
      if (!live.has(project)) return 'gone';
      if (project === shownProjectId && !shownWorkspaces.some((w) => w.id === ref.workspaceId)) return 'gone';
      const list = sessionsByWorkspace[ref.workspaceId] ?? sources.sessions[ref.workspaceId];
      if (list === undefined) return 'unknown';
      return list.some((s) => s.id === ref.sessionId) ? 'present' : 'gone';
    };
    return visitMarks({ history, openId, stateOf, projectOf });
  }, [history, openId, projects, shownProjectId, shownWorkspaces, sessionsByWorkspace, sources]);

  return { history, marks, recordOpen };
}
