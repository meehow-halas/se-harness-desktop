import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CursorHooksOfferDto,
  FrameGeometryDto,
  HarnessProfileDto,
  CostAggregateDto,
  ProjectDto,
  SessionDto,
  StatusAggregateDto,
  StatusSummaryDto,
  WorkspaceDto,
} from '../../shared/api';
import type { OpenRequestDto } from '../../shared/notifications';
import { StatusBadge } from '../status/StatusBadge';
import { staleById, statusById } from '../status/snapshot';
import { ANNOUNCE_BATCH_MS, announcementFor, type StatusNotice } from '../status/announce';
import { columnsFor, findFreePosition, frameWidthForColumns, minFrameHeight, frameHeightForRows, NEW_FRAME_COLUMNS, snap } from '../../shared/canvasLayout';
import { TerminalView, type TerminalHandle } from '../terminal/TerminalView';
import { SCREEN_READER_KEY, screenReaderModeOn } from '../terminal/screenReader';
import { chordFor, isMacPlatform } from '../terminal/chords';
import { endedBannerText, lifecycleText, type SessionTileAction } from '../sessions/SessionTile';
import { pendingNotices, sendFailedText } from '../sessions/orchestrationView';
import { LostView } from '../sessions/LostView';
import { HistorySearchPanel } from '../sessions/HistorySearchPanel';
import { DeleteProjectDialog, DeleteSessionDialog, DeleteWorkspaceDialog, EndSessionDialog, NewSessionDialog, RenameSessionDialog } from '../sessions/SessionDialogs';
import { CursorRemovalDialog, type CursorRemovalItem } from './CursorRemovalDialog';
import { ProjectDetailsView } from './ProjectDetailsView';
import { Canvas } from './Canvas';
import { CostValue, costDescId } from '../cost/CostValue';
import { TreeStatus, treeStatusDescId } from '../status/TreeStatus';
import { useCostSummaries, valueFor } from '../cost/useCostSummary';
import { CursorHooksConsentDialog } from '../status/CursorHooksConsentDialog';
import { centreOn, DEFAULT_VIEW, visibleWorld, type CanvasView } from './canvasView';
import { PositionDialog, ProjectDialog, WorkspaceDialog, type PositionValues } from './dialogs';
import { STRINGS } from './strings';

// Persisted UI state keys (001 ui_state): selection, expansion, tree width, per-project canvas view.
const KEY_SELECTED = 'projects.selected';
const KEY_EXPANDED = 'projects.expanded';
const KEY_TREE_WIDTH = 'projects.treeWidth';
const viewKey = (projectId: string): string => `canvas.view.${projectId}`;

const DEFAULT_TREE_WIDTH = 280;

// A workspace selection carries its project, so the right project is known before its workspaces load.
type Selection = { kind: 'project'; id: string } | { kind: 'workspace'; id: string; projectId: string } | null;

type Dialog =
  | { kind: 'newProject' }
  | { kind: 'editProject'; project: ProjectDto }
  | { kind: 'newWorkspace'; project: ProjectDto }
  | { kind: 'editWorkspace'; project: ProjectDto; workspace: WorkspaceDto }
  | { kind: 'position'; workspace: WorkspaceDto }
  // Delete workspace (soft, 014) and delete project permanently (014).
  | { kind: 'deleteWorkspace'; origin: 'tree' | 'frame'; workspace: WorkspaceDto; sessionCount: number; runningNames: string[] }
  | { kind: 'deleteProject'; project: ProjectDto }
  | null;

// Session dialogs (006): New session, Rename, End session.
type SessionDialog =
  | { kind: 'new'; workspace: WorkspaceDto }
  | { kind: 'rename'; session: SessionDto }
  | { kind: 'end'; session: SessionDto }
  | { kind: 'delete'; session: SessionDto }
  | null;

function isCanvasView(value: unknown): value is CanvasView {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.panX === 'number' && typeof v.panY === 'number' && typeof v.zoom === 'number';
}

// Empty status and cost slots keep the node size fixed (004 D: slots reserved for 011 and 015).
// Stable empty values for the status props, so memoised children do not see a new object on every render.
const NO_UNREAD: readonly string[] = [];
const NO_WORKSPACE_STATUS: Record<string, StatusAggregateDto> = {};

// The status slot (011) and the cost slot (015) of a tree node.
function TreeSlots(props: {
  node: string;
  sessionCount: number | null;
  agg: StatusAggregateDto | undefined;
  loading: boolean;
  statusDescId: string;
  cost: CostAggregateDto | undefined;
  costError: boolean;
  descId: string;
}) {
  return (
    <>
      <TreeStatus node={props.node} sessionCount={props.sessionCount} agg={props.agg} loading={props.loading} descId={props.statusDescId} />
      <CostValue className="tree-slot tree-slot-cost" agg={props.cost} error={props.costError} descId={props.descId} />
    </>
  );
}

function DirectoryWarning() {
  return (
    <span className="dir-warning" role="img" aria-label={STRINGS.directoryMissing} title={STRINGS.directoryMissing}>
      ⚠
    </span>
  );
}

function asSelection(value: unknown): Selection {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string') return null;
  if (v.kind === 'project') return { kind: 'project', id: v.id };
  if (v.kind === 'workspace' && typeof v.projectId === 'string') return { kind: 'workspace', id: v.id, projectId: v.projectId };
  return null;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export function ProjectsView() {
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [profiles, setProfiles] = useState<HarnessProfileDto[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [treeWidth, setTreeWidth] = useState(DEFAULT_TREE_WIDTH);
  const [views, setViews] = useState<Record<string, CanvasView>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  // Cursor status tracking consent (010 D1): set after a save that gives a Cursor harness a directory with no app entries.
  const [cursorOffer, setCursorOffer] = useState<{ projectName: string; directory: string; offer: CursorHooksOfferDto } | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  // Short confirmation or error with an optional Retry (004 States: toast on save success or failure).
  const [toast, setToast] = useState<{ text: string; retry: (() => void) | null; action?: { label: string; run: () => void } } | null>(null);
  useEffect(() => {
    if (!toast || toast.retry) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const [focusRequest, setFocusRequest] = useState<{ id: string; nonce: number } | null>(null);
  // Project whose workspace list is loaded; a restored workspace selection waits for it.
  const [workspacesFor, setWorkspacesFor] = useState<string | null>(null);
  const treeWidthRef = useRef(treeWidth);
  treeWidthRef.current = treeWidth;
  const dragCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => dragCleanup.current?.(), []);
  const [treeFocus, setTreeFocus] = useState<string | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  // Sessions of the loaded workspaces, their last thumbnails, and the one open terminal (006).
  const [sessionsByWorkspace, setSessionsByWorkspace] = useState<Record<string, SessionDto[]>>({});
  // DOM focus after a delete (014): set by the delete handlers, applied after the render.
  const [domFocus, setDomFocus] = useState<{ selector: string; nonce: number } | null>(null);
  useEffect(() => {
    if (domFocus === null) return;
    document.querySelector<HTMLElement>(domFocus.selector)?.focus();
  }, [domFocus]);

  // Delete workspace (014): the dialog lists the sessions that will stop. `origin` says where the delete started, which
  // decides where focus goes afterwards (the tree or the canvas frame).
  function openDeleteWorkspace(ws: WorkspaceDto, origin: 'tree' | 'frame') {
    const list = sessionsByWorkspace[ws.id] ?? [];
    setDialog({
      kind: 'deleteWorkspace',
      origin,
      workspace: ws,
      sessionCount: list.length,
      runningNames: list.filter((s) => s.status === 'running').map((s) => s.name),
    });
  }
  // Project details (014): the Archive section covers the canvas while it is open. The opener gets focus back on Back.
  const [detailsProjectId, setDetailsProjectId] = useState<string | null>(null);
  const [detailsSessionId, setDetailsSessionId] = useState<string | null>(null);
  const detailsOpener = useRef<HTMLElement | null>(null);
  const detailsProject = detailsProjectId === null ? null : (projects.find((p) => p.id === detailsProjectId) ?? null);
  function openDetails(projectId: string, sessionId: string | null = null) {
    detailsOpener.current = document.activeElement as HTMLElement | null;
    setDetailsSessionId(sessionId);
    setDetailsProjectId(projectId);
  }
  function closeDetails() {
    setDetailsProjectId(null);
    setDetailsSessionId(null);
    requestAnimationFrame(() => detailsOpener.current?.focus?.());
  }
  // The toast action after a delete (014): open the project details of the selected project.
  function detailsAction(): { label: string; run: () => void } | undefined {
    const id = selectedProject?.id;
    return id ? { label: 'Open project details', run: () => openDetails(id) } : undefined;
  }
  // Cursor hook removals after a project delete (014 step 5): one dialog per file, in order.
  const [cursorQueue, setCursorQueue] = useState<CursorRemovalItem[]>([]);
  const [cursorTotal, setCursorTotal] = useState(0);
  async function prepareCursorRemovals(directories: string[]) {
    const items: CursorRemovalItem[] = [];
    for (const directory of directories) {
      try {
        const offer = await window.seh.cursorHooks.offerRemoval(directory);
        if (offer.kind !== 'none') items.push({ directory, offer });
      } catch (err) {
        items.push({ directory, offer: { kind: 'error', path: directory, reason: err instanceof Error ? err.message : String(err), line: null } });
      }
    }
    setCursorTotal(items.length);
    setCursorQueue(items);
  }
  const [thumbnails, setThumbnails] = useState<Record<string, string | null>>({});
  const [openSession, setOpenSession] = useState<SessionDto | null>(null);
  // Screen reader mode (006 D11): the OS report or the Settings > General toggle. Off if neither can be read.
  const [screenReaderMode, setScreenReaderMode] = useState(false);
  useEffect(() => {
    let cancelled = false;
    Promise.all([window.seh.app.accessibilityEnabled(), window.seh.settings.get(SCREEN_READER_KEY, false)])
      .then(([osReports, stored]) => {
        if (!cancelled) setScreenReaderMode(screenReaderModeOn(osReports, stored === true));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const [sessionDialog, setSessionDialog] = useState<SessionDialog>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  // The open session as the list shows it now (status can change without a user action).
  const openNow = openSession ? (Object.values(sessionsByWorkspace).flat().find((s) => s.id === openSession.id) ?? openSession) : null;
  // Visible (011) = the open session and window focus. The main process clears unread marks only on becoming Visible.
  const openId = openSession?.id ?? null;
  useEffect(() => {
    const onFocus = () => void window.seh.status.setVisibility(openId, true).catch(() => undefined);
    const onBlur = () => void window.seh.status.setVisibility(openId, false).catch(() => undefined);
    void window.seh.status.setVisibility(openId, document.hasFocus()).catch(() => undefined);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      // Leaving the view (or unmounting) means nothing is Visible any more.
      void window.seh.status.setVisibility(null, false).catch(() => undefined);
    };
  }, [openId]);
  // A lost session has no terminal: focus starts on Back to canvas (006 D15).
  const backButton = useRef<HTMLButtonElement>(null);
  const terminalRef = useRef<TerminalHandle>(null);
  useEffect(() => {
    if (openNow?.status === 'lost') backButton.current?.focus();
  }, [openNow?.id, openNow?.status]);

  function onTileAction(session: SessionDto, action: SessionTileAction) {
    if (action === 'sendNow') {
      // Send now (016 D6): on failure the toast says why and the pending indicator stays (it is still queued).
      // Success is announced by the pending count going to zero (wakeAnnouncement), not here, so it is said once.
      window.seh.sessions
        .sendNow(session.id)
        .catch((err: unknown) => {
          const reason = err instanceof Error ? err.message : 'Try again.';
          setToast({ text: sendFailedText(session.name, reason), retry: null });
        });
    } else if (action === 'open') {
      setOpenSession(session);
      setAnnouncement(`Terminal opened: ${session.name}`);
    } else if (action === 'search') {
      setOpenSession(session);
      setHistoryOpen(true);
    } else if (action === 'rename') setSessionDialog({ kind: 'rename', session });
    else if (action === 'delete') setSessionDialog({ kind: 'delete', session });
    else setSessionDialog({ kind: 'end', session });
  }

  // Leaving the open view also closes the history panel: it belongs to one session's view.
  function closeOpenView() {
    const returnTo = openSession?.id ?? null;
    setOpenSession(null);
    setHistoryOpen(false);
    setAnnouncement('Back on canvas');
    // Focus returns to the tile the session was opened from (006 D15); the canvas re-renders first, so wait a frame.
    if (returnTo !== null) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLButtonElement>(`[data-session-id="${CSS.escape(returnTo)}"] .session-tile__open`)?.focus();
      });
    }
  }

  const [sessionsLoad, setSessionsLoad] = useState<'loading' | 'ready' | 'error'>('loading');
  const [sessionsReload, setSessionsReload] = useState(0);
  // Status summary (011): refreshed when a session's status changes and on each sessions reload.
  const [summary, setSummary] = useState<StatusSummaryDto | null>(null);
  // Cost per project, workspace, session (015): refreshed on each usage change pushed by the main process.
  const { costs, error: costError } = useCostSummaries(projects.map((p) => p.id));
  // The last hook status per session (011): tiles and the open view show it; a session with none is Unknown.
  const [liveStatus, setLiveStatus] = useState<Record<string, string>>({});
  const [statusError, setStatusError] = useState(false);
  // Sessions whose last status came with "may be out of date" (009/010 idle rule, 011 D4).
  const [staleIds, setStaleIds] = useState<Record<string, boolean>>({});
  const noticeQueue = useRef<StatusNotice[]>([]);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      window.seh.status.summary().then(
        (value) => {
          if (!active) return;
          setSummary(value);
          setStatusError(false);
        },
        () => {
          if (active) setStatusError(true);
        },
      );
    };
    refresh();
    // Statuses set while this view was not mounted (Settings, a reopened window). A change pushed meanwhile is newer.
    window.seh.sessions.hookStatuses().then(
      (held) => {
        if (!active) return;
        setLiveStatus((prev) => ({ ...statusById(held), ...prev }));
        setStaleIds((prev) => ({ ...staleById(held), ...prev }));
      },
      () => undefined,
    );
    const off = window.seh.sessions.onHookStatus((change) => {
      setLiveStatus((prev) => ({ ...prev, [change.sessionId]: change.status }));
      setStaleIds((prev) => (prev[change.sessionId] === (change.annotation !== null) ? prev : { ...prev, [change.sessionId]: change.annotation !== null }));
      refresh();
    });
    // Output can mark a hidden session unread (011): refresh the summary at most once a second while output flows.
    let throttle: ReturnType<typeof setTimeout> | null = null;
    const offEvents = window.seh.sessions.onEvent((event) => {
      if (event.kind !== 'data' || throttle !== null) return;
      throttle = setTimeout(() => {
        throttle = null;
        refresh();
      }, 1000);
    });
    return () => {
      active = false;
      off();
      offEvents();
      if (throttle !== null) clearTimeout(throttle);
    };
  }, [sessionsReload]);

  // Live announcements (011 D11, D17): needs input or error of a session that is not Visible, batched every 2 s.
  // The queue lives in refs: a reload of the sessions list must not drop the notices of the batch in progress.
  useEffect(() => {
    const off = window.seh.sessions.onHookStatus((change) => {
      if (change.status !== 'needs_input' && change.status !== 'error') return;
      if (openId === change.sessionId && document.hasFocus()) return;
      const session = Object.values(sessionsByWorkspace).flat().find((s) => s.id === change.sessionId);
      if (!session) return;
      const workspace = workspaces.find((w) => w.id === session.workspaceId);
      noticeQueue.current.push({ sessionName: session.name, workspaceName: workspace?.name ?? 'workspace', status: change.status });
      if (noticeTimer.current !== null) return;
      noticeTimer.current = setTimeout(() => {
        noticeTimer.current = null;
        const batch = noticeQueue.current.splice(0, noticeQueue.current.length);
        setAnnouncement(announcementFor(batch));
      }, ANNOUNCE_BATCH_MS);
    });
    return () => off();
  }, [openId, sessionsByWorkspace, workspaces]);

  // Pending wake events (016 D5): a change 0→n or n→0 is announced; announcements wait for the 2 s batching window.
  const pendingBefore = useRef<Record<string, number>>({});
  const pendingAnnouncements = useRef<string[]>([]);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const result = pendingNotices(pendingBefore.current, Object.values(sessionsByWorkspace).flat());
    pendingBefore.current = result.before;
    pendingAnnouncements.current.push(...result.messages);
    if (pendingAnnouncements.current.length === 0 || pendingTimer.current !== null) return;
    pendingTimer.current = setTimeout(() => {
      pendingTimer.current = null;
      const batch = pendingAnnouncements.current.splice(0, pendingAnnouncements.current.length);
      setAnnouncement(batch.join('. '));
    }, ANNOUNCE_BATCH_MS);
  }, [sessionsByWorkspace]);
  useEffect(
    () => () => {
      if (pendingTimer.current !== null) clearTimeout(pendingTimer.current);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    // No 'loading' here: a reload keeps the current tiles until the fresh list arrives (the grid must not unmount).
    void (async () => {
      try {
        const lists: Record<string, SessionDto[]> = {};
        for (const ws of workspaces) lists[ws.id] = await window.seh.sessions.list(ws.id);
        const ids = Object.values(lists).flatMap((list) => list.map((s) => s.id));
        const stored = ids.length > 0 ? await window.seh.sessions.thumbnails(ids) : {};
        if (cancelled) return;
        setSessionsByWorkspace(lists);
        // Thumbnails pushed while this load was in flight are newer than the stored ones: they win.
        setThumbnails((prev) => ({ ...stored, ...prev }));
        setSessionsLoad('ready');
      } catch {
        if (!cancelled) setSessionsLoad('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaces, sessionsReload]);

  useEffect(() => {
    // Only live tiles that are on screen are refreshed. IntersectionObserver clips against the canvas pane (overflow
    // hidden) too, so a tile off the visible canvas area is not in the set. Ended and lost tiles keep their stored image.
    const live = new Set(
      Object.values(sessionsByWorkspace)
        .flat()
        .filter((s) => s.status === 'running')
        .map((s) => s.id),
    );
    const inView = new Set<string>();
    const send = (): void => window.seh.sessions.setVisible(Array.from(inView));
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.sessionId;
        if (id === undefined) continue;
        if (entry.isIntersecting && live.has(id)) inView.add(id);
        else inView.delete(id);
      }
      send();
    });
    document.querySelectorAll<HTMLElement>('article.session-tile[data-session-id]').forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      inView.clear();
      send();
    };
  }, [sessionsByWorkspace, openSession]);

  useEffect(() => window.seh.sessions.onThumbnail((event) => setThumbnails((prev) => ({ ...prev, [event.sessionId]: event.text }))), []);
  // A session ended or was lost in main (exit, reconciliation): reload the lists so its tile and open view update.
  useEffect(() => window.seh.sessions.onChanged(() => setSessionsReload((n) => n + 1)), []);

  const selectedProject = useMemo(() => {
    if (!selection) return projects[0] ?? null;
    if (selection.kind === 'project') return projects.find((p) => p.id === selection.id) ?? projects[0] ?? null;
    return projects.find((p) => p.id === selection.projectId) ?? projects[0] ?? null;
  }, [projects, selection]);

  const profileName = useCallback(
    (id: string): string => profiles.find((p) => p.id === id)?.name ?? 'Unknown harness',
    [profiles],
  );

  // A clicked notification or tray item (012): taken once the saved selection is restored, then shown.
  const [openRequest, setOpenRequest] = useState<OpenRequestDto | null>(null);
  useEffect(() => {
    if (loadState !== 'ready') return;
    const take = () => {
      window.seh.app.takeOpenRequest().then(
        (request) => {
          if (request) setOpenRequest(request);
        },
        () => undefined,
      );
    };
    const off = window.seh.app.onOpenRequest(take);
    take();
    return off;
  }, [loadState]);
  useEffect(() => {
    if (!openRequest) return;
    setOpenRequest(null);
    void showRequested(openRequest);
  }, [openRequest]);

  async function showRequested(request: OpenRequestDto): Promise<void> {
    setDetailsProjectId(null);
    setDetailsSessionId(null);
    setHistoryOpen(false);
    const session =
      request.kind === 'session'
        ? await window.seh.sessions.list(request.workspaceId).then(
            (list) => list.find((s) => s.id === request.sessionId) ?? null,
            () => null,
          )
        : null;
    if (request.kind !== 'session' || !session) {
      setOpenSession(null);
      if (request.kind !== 'canvas') setToast({ text: STRINGS.sessionGone, retry: null });
      return;
    }
    setSelection({ kind: 'workspace', id: request.workspaceId, projectId: request.projectId });
    setExpanded((list) => (list.includes(request.projectId) ? list : [...list, request.projectId]));
    setOpenSession(session);
    setAnnouncement(`Terminal opened: ${session.name}`);
  }

  // Restore persisted state, then load projects and profiles. Loading and error states are rendered below.
  const load = useCallback(async () => {
    setLoadState('loading');
    try {
      const [projectList, profileList, savedSelection, savedExpanded, savedWidth] = await Promise.all([
        window.seh.projects.list(),
        window.seh.harness.list(),
        window.seh.uiState.get(KEY_SELECTED),
        window.seh.uiState.get(KEY_EXPANDED),
        window.seh.uiState.get(KEY_TREE_WIDTH),
      ]);
      setProjects(projectList);
      setProfiles(profileList);
      setExpanded(asStringArray(savedExpanded));
      setTreeWidth(typeof savedWidth === 'number' ? savedWidth : DEFAULT_TREE_WIDTH);
      const restored = asSelection(savedSelection);
      setSelection(restored);
      setLoadState('ready');
    } catch {
      setLoadState('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Workspaces and the saved view of the selected project.
  useEffect(() => {
    setWorkspaces([]);
    setWorkspacesFor(null);
    if (!selectedProject) return;
    let cancelled = false;
    void (async () => {
      const [list, savedView] = await Promise.all([
        window.seh.projects.listWorkspaces(selectedProject.id),
        window.seh.uiState.get(viewKey(selectedProject.id)),
      ]);
      if (cancelled) return;
      setWorkspaces(list);
      setWorkspacesFor(selectedProject.id);
      if (isCanvasView(savedView)) setViews((v) => ({ ...v, [selectedProject.id]: savedView }));
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedProject]);

  // Selection is persisted; a missing saved item falls back to the first project silently.
  useEffect(() => {
    if (loadState !== 'ready') return;
    if (selection === null) {
      if (projects[0]) setSelection({ kind: 'project', id: projects[0].id });
      return;
    }
    if (selection.kind === 'project') {
      if (!projects.some((p) => p.id === selection.id) && projects[0]) setSelection({ kind: 'project', id: projects[0].id });
      return;
    }
    // A workspace selection can only be checked once its project's workspaces are loaded.
    if (workspacesFor === null || workspacesFor !== selectedProject?.id) return;
    if (!workspaces.some((w) => w.id === selection.id) && projects[0]) setSelection({ kind: 'project', id: projects[0].id });
  }, [loadState, projects, selection, workspaces, workspacesFor, selectedProject]);

  useEffect(() => {
    if (loadState !== 'ready') return;
    void window.seh.uiState.set(KEY_SELECTED, selection ? { ...selection } : null).catch(() => undefined);
  }, [selection, loadState]);

  useEffect(() => {
    if (loadState !== 'ready') return;
    void window.seh.uiState.set(KEY_EXPANDED, expanded).catch(() => undefined);
  }, [expanded, loadState]);

  const currentView = selectedProject ? (views[selectedProject.id] ?? DEFAULT_VIEW) : DEFAULT_VIEW;

  function setView(next: CanvasView) {
    if (!selectedProject) return;
    setViews((v) => ({ ...v, [selectedProject.id]: next }));
    void window.seh.uiState.set(viewKey(selectedProject.id), { ...next }).catch(() => undefined);
  }

  function viewportSize(): { width: number; height: number } {
    const el = hostRef.current;
    return el ? { width: el.clientWidth, height: el.clientHeight } : { width: 800, height: 600 };
  }

  async function saveGeometry(id: string, geometry: FrameGeometryDto): Promise<void> {
    const saved = await window.seh.projects.setGeometry(id, geometry);
    setWorkspaces((list) => list.map((w) => (w.id === id ? saved : w)));
  }

  function toggleExpanded(id: string) {
    setExpanded((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  }

  function selectWorkspace(ws: WorkspaceDto) {
    setSelection({ kind: 'workspace', id: ws.id, projectId: ws.projectId });
    setFocusRequest({ id: ws.id, nonce: Date.now() });
  }

  // New workspace: first free spot in the visible area, then the canvas pans to it (004 D-placement).
  async function createWorkspace(project: ProjectDto, input: { name: string; harnessProfileId: string; directory: string | null }) {
    const size = viewportSize();
    const visible = visibleWorld(currentView, size);
    const place = findFreePosition(
      workspaces.map((w) => ({ id: w.id, x: w.x, y: w.y, width: w.width, height: w.height })),
      { width: frameWidthForColumns(NEW_FRAME_COLUMNS), height: frameHeightForRows(1) },
      visible,
    );
    const created = await window.seh.projects.createWorkspace(project.id, input, place);
    setWorkspaces((list) => [...list, created]);
    setSelection({ kind: 'workspace', id: created.id, projectId: created.projectId });
    const rect = { x: created.x, y: created.y, width: created.width, height: created.height };
    setView(centreOn(currentView, rect, size));
    setFocusRequest({ id: created.id, nonce: Date.now() });
    setAnnouncement(`${created.name} created`);
    setToast({ text: 'Workspace saved', retry: null });
    setDialog(null);
  }

  async function saveProject(input: { name: string; harnessProfileId: string; directory: string | null }, editing: ProjectDto | null) {
    const saved = editing
      ? await window.seh.projects.update(editing.id, input)
      : await window.seh.projects.create(input);
    setProjects((list) => (editing ? list.map((p) => (p.id === saved.id ? saved : p)) : [...list, saved]));
    setSelection({ kind: 'project', id: saved.id });
    setAnnouncement('Project saved');
    setToast({ text: 'Project saved', retry: null });
    setDialog(null);
    await offerCursorHooks(saved.harnessProfileId, saved.directory, saved.name);
  }

  // 010 D1: the consent dialog opens only for a Cursor harness with a directory whose file needs app entries.
  async function offerCursorHooks(profileId: string, directory: string | null, projectName: string): Promise<void> {
    if (!directory || profiles.find((p) => p.id === profileId)?.builtIn !== 'cursor-agent') return;
    const offer = await window.seh.cursorHooks.offer(directory);
    if (offer.kind === 'plan' || offer.kind === 'error') setCursorOffer({ projectName, directory, offer });
  }

  // 010 D5 "Set up…": clear the decline for the folder, then run the D1 consent flow for it.
  async function setUpCursor(profileId: string, directory: string, projectName: string): Promise<void> {
    await window.seh.cursorHooks.undecline(directory);
    await offerCursorHooks(profileId, directory, projectName);
  }

  // The D5 banner is for Cursor harnesses only; the saved directory is what the Edit dialog shows.
  function cursorDirectoryFor(profileId: string, directory: string | null): string | null {
    return directory && profiles.find((p) => p.id === profileId)?.builtIn === 'cursor-agent' ? directory : null;
  }

  async function saveWorkspace(workspace: WorkspaceDto | null, project: ProjectDto, input: { name: string; harnessProfileId: string; directory: string | null }) {
    if (workspace) {
      const saved = await window.seh.projects.updateWorkspace(workspace.id, input);
      setWorkspaces((list) => list.map((w) => (w.id === saved.id ? saved : w)));
      setAnnouncement('Workspace saved');
      setToast({ text: 'Workspace saved', retry: null });
      setDialog(null);
      await offerCursorHooks(saved.harnessProfileId, saved.directory, project.name);
      return;
    }
    await createWorkspace(project, input);
  }

  async function savePosition(workspace: WorkspaceDto, values: PositionValues): Promise<string | null> {
    // Typed X, Y and height snap to the 8 px grid before they are stored.
    const x = snap(values.x);
    const y = snap(values.y);
    const height = snap(values.height);
    try {
      const saved = await window.seh.projects.setGeometry(workspace.id, {
        x,
        y,
        width: frameWidthForColumns(values.columns),
        height,
      });
      setWorkspaces((list) => list.map((w) => (w.id === saved.id ? saved : w)));
      setAnnouncement(STRINGS.resized(workspace.name, values.columns, height));
      return null;
    } catch (err) {
      return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
    }
  }

  // Tree: roving focus across visible nodes. Up/Down move, Right/Left expand and collapse, Enter selects.
  const visibleNodes = useMemo(() => {
    const out: Array<{ key: string; kind: 'project' | 'workspace'; id: string; projectId: string }> = [];
    for (const p of projects) {
      out.push({ key: `p:${p.id}`, kind: 'project', id: p.id, projectId: p.id });
      if (expanded.includes(p.id)) {
        for (const w of p.id === selectedProject?.id ? workspaces : []) {
          out.push({ key: `w:${w.id}`, kind: 'workspace', id: w.id, projectId: p.id });
        }
      }
    }
    return out;
  }, [projects, expanded, workspaces, selectedProject]);

  function onTreeKey(e: React.KeyboardEvent<HTMLUListElement>) {
    const index = visibleNodes.findIndex((n) => n.key === treeFocus);
    const node = visibleNodes[index];
    if (!node) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = visibleNodes[Math.min(visibleNodes.length - 1, Math.max(0, index + (e.key === 'ArrowDown' ? 1 : -1)))];
      setTreeFocus(next.key);
      document.getElementById(`tree-${next.key}`)?.focus();
    } else if (e.key === 'ArrowRight' && node.kind === 'project') {
      e.preventDefault();
      if (!expanded.includes(node.id)) toggleExpanded(node.id);
    } else if (e.key === 'ArrowLeft' && node.kind === 'project') {
      e.preventDefault();
      if (expanded.includes(node.id)) toggleExpanded(node.id);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (node.kind === 'project') setSelection({ kind: 'project', id: node.id });
      else {
        const ws = workspaces.find((w) => w.id === node.id);
        if (ws) selectWorkspace(ws);
      }
    }
  }

  function onResizeTree(e: React.PointerEvent<HTMLDivElement>) {
    const startX = e.clientX;
    const startWidth = treeWidth;
    const move = (ev: PointerEvent) => setTreeWidth(Math.min(480, Math.max(200, startWidth + ev.clientX - startX)));
    const up = () => {
      dragCleanup.current?.();
      void window.seh.uiState.set(KEY_TREE_WIDTH, treeWidthRef.current).catch(() => undefined);
    };
    dragCleanup.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      dragCleanup.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  if (loadState === 'loading') {
    return (
      <div className="projects-layout" aria-busy="true">
        <aside className="tree-pane skeleton" aria-label="Loading projects">
          <div className="skeleton-row" />
          <div className="skeleton-row" />
        </aside>
        <section className="viewport-pane skeleton" aria-busy="true">
          <div className="skeleton-frame" />
        </section>
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div className="banner" role="alert">
        <span>{STRINGS.loadError}</span>{' '}
        <button type="button" onClick={() => void load()}>
          {STRINGS.retry}
        </button>
      </div>
    );
  }

  const noProjects = projects.length === 0;

  return (
    <div className="projects-layout" style={{ gridTemplateColumns: `${treeWidth}px 6px 1fr` }}>
      <aside className="tree-pane" aria-label="Projects">
        <div className="tree-header">
          <h2>Projects</h2>
          {selectedProject ? (
            <button type="button" onClick={() => openDetails(selectedProject.id)}>
              Project details
            </button>
          ) : null}
          <button type="button" onClick={() => setDialog({ kind: 'newProject' })}>
            New project
          </button>
        </div>
        {noProjects ? (
          <div className="empty-card">
            <p>{STRINGS.noProjects}</p>
            <button type="button" onClick={() => setDialog({ kind: 'newProject' })}>
              {STRINGS.newProject}
            </button>
          </div>
        ) : (
          <ul role="tree" aria-label="Projects" onKeyDown={onTreeKey}>
            {projects.map((project) => {
              const isOpen = expanded.includes(project.id);
              const isSelected = selection?.kind === 'project' && selection.id === project.id;
              const key = `p:${project.id}`;
              return (
                <li key={project.id} role="none">
                  <div className="tree-node">
                    <button
                      id={`tree-${key}`}
                      type="button"
                      role="treeitem"
                      aria-expanded={isOpen}
                      aria-selected={isSelected}
                      tabIndex={(treeFocus ?? visibleNodes[0]?.key) === key ? 0 : -1}
                      className={isSelected ? 'tree-item selected' : 'tree-item'}
                      data-tree-id={`p:${project.id}`}
                      aria-describedby={`${treeStatusDescId('project', project.id)} ${costDescId('tree-project', project.id)}`}
                      onFocus={() => setTreeFocus(key)}
                      onClick={() => {
                        setSelection({ kind: 'project', id: project.id });
                        toggleExpanded(project.id);
                      }}
                    >
                      <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span> <span className="tree-name" title={project.directory ?? project.name}>{project.name}</span>
                    </button>
                    {project.directoryMissing ? <DirectoryWarning /> : null}
                    <TreeSlots
                      node={`Project ${project.name}`}
                      sessionCount={null}
                      agg={summary?.projects[project.id]}
                      loading={summary === null}
                      statusDescId={treeStatusDescId('project', project.id)}
                      cost={valueFor(costs, 'projects', project.id)}
                      costError={costError}
                      descId={costDescId('tree-project', project.id)}
                    />
                    <button type="button" className="node-menu" aria-label={`Actions for ${project.name}`} onClick={() => setMenuFor(menuFor === key ? null : key)}>
                      ⋯
                    </button>
                    {menuFor === key ? (
                      <div className="node-menu-list">
                        <button type="button" onClick={() => { setMenuFor(null); openDetails(project.id); }}>Project details</button>
                        <button type="button" onClick={() => { setMenuFor(null); setDialog({ kind: 'editProject', project }); }}>Edit</button>
                        <button type="button" onClick={() => { setMenuFor(null); setDialog({ kind: 'newWorkspace', project }); }}>New workspace</button>
                        <hr aria-hidden="true" />
                        <button type="button" className="destructive" onClick={() => { setMenuFor(null); setDialog({ kind: 'deleteProject', project }); }}>Delete project…</button>
                      </div>
                    ) : null}
                  </div>
                  {isOpen && selectedProject?.id === project.id ? (
                    <ul role="group">
                      {workspaces.map((ws) => {
                        const wkey = `w:${ws.id}`;
                        const wSelected = selection?.kind === 'workspace' && selection.id === ws.id;
                        return (
                          <li key={ws.id} role="none" className="tree-node workspace-node">
                            <button
                              id={`tree-${wkey}`}
                              type="button"
                              role="treeitem"
                              aria-selected={wSelected}
                              tabIndex={(treeFocus ?? visibleNodes[0]?.key) === wkey ? 0 : -1}
                              className={wSelected ? 'tree-item selected' : 'tree-item'}
                              data-tree-id={`w:${ws.id}`}
                              aria-describedby={`${treeStatusDescId('workspace', ws.id)} ${costDescId('tree-workspace', ws.id)}`}
                              onFocus={() => setTreeFocus(wkey)}
                              onClick={() => selectWorkspace(ws)}
                            >
                              <span className="tree-name" title={ws.directory ?? `${ws.name} (${profileName(ws.harnessProfileId)})`}>{ws.name}</span>
                              {sessionsByWorkspace[ws.id]?.length ? <span className="tree-count">{sessionsByWorkspace[ws.id].length}</span> : null}
                            </button>
                            {ws.directoryMissing ? <DirectoryWarning /> : null}
                            <TreeSlots
                              node={`Workspace ${ws.name}`}
                              sessionCount={sessionsByWorkspace[ws.id]?.length ?? null}
                              agg={summary?.workspaces[ws.id]}
                              loading={summary === null}
                              statusDescId={treeStatusDescId('workspace', ws.id)}
                              cost={valueFor(costs, 'workspaces', ws.id)}
                              costError={costError}
                              descId={costDescId('tree-workspace', ws.id)}
                            />
                            <button type="button" className="node-menu" aria-label={`Actions for ${ws.name}`} onClick={() => setMenuFor(menuFor === wkey ? null : wkey)}>
                              ⋯
                            </button>
                            {menuFor === wkey ? (
                              <div className="node-menu-list">
                                <button type="button" onClick={() => { setMenuFor(null); setSessionDialog({ kind: 'new', workspace: ws }); }}>New session</button>
                                <button type="button" onClick={() => { setMenuFor(null); setDialog({ kind: 'editWorkspace', project, workspace: ws }); }}>Edit</button>
                                <button type="button" onClick={() => { setMenuFor(null); setDialog({ kind: 'position', workspace: ws }); }}>Position and size…</button>
                                <hr aria-hidden="true" />
                                <button
                                  type="button"
                                  className="destructive"
                                  onClick={() => {
                                    setMenuFor(null);
                                    openDeleteWorkspace(ws, 'tree');
                                  }}
                                >
                                  Delete workspace…
                                </button>
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </aside>
      <div className="pane-splitter" role="separator" aria-orientation="vertical" aria-label="Resize tree" tabIndex={-1} onPointerDown={onResizeTree} />
      <section className="viewport-pane" aria-label="Viewport">
        {noProjects || !selectedProject ? (
          <div className="empty-card centred-card">
            <p>{STRINGS.noProjects}</p>
            <button type="button" onClick={() => setDialog({ kind: 'newProject' })}>
              {STRINGS.newProject}
            </button>
          </div>
        ) : workspaces.length === 0 ? (
          <div className="empty-card centred-card">
            <p>{STRINGS.noWorkspaces}</p>
            <button type="button" onClick={() => setDialog({ kind: 'newWorkspace', project: selectedProject })}>
              {STRINGS.newWorkspace}
            </button>
          </div>
        ) : null}
        <div className="canvas-host" ref={hostRef}>
          {detailsProject ? (
            <ProjectDetailsView
              key={detailsProject.id}
              project={detailsProject}
              initialSessionId={detailsSessionId}
              onBack={closeDetails}
              onDeleteProject={() => setDialog({ kind: 'deleteProject', project: detailsProject })}
            />
          ) : null}
          {openSession && openNow ? (
            <div className="open-view">
              <div
                className="open-view__bar"
                onKeyDown={(e) => {
                  // Cmd/Ctrl+Shift+B from the bar goes back to the terminal (006 D10).
                  if (chordFor(e, isMacPlatform()) === 'focusBar') {
                    e.preventDefault();
                    terminalRef.current?.focus();
                  }
                }}
              >
                {/* A lost session has no terminal: focus starts on Back to canvas (006 D15). */}
                <button ref={backButton} type="button" onClick={closeOpenView} aria-keyshortcuts="Control+Shift+W Meta+Shift+W" title="Back to canvas (Cmd/Ctrl+Shift+W)">
                  <span aria-hidden="true">←</span>
                  <span>Back to canvas</span>
                </button>
                <span className="open-view__name">{openSession.name}</span>
                <span className="open-view__harness">{profileName(openNow.harnessProfileId)}</span>
                <StatusBadge status={openNow.status === 'running' ? (liveStatus[openNow.id] ?? 'unknown') : 'exited'} />
                <span className="open-view__status">{lifecycleText(openNow)}</span>
                <span className="open-view__spacer" />
                {openNow.status !== 'lost' ? (
                  <button type="button" aria-label="Search history" onClick={() => setHistoryOpen(true)}>
                    <span aria-hidden="true">⌕</span>
                    <span className="open-view__label">Search history</span>
                  </button>
                ) : null}
                {openNow.status === 'running' ? (
                  <button type="button" aria-label="End session" onClick={() => setSessionDialog({ kind: 'end', session: openNow })}>
                    <span aria-hidden="true">✕</span>
                    <span className="open-view__label">End session…</span>
                  </button>
                ) : null}
                <CostValue className="open-view__cost" agg={valueFor(costs, 'sessions', openNow.id)} error={costError} descId={costDescId('open-view', openNow.id)} />
              </div>
              {endedBannerText(openNow) !== null ? (
                <p role="status" className="open-view__banner">
                  {endedBannerText(openNow)}
                </p>
              ) : null}
              <div className="open-view__body">
                {openNow.status === 'lost' ? (
                  <LostView
                    session={openNow}
                    lastScreen={thumbnails[openSession.id] ?? null}
                    onOpenDetails={() => openDetails(selectedProject?.id ?? openNow.workspaceId, openNow.id)}
                  />
                ) : (
                  <TerminalView
                    ref={terminalRef}
                    key={openSession.id}
                    sessionId={openSession.id}
                    name={openSession.name}
                    screenReaderMode={screenReaderMode}
                    readOnly={openNow.status !== 'running'}
                    onBack={closeOpenView}
                    onFocusBar={() => backButton.current?.focus()}
                    onSearch={() => setHistoryOpen(true)}
                  />
                )}
                {historyOpen && openNow.status !== 'lost' ? (
                  <HistorySearchPanel
                    key={openSession.id}
                    sessionId={openSession.id}
                    onClose={() => {
                      setHistoryOpen(false);
                      terminalRef.current?.focus();
                    }}
                    onJumped={() => terminalRef.current?.focus()}
                  />
                ) : null}
              </div>
            </div>
          ) : selectedProject && workspaces.length > 0 ? (
            <Canvas
              sessions={sessionsByWorkspace}
              sessionsLoad={sessionsLoad}
              onRetrySessions={() => setSessionsReload((n) => n + 1)}
              thumbnails={thumbnails}
              liveStatus={liveStatus}
              staleIds={staleIds}
              statusStale={statusError}
              unreadIds={summary?.unread ?? NO_UNREAD}
              workspaceStatus={summary?.workspaces ?? NO_WORKSPACE_STATUS}
              costs={costs}
              costError={costError}
              onTileAction={onTileAction}
              onNewSession={(workspaceId) => {
                const ws = workspaces.find((w) => w.id === workspaceId);
                if (ws) setSessionDialog({ kind: 'new', workspace: ws });
              }}
              workspaces={workspaces}
              view={currentView}
              onViewChange={setView}
              onGeometry={saveGeometry}
              onFrameAction={(id, action) => {
                const ws = workspaces.find((w) => w.id === id);
                if (!ws || !selectedProject) return;
                if (action === 'position') setDialog({ kind: 'position', workspace: ws });
                else if (action === 'delete') openDeleteWorkspace(ws, 'frame');
                else setDialog({ kind: 'editWorkspace', project: selectedProject, workspace: ws });
              }}
              onLayoutError={(retry) => setToast({ text: STRINGS.layoutNotSaved, retry })}
              onAnnounce={setAnnouncement}
              profileName={profileName}
              selectedId={selection?.kind === 'workspace' ? selection.id : null}
              onSelect={(id) => {
                const ws = workspaces.find((w) => w.id === id);
                if (ws) setSelection({ kind: 'workspace', id, projectId: ws.projectId });
              }}
              focusRequest={focusRequest}
            />
          ) : null}
        </div>
        {statusError ? (
          // 011: the info banner does not take focus; the last statuses stay on the slots. Inside the viewport so the
          // projects grid gives it no row of its own (it is positioned over the canvas, like the toast).
          <div className="banner viewport-banner" role="status">
            <p>Status updates have stopped. The statuses shown may be out of date.</p>
            <button type="button" onClick={() => setStatusError(false)}>
              Dismiss
            </button>
          </div>
        ) : null}
      </section>
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>
      {toast ? (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.action ? (
            <button
              type="button"
              onClick={() => {
                const run = toast.action?.run;
                setToast(null);
                run?.();
              }}
            >
              {toast.action.label}
            </button>
          ) : null}
          {toast.retry ? (
            <button
              type="button"
              onClick={() => {
                const retry = toast.retry;
                setToast(null);
                retry?.();
              }}
            >
              {STRINGS.retry}
            </button>
          ) : null}
        </div>
      ) : null}

      {cursorOffer && (cursorOffer.offer.kind === 'plan' || cursorOffer.offer.kind === 'error') ? (
        <CursorHooksConsentDialog
          projectName={cursorOffer.projectName}
          directory={cursorOffer.directory}
          offer={cursorOffer.offer}
          onDone={() => setCursorOffer(null)}
          onToast={(text) => setToast({ text, retry: null })}
          onRetry={() => window.seh.cursorHooks.offer(cursorOffer.directory)}
        />
      ) : null}
      {dialog?.kind === 'newProject' ? (
        <ProjectDialog project={null} profiles={profiles} onClose={() => setDialog(null)} onSave={(input) => saveProject(input, null)} />
      ) : null}
      {dialog?.kind === 'editProject' ? (
        <ProjectDialog
          project={dialog.project}
          profiles={profiles}
          onClose={() => setDialog(null)}
          onSave={(input) => saveProject(input, dialog.project)}
          cursorDirectory={cursorDirectoryFor(dialog.project.harnessProfileId, dialog.project.directory)}
          onSetUpCursor={(directory) => setUpCursor(dialog.project.harnessProfileId, directory, dialog.project.name)}
        />
      ) : null}
      {dialog?.kind === 'newWorkspace' ? (
        <WorkspaceDialog
          workspace={null}
          project={dialog.project}
          profiles={profiles}
          onClose={() => setDialog(null)}
          onSave={(input) => saveWorkspace(null, dialog.project, input)}
        />
      ) : null}
      {dialog?.kind === 'editWorkspace' ? (
        <WorkspaceDialog
          workspace={dialog.workspace}
          project={dialog.project}
          profiles={profiles}
          onClose={() => setDialog(null)}
          cursorDirectory={cursorDirectoryFor(dialog.workspace.harnessProfileId, dialog.workspace.directory)}
          onSetUpCursor={(directory) => setUpCursor(dialog.workspace.harnessProfileId, directory, dialog.project.name)}
          onSave={(input) => saveWorkspace(dialog.workspace, dialog.project, input)}
        />
      ) : null}
      {dialog?.kind === 'deleteWorkspace' ? (
        <DeleteWorkspaceDialog
          workspace={dialog.workspace}
          sessionCount={dialog.sessionCount}
          runningNames={dialog.runningNames}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            const ws = dialog.workspace;
            const origin = dialog.origin;
            setDialog(null);
            // Focus (014 rule): the next sibling, else the previous one, else the parent (the project in the tree; the
            // frame order on the canvas, with the frame as the last resort).
            const index = workspaces.findIndex((w) => w.id === ws.id);
            const next = workspaces.filter((w) => w.id !== ws.id);
            const target = next[index] ?? next[index - 1] ?? null;
            setWorkspaces(next);
            setSessionsReload((n) => n + 1);
            if (target) setSelection({ kind: 'workspace', id: target.id, projectId: target.projectId });
            else if (selectedProject) setSelection({ kind: 'project', id: selectedProject.id });
            // The dialog hands focus back to its opener when it closes; the frame focus is set after that, one frame later.
            if (origin === 'frame' && target) requestAnimationFrame(() => setFocusRequest({ id: target.id, nonce: Date.now() }));
            else if (target) setDomFocus({ selector: `[data-tree-id="w:${target.id}"]`, nonce: Date.now() });
            else if (selectedProject) setDomFocus({ selector: `[data-tree-id="p:${selectedProject.id}"]`, nonce: Date.now() });
            setAnnouncement(`"${ws.name}" moved to the archive`);
            setToast({
              text: `"${ws.name}" and its ${dialog.sessionCount} sessions moved to the archive`,
              retry: null,
              action: detailsAction(),
            });
          }}
        />
      ) : null}
      {dialog?.kind === 'deleteProject' ? (
        <DeleteProjectDialog
          project={dialog.project}
          onClose={() => setDialog(null)}
          onDeleted={(result) => {
            const id = dialog.project.id;
            setDialog(null);
            setProjects((list) => list.filter((p) => p.id !== id));
            setSelection(null);
            setAnnouncement(`"${dialog.project.name}" deleted`);
            setToast({ text: `Project "${dialog.project.name}" deleted`, retry: null });
            setSessionsReload((n) => n + 1);
            void prepareCursorRemovals(result.cursorDirectories);
          }}
        />
      ) : null}
      {cursorQueue.length > 0 ? (
        <CursorRemovalDialog
          item={cursorQueue[0]}
          index={cursorTotal - cursorQueue.length + 1}
          total={cursorTotal}
          onKept={(path) => setToast({ text: `Project deleted. Status hooks in ${path} were left in place.`, retry: null })}
          onDone={() => setCursorQueue((q) => q.slice(1))}
        />
      ) : null}
      {dialog?.kind === 'position' ? (
        <PositionDialog
          name={dialog.workspace.name}
          values={{
            x: dialog.workspace.x,
            y: dialog.workspace.y,
            columns: columnsFor(dialog.workspace.width),
            height: Math.max(dialog.workspace.height, minFrameHeight(0, 1)),
          }}
          onClose={() => setDialog(null)}
          onSave={(values) => savePosition(dialog.workspace, values)}
        />
      ) : null}
      {sessionDialog?.kind === 'new' ? (
        <NewSessionDialog
          workspace={sessionDialog.workspace}
          workspaces={workspaces.filter((w) => w.projectId === sessionDialog.workspace.projectId)}
          profiles={profiles}
          profileName={profileName}
          onClose={() => setSessionDialog(null)}
          onStarted={(session) => {
            setSessionDialog(null);
            setSessionsReload((n) => n + 1);
            setOpenSession(session);
          }}
        />
      ) : null}
      {sessionDialog?.kind === 'rename' ? (
        <RenameSessionDialog
          session={sessionDialog.session}
          onClose={() => setSessionDialog(null)}
          onSaved={(session) => {
            setSessionDialog(null);
            setSessionsReload((n) => n + 1);
            setOpenSession((open) => (open?.id === session.id ? session : open));
          }}
        />
      ) : null}
      {sessionDialog?.kind === 'delete' ? (
        <DeleteSessionDialog
          session={sessionDialog.session}
          onClose={() => setSessionDialog(null)}
          onDeleted={() => {
            const deleted = sessionDialog.session;
            setSessionDialog(null);
            setSessionsReload((n) => n + 1);
            setOpenSession((open) => (open?.id === deleted.id ? null : open));
            setAnnouncement(`"${deleted.name}" moved to the archive`);
            setToast({ text: `"${deleted.name}" moved to the archive`, retry: null, action: detailsAction() });
            // Focus (014 rule): the next tile in the frame, else the previous one, else the frame.
            const frame = sessionsByWorkspace[deleted.workspaceId] ?? [];
            const index = frame.findIndex((x) => x.id === deleted.id);
            const rest = frame.filter((x) => x.id !== deleted.id);
            const target = rest[index] ?? rest[index - 1] ?? null;
            if (target) setDomFocus({ selector: `[data-session-id="${target.id}"] .session-tile__open`, nonce: Date.now() });
            else setFocusRequest({ id: deleted.workspaceId, nonce: Date.now() });
          }}
        />
      ) : null}
      {sessionDialog?.kind === 'end' ? (
        <EndSessionDialog
          session={sessionDialog.session}
          onClose={() => setSessionDialog(null)}
          onEnded={(session) => {
            setSessionDialog(null);
            setSessionsReload((n) => n + 1);
            setOpenSession((open) => (open?.id === session.id ? session : open));
          }}
        />
      ) : null}
    </div>
  );
}
