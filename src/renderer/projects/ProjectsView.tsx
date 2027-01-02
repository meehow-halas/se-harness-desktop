import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { findInPane } from '../find/findChord';
import { useToasts } from '../ui/Toasts';
import type {
  CursorHooksOfferDto,
  FrameGeometryDto,
  HarnessProfileDto,
  CostAggregateDto,
  ProjectDto,
  SessionDto,
  SessionStartDto,
  StatusAggregateDto,
  StatusSummaryDto,
  WorkspaceDto,
} from '../../shared/api';
import type { OpenRequestDto } from '../../shared/notifications';
import type { SehSnapshotDto, SehTaskSessionDto } from '../../shared/sehTasks';
import { SessionStatusBadge } from '../status/StatusBadge';
import { sessionStatusView } from '../status/sessionStatus';
import { staleById, statusById } from '../status/snapshot';
import { ANNOUNCE_BATCH_MS, announcementFor, type StatusNotice } from '../status/announce';
import { claimedHeight, collapsedFrameHeight, columnsFor, findClusterPosition, findFreePosition, frameWidthForColumns, effectiveHeight, fitLayout, frameHeightForRows, minFrameHeight, NEW_FRAME_COLUMNS, overlaps, snap, workspaceFrame } from '../../shared/canvasLayout';
import { TerminalView, type TerminalHandle } from '../terminal/TerminalView';
import { ShellPanel } from '../shells/ShellPanel';
import { SidePane } from '../shells/SidePane';
import { shellButtonLabel, shellButtonTooltip } from '../shells/sidePaneHints';
import { FilesPanel } from '../files/FilesPanel';
import { ArtifactsPanel } from '../artifacts/ArtifactsPanel';
import { TasksPanel, type TaskReveal } from '../tasks/TasksPanel';
import { paletteTaskItems } from '../tasks/paletteTasks';
import { rowId } from '../tasks/tasksModel';
import type { TaskRun } from '../tasks/TaskActions';
import { useSehTaskContext, useSehTasks } from '../tasks/useSehTasks';
import { useTaskRunner } from '../tasks/useTaskRunner';
import type { ItemRun } from '../tasks/ItemActions';
import { ARTIFACT_DRAG_TYPE, parseDraggedRefs, referenceText } from '../../shared/artifacts';
import { SessionChangesPane } from '../notes/SessionChangesPane';
import { focusChangesList } from '../changes/listFocus';
import { focusPaneWhenReady } from '../shells/paneFocus';
import { isActivatable } from '../worktrees/worktreeRows';
import { shortHead, type WorktreeEntryDto } from '../../shared/worktrees';
import { useReviewNotes } from '../notes/useReviewNotes';
import { dropRepoAnnouncement, projectScope, queueAnnouncement, setOutcomeToast, setProjectOnScreen, useRepoFocus, useSehPick } from '../seh/sehPick';
import { onlyInSessionFolder, startingFilesPlace, type FilesPlace } from '../files/filesPlace';
import { useFallbackToast } from '../tasks/TasksPanel';
import { requestViewSelectFocus, viewScopeKey } from '../worktrees/viewKey';
import { WorktreesPanel } from '../worktrees/WorktreesPanel';
import { harnessPathText, wantsPlainPath } from '../files/harnessPaths';
import { acceptsHarnessDrop, FILES_DRAG_TYPE, insertText, LINE_DRAG_TYPE, osFilePaths, parseDraggedPaths } from '../files/filesModel';
import {
  backAction,
  displayedMode,
  displayedWidthPct,
  effectiveRegion,
  enteredLayout,
  focusSwitch,
  paneChord,
  regionAfterEvent,
  type FocusArea,
  type FocusRegion,
  keyWidthPct,
  layoutJson,
  layoutKey,
  togglePane,
  type PaneKind,
  parseLayout,
  pointerWidthPct,
  DEFAULT_LAYOUT,
  DEFAULT_SIDE_PANE_MODE,
  SIDE_PANE_MODE_KEY,
  shellWidthClamped,
  sidePaneModeFrom,
  snapRightPct,
  toggledMode,
  widthBounds,
  withDefaultMode,
  type SessionLayout,
} from '../shells/sessionLayout';
import { DragSplitter } from '../ui/DragSplitter';
import type { ShellScopeDto } from '../../shared/api';
import type { RevealRequest } from '../../shared/revealPath';
import { isArtifactRef, type NoteRef } from '../../shared/reviewNotes';
import { hasShellDirectory, type ShellDirectoryRows } from '../shells/shellDirectory';
import { useSessionTakeover } from '../shells/takeover';
import { SCREEN_READER_KEY, screenReaderModeOn } from '../terminal/screenReader';
import { chordFor, isMacPlatform } from '../terminal/chords';
import { FIT_ALL_EVENT, matchShortcut, parseMenuCommand, platformOf, primaryChord, type ShortcutAction } from '../../shared/shortcuts';
import { archiveNeighbourTarget, canvasShellTarget, cycleSessionTarget, currentWorkspaceId, frameOrder, nextNeedsInput, type PaletteItem, type SessionRef } from './shortcutTargets';
import { CommandPalette } from './CommandPalette';
import { SidebarSearchButton } from './SidebarSearchButton';
import { loadArchived, loadTree, needsInputEntries, paletteSessionItems, paletteTarget, type ArchivedTreeSession, type TreeData } from './appTree';
import { takeOverlayRequest } from './overlayRequest';
import { ShortcutListDialog } from './ShortcutListDialog';
import { endedBannerText, type SessionTileAction } from '../sessions/SessionTile';
import { pendingNotices, sendFailedText } from '../sessions/orchestrationView';
import { LostView } from '../sessions/LostView';
import { useSessionResume } from '../sessions/useSessionResume';
import { HistorySearchPanel } from '../sessions/HistorySearchPanel';
import { ArchiveProjectDialog, ArchiveSessionDialog, DeleteProjectDialog, DeleteWorkspaceDialog, EndSessionDialog, NewSessionDialog, RenameSessionDialog, RestartSessionDialog } from '../sessions/SessionDialogs';
import { ArchivedProjectsView } from './ArchivedProjectsView';
import { CursorRemovalDialog, type CursorRemovalItem } from './CursorRemovalDialog';
import { ProjectDetailsView, type DetailsTab } from './ProjectDetailsView';
import { Canvas } from './Canvas';
import { CostValue, costDescId } from '../cost/CostValue';
import { withChord } from '../ui/shortcutHint';
import { formatCost } from '../cost/costFormat';
import { TreeStatus, liveSummary, treeStatusDescId } from '../status/TreeStatus';
import { useCostSummaries, valueFor } from '../cost/useCostSummary';
import { CursorHooksConsentDialog } from '../status/CursorHooksConsentDialog';
import { centreOn, DEFAULT_VIEW, returnView, scaleOf, screenToWorld, visibleWorld, type CanvasView, type WorldRect } from './canvasView';
import { PositionDialog, ProjectDialog, WorkspaceDialog, type PositionValues } from './dialogs';
import { STRINGS } from './strings';
import { TreeRow } from './TreeRow';
import { SIDEBAR_ORDER_KEY, inSidebarOrder, movedSidebarIds } from '../../shared/sidebarOrder';
import { useSidebarOrder } from './useSidebarOrder';
import { useTreeReorder } from './useTreeReorder';
import { projectMenuItems, workspaceMenuItems, type ProjectAction, type SidebarMove, type WorkspaceAction } from './objectMenus';
import { NeedsInputButton } from '../status/NeedsInputButton';
import type { NeedsInputSource } from '../status/needsInput';
import { openViewActionsFor, rowMenuItems, sessionMenuItems, sidebarActionPlan } from '../sessions/sessionMenu';
import { quickStartFor } from '../sessions/quickStart';
import { viewportCells } from '../sessions/viewportCells';
import { Banner } from '../ui/Banner';
import { LoadError, PendingWorkspaces, sessionsState, type SessionsRead } from './loadStates';
import { expandedAfterClick, firstSessionAdded, sessionsNewestFirst, treeError, treeWorkspaces, workspaceToggled } from './treeModel';
import { TreeSessionRow } from './TreeSessionRow';
import { SkeletonRows } from '../ui/Skeleton';
import { Icon, type IconName } from '../ui/Icon';
import { Menu, useMenu } from '../ui/Menu';
import { isMenuKey } from '../ui/menuKeys';
import { useMenuFocusBack } from '../ui/useMenuFocusBack';
import { openInTerminal } from '../files/openInTerminal';
import { shellScopeKey } from '../../shared/shellScope';
import { useVisitHistory } from './useVisitHistory';
import { liveCollapsedIds, useClearFocusRequestOnOpen, type FocusRequest } from './viewState';
import { Button } from '../ui/Button';
import { setFooterExpanded } from '../notes/footerExpanded';

// Persisted UI state keys (001 ui_state): selection, expansion, tree width, per-project canvas view.
const KEY_SELECTED = 'projects.selected';
const KEY_EXPANDED = 'projects.expanded';
// Expanded workspaces in the tree (035 req. 5): kept apart from the canvas frame collapse (020).
const KEY_EXPANDED_WORKSPACES = 'projects.expandedWorkspaces';
const KEY_TREE_WIDTH = 'projects.treeWidth';

const viewKey = (projectId: string): string => `canvas.view.${projectId}`;

// Workspace ids drawn collapsed to their header (020), per project.
const collapsedKey = (projectId: string): string => `canvas.collapsed.${projectId}`;
const NO_COLLAPSED: string[] = [];

const DEFAULT_TREE_WIDTH = 260;

// The palette action ids that have a chord (018): anything else shows no chord.
const ACTION_CHORD_IDS: Record<string, ShortcutAction> = {
  newSession: 'newSession',
  settings: 'settings',
  shortcutList: 'shortcutList',
};
// The worktree a row or select choice stands for: null is the session's own folder (the current worktree).
function worktreeChoice(entry: { current: boolean; path: string }): string | null {
  return entry.current ? null : entry.path;
}
// The side pane's kinds in a session: Terminal | Changes | Files | Worktrees (061 order). A workspace or project pane has Terminal | Files.
const SESSION_PANE_KINDS: readonly PaneKind[] = ['shell', 'changes', 'files', 'worktrees', 'artifacts'];
// A workspace or project pane: Terminal | Files | Artifacts (075).
const SCOPE_PANE_KINDS: readonly PaneKind[] = ['shell', 'files', 'artifacts'];
// Tasks (099) is the last tab, only where the view's directory is a seh directory; while that is not known yet, only
// for a pane already on Tasks.
function withTasks(kinds: readonly PaneKind[], seh: boolean | null, kind: PaneKind | undefined): readonly PaneKind[] {
  return seh === true || (seh === null && kind === 'tasks') ? [...kinds, 'tasks'] : kinds;
}
function shownKind(kind: PaneKind, seh: boolean | null): PaneKind {
  return kind === 'tasks' && seh === false ? 'shell' : kind;
}
// The pane's name in announcements and focus texts.
function paneName(kind: PaneKind): string {
  if (kind === 'tasks') return STRINGS.tasks.title;
  if (kind === 'artifacts') return STRINGS.artifacts.title;
  if (kind === 'changes') return STRINGS.changes.title;
  if (kind === 'worktrees') return STRINGS.worktrees.title;
  return kind === 'files' ? STRINGS.files.title : STRINGS.shell.title;
}
function paneHideLabel(kind: PaneKind): string {
  if (kind === 'tasks') return STRINGS.tasks.hide;
  if (kind === 'artifacts') return STRINGS.artifacts.hide;
  if (kind === 'changes') return STRINGS.changes.hide;
  if (kind === 'worktrees') return STRINGS.worktrees.hide;
  return kind === 'files' ? STRINGS.files.hide : STRINGS.shell.hide;
}
const HINT_KEY = 'keyboard.hintSeen';
// What the Tasks chord focuses (099): the selected row, else the first one, else the search field or the state's button.
const TASKS_FOCUS = '.tasks-list [role="treeitem"][tabindex="0"], .tasks-panel--no-rows input, .tasks-panel--empty .list-toolbar input, .tasks-panel__state button';

const NEEDS_INPUT_SOURCE: Omit<NeedsInputSource, 'listWorkspaces'> = {
  listSessions: (workspaceId) => window.seh.sessions.list(workspaceId),
  hookStatuses: () => window.seh.sessions.hookStatuses(),
};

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
  // Archive project (019): soft and reversible; running sessions are listed.
  | { kind: 'archiveProject'; project: ProjectDto; runningNames: string[] }
  | null;

// Session dialogs (006): New session, Rename, End session.
type SessionDialog =
  | { kind: 'new'; workspace: WorkspaceDto }
  | { kind: 'rename'; session: SessionDto }
  | { kind: 'end'; session: SessionDto }
  | { kind: 'restart'; session: SessionDto }
  | { kind: 'delete'; session: SessionDto }
  | null;

function isCanvasView(value: unknown): value is CanvasView {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.panX === 'number' && typeof v.panY === 'number' && typeof v.zoom === 'number';
}

// Focus request ids (022): the canvas applies each nonce once, so two requests must never share one.
let focusNonce = 0;
function nextFocusNonce(): number {
  focusNonce += 1;
  return focusNonce;
}

// Empty status and cost slots keep the node size fixed (004 D: slots reserved for 011 and 015).
// Stable empty values for the status props, so memoised children do not see a new object on every render.
const NO_UNREAD: readonly string[] = [];
const NO_WORKSPACE_STATUS: Record<string, StatusAggregateDto> = {};

// The status slot (011) and the cost slot (015) of a tree node.
function TreeSlots(props: {
  node: string;
  agg: StatusAggregateDto | undefined;
  loading: boolean;
  statusDescId: string;
  cost: CostAggregateDto | undefined;
  costError: boolean;
  visit: number | undefined;
}) {
  // The cost is not shown in the row (020 D5): it is in the status icon's tooltip and the row's description.
  const cost = formatCost(props.cost, { error: props.costError });
  return (
    <TreeStatus
      node={props.node}
      agg={props.agg}
      loading={props.loading}
      descId={props.statusDescId}
      costText={cost.description}
      costSummary={cost.summary}
      visitText={props.visit === undefined ? '' : STRINGS.visits.description(props.visit)}
    />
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

// The reason of a failed call, without Electron's wrapper text.
function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
}

// Focus that shows the ring though it was moved by script (the close chord): the last input was the keyboard.
const FOCUS_RETRY_FRAMES = 10;
const KEYBOARD_FOCUS: FocusOptions & { focusVisible: boolean } = { focusVisible: true, preventScroll: true };

export function ProjectsView() {
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  // The user's order (131): applied where a list follows the sidebar. `projects` and `workspaces` keep the store order.
  const sidebar = useSidebarOrder();
  const orderedProjects = useMemo(() => inSidebarOrder(projects, sidebar.order.projects), [projects, sidebar.order]);
  const orderedWorkspaces = useCallback(
    <T extends { id: string }>(projectId: string, list: readonly T[]): T[] => inSidebarOrder(list, sidebar.order.workspaces[projectId] ?? []),
    [sidebar.order],
  );
  const needsInputSource = useMemo<NeedsInputSource>(
    () => ({ ...NEEDS_INPUT_SOURCE, listWorkspaces: async (projectId) => orderedWorkspaces(projectId, await window.seh.projects.listWorkspaces(projectId)) }),
    [orderedWorkspaces],
  );
  const [profiles, setProfiles] = useState<HarnessProfileDto[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  // A file the Changes pane asked to show in Files (054). Cleared once the Files panel has handled it.
  const [revealRequest, setRevealRequest] = useState<RevealRequest | null>(null);
  // A jump from the shared notes list to an artifact (077): the Artifacts pane opens the artifact at the note's place.
  const [artifactJump, setArtifactJump] = useState<{ sessionId: string; ref: NoteRef; token: number } | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [expandedWorkspaces, setExpandedWorkspaces] = useState<string[]>([]);
  const [treeWidth, setTreeWidth] = useState(DEFAULT_TREE_WIDTH);
  const [views, setViews] = useState<Record<string, CanvasView>>({});
  const [collapsedByProject, setCollapsedByProject] = useState<Record<string, string[]>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  // Cursor status tracking consent (010 D1): set after a save that gives a Cursor harness a directory with no app entries.
  const [cursorOffer, setCursorOffer] = useState<{ projectName: string; directory: string; offer: CursorHooksOfferDto } | null>(null);
  // The "..." menu of the open session view (017).
  const openMenu = useMenu();
  // The project menu of the view without workspaces (129).
  const emptyCardMenu = useMenu();
  useMenuFocusBack(emptyCardMenu);
  const emptyCardRef = useRef<HTMLDivElement>(null);
  // A full-body pane opened from the project menu (129): hiding it returns focus to the canvas or the card.
  const menuPaneRef = useRef(false);
  // Workspaces with a quick start in flight; the ref blocks a second click before the next render.
  const [startingIds, setStartingIds] = useState<string[]>([]);
  const startingRef = useRef(new Set<string>());
  const [announcement, setAnnouncement] = useState('');
  // Short confirmation or error with an optional Retry (004 States: toast on save success or failure). The toast region
  // is the app's one ToastProvider (026): timeouts and pause on hover or focus are React Aria's.
  const toasts = useToasts();
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  // Project whose workspace list is loaded; a restored workspace selection waits for it.
  const [workspacesFor, setWorkspacesFor] = useState<string | null>(null);
  const treeWidthRef = useRef(treeWidth);
  treeWidthRef.current = treeWidth;
  const dragCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => dragCleanup.current?.(), []);
  const [treeFocus, setTreeFocus] = useState<string | null>(null);
  const [readWorkspaces, setReadWorkspaces] = useState<Record<string, readonly WorkspaceDto[]>>({});
  const [knownSessions, setKnownSessions] = useState<Record<string, SessionDto[]>>({});
  const [treeErrors, setTreeErrors] = useState<Record<string, string>>({});
  const [pendingMenu, setPendingMenu] = useState<{ project: ProjectDto; workspace: WorkspaceDto; action: WorkspaceAction } | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  // Sessions of the loaded workspaces, their last thumbnails, and the one open terminal (006).
  const [sessionsByWorkspace, setSessionsByWorkspace] = useState<Record<string, SessionDto[]>>({});
  // The tile a session was opened from, with its place on the canvas. Return then pans only when that tile moved (119);
  // a session opened from anywhere else has none, and return pans when its tile is not fully visible (035 req. 8).
  const openedTile = useRef<{ id: string; x: number; y: number } | null>(null);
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
  // A tab the details view should show when a request comes from outside (045 "Show archive").
  const [detailsOpenTab, setDetailsOpenTab] = useState<{ tab: DetailsTab; nonce: number } | null>(null);
  const clearDetailsOpenTab = useCallback(() => setDetailsOpenTab(null), []);
  // Archived projects (019): a right-viewport page; the count badge in the sidebar follows archive and restore.
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [archiveVersion, setArchiveVersion] = useState(0);
  const [archivedCount, setArchivedCount] = useState(0);
  useEffect(() => {
    let cancelled = false;
    window.seh.projects.archivedList().then(
      (list) => !cancelled && setArchivedCount(list.length),
      () => !cancelled && setArchivedCount(0),
    );
    return () => {
      cancelled = true;
    };
  }, [archiveVersion]);
  const [detailsSessionId, setDetailsSessionId] = useState<string | null>(null);
  const detailsOpener = useRef<HTMLElement | null>(null);
  const detailsProject = detailsProjectId === null ? null : (projects.find((p) => p.id === detailsProjectId) ?? null);
  function openDetails(projectId: string, sessionId: string | null = null) {
    detailsOpener.current = document.activeElement as HTMLElement | null;
    setArchivedOpen(false);
    setDetailsSessionId(sessionId);
    setDetailsProjectId(projectId);
  }
  // Opens the project's details on its Archive tab (045 "Show archive").
  function showArchiveOf(projectId: string) {
    openDetails(projectId);
    setDetailsOpenTab((previous) => ({ tab: 'archive', nonce: (previous?.nonce ?? 0) + 1 }));
  }
  // Archived projects page (019): the sidebar link opens it; it replaces the project details in the right viewport.
  function openArchived() {
    detailsOpener.current = document.activeElement as HTMLElement | null;
    setDetailsProjectId(null);
    setDetailsSessionId(null);
    setArchivedOpen(true);
  }
  function closeArchived() {
    setArchivedOpen(false);
    requestAnimationFrame(() => detailsOpener.current?.focus?.());
  }
  // Archive project (019): running sessions stop and are listed in the dialog; the project leaves the tree and canvas.
  function onProjectArchived(project: ProjectDto, result: { workspaces: number; sessions: number }) {
    setProjects((list) => list.filter((p) => p.id !== project.id));
    if (selection?.kind === 'project' && selection.id === project.id) setSelection(null);
    else if (selection?.kind === 'workspace' && selection.projectId === project.id) setSelection(null);
    if (detailsProjectId === project.id) setDetailsProjectId(null);
    // An open session of this project was stopped and archived with it: its view closes.
    const ids = new Set((listedIn(project.id) ?? []).map((w) => w.id));
    setOpenSession((open) => (open !== null && ids.has(open.workspaceId) ? null : open));
    setArchiveVersion((n) => n + 1);
    setSessionsReload((n) => n + 1);
    setAnnouncement(`"${project.name}" moved to the archive`);
    toasts.show({
      text: `Project "${project.name}" moved to the archive (${result.workspaces} workspaces, ${result.sessions} sessions). You can restore it from Archived projects.`,
      retry: null,
      action: { label: 'Open Archived projects', run: openArchived, icon: 'archive' },
    });
  }
  // After a restore (019) focus goes to the restored tree node once it is rendered. Gives up after 3 s (for example when
  // the node sits under a collapsed project); focus then stays where the restore left it.
  const pendingTreeFocus = useRef<string | null>(null);
  useEffect(() => {
    const id = pendingTreeFocus.current;
    if (id === null) return;
    const node = document.getElementById(id);
    if (node) {
      pendingTreeFocus.current = null;
      node.focus();
    }
  });
  function focusTreeNodeLater(id: string) {
    pendingTreeFocus.current = id;
    window.setTimeout(() => {
      if (pendingTreeFocus.current === id) pendingTreeFocus.current = null;
    }, 3000);
  }
  // Restore (019): the project's tree is reloaded; the toast opens the restored project. Focus goes to its tree node.
  function onProjectRestored(project: { id: string; name: string }, result: { workspaces: number; sessions: number; moved: string[] }) {
    focusTreeNodeLater(`tree-p:${project.id}`);
    setArchiveVersion((n) => n + 1);
    void window.seh.projects.list().then(setProjects, () => undefined);
    setSessionsReload((n) => n + 1);
    setAnnouncement(`"${project.name}" restored`);
    toasts.show({
      text: `"${project.name}" restored with ${result.workspaces} workspaces and ${result.sessions} sessions${result.moved.length > 0 ? '. It was moved because its place was taken.' : ''}`,
      retry: null,
      action: {
        label: 'Open project',
        run: () => {
          setArchivedOpen(false);
          setSelection({ kind: 'project', id: project.id });
        },
      },
    });
  }
  // Restore of an archived workspace from the project details (019).
  function onWorkspaceRestored(projectId: string, restored: { id: string; name: string; sessions: number; moved: boolean }) {
    focusTreeNodeLater(`tree-w:${restored.id}`);
    setArchiveVersion((n) => n + 1);
    setWorkspacesReload((n) => n + 1);
    setSessionsReload((n) => n + 1);
    setAnnouncement(`"${restored.name}" restored`);
    toasts.show({
      text: `"${restored.name}" restored with ${restored.sessions} sessions${restored.moved ? '. It was moved because its place was taken.' : ''}`,
      retry: null,
      action: {
        label: 'Show on canvas',
        run: () => {
          setDetailsProjectId(null);
          setSelection({ kind: 'workspace', id: restored.id, projectId });
        },
      },
    });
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
  // The in-app shell shown now (029): docked under a session, or full-body for a workspace or project.
  const [shellView, setShellView] = useState<{ scope: ShellScopeDto; name: string; kind: PaneKind } | null>(null);
  // A workspace or project shell / Files pane fills the body (no session view is open).
  const fullPaneShown = openSession === null && shellView !== null && shellView.scope.kind !== 'session';
  // The seh project of the view on screen (099): the open session, else the full-body pane's workspace or project.
  const sehScope: ShellScopeDto | null =
    openSession !== null ? { kind: 'session', id: openSession.id } : fullPaneShown && shellView !== null ? shellView.scope : null;
  const sehTasks = useSehTasks(sehScope);
  const [sessionsReload, setSessionsReload] = useState(0);
  const sehRevision = useMemo(() => ({ sessionsReload, workspaces }), [sessionsReload, workspaces]);
  // A new session in the same seh directory starts with the project of the one on screen (111). A lost report only
  // costs that rule, so there is nothing to say.
  useEffect(() => {
    void window.seh.tasks.viewing(openSession?.id ?? null).catch(() => undefined);
  }, [openSession?.id]);
  // The task the palette asked the Tasks tab to show (102), until the tab has done it.
  const [taskReveal, setTaskReveal] = useState<TaskReveal | null>(null);
  // null while it is not known yet.
  const sehHere = sehTasks.snapshot === null ? null : sehTasks.snapshot.state === 'ok';
  // The harness drop outline shows only while an app drag from session Files hovers it (031 D15).
  const [harnessDropActive, setHarnessDropActive] = useState(false);
  // The open session's layout (029 D13): loaded when the session view opens; null until then.
  const [layoutState, setLayoutState] = useState<{ sessionId: string; value: SessionLayout } | null>(null);
  // A session whose shell was asked for before its layout loaded: shown once the layout is read.
  const pendingShowRef = useRef<string | null>(null);
  // The kind asked for while the layout loads (031): Files from the palette, the menu or the chord.
  const pendingKindRef = useRef<PaneKind | null>(null);
  // Focus chord (033): the side-pane element that last had focus (in memory, per open view), and a pane focus that waits
  // until the pane is mounted (Replace or hidden pane).
  const lastPaneFocus = useRef<{ sessionId: string; el: HTMLElement } | null>(null);
  const pendingPaneFocus = useRef<PaneKind | null>(null);
  // The focus region (079): the side pane or the harness, by the last focus or press. A ref for the handlers, state for the indicator.
  const focusRegionRef = useRef<FocusRegion>('harness');
  const [focusRegion, setFocusRegionState] = useState<FocusRegion>('harness');
  function setFocusRegion(next: FocusRegion): void {
    focusRegionRef.current = next;
    setFocusRegionState(next);
  }
  // A session view starts in the harness (079).
  useEffect(() => {
    setFocusRegion('harness');
  }, [openSession?.id]);
  useEffect(() => {
    // A pending focus belongs to the session it was asked in: a session change drops it.
    pendingPaneFocus.current = null;
    if (openSession === null) return;
    const sessionId = openSession.id;
    function onFocusIn(e: FocusEvent): void {
      if (!(e.target instanceof HTMLElement) || e.target.closest('.side-pane') === null) return;
      lastPaneFocus.current = { sessionId, el: e.target };
    }
    // Focus and presses inside the pane or the harness area set the region; presses on non-focusable pane content count (079 R2, R5).
    function onRegionEvent(e: Event): void {
      const area: FocusArea = !(e.target instanceof Element)
        ? 'other'
        : e.target.closest('.side-pane') !== null
          ? 'pane'
          : e.target.closest('.open-view__session') !== null
            ? 'harness'
            : 'other';
      const next = regionAfterEvent(focusRegionRef.current, area);
      if (next !== focusRegionRef.current) setFocusRegion(next);
    }
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusin', onRegionEvent, true);
    document.addEventListener('pointerdown', onRegionEvent, true);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusin', onRegionEvent, true);
      document.removeEventListener('pointerdown', onRegionEvent, true);
    };
  }, [openSession]);
  useEffect(() => {
    const kind = pendingPaneFocus.current;
    if (kind === null || sessionLayoutNow === null || !sessionLayoutNow.shellShown) return;
    pendingPaneFocus.current = null;
    focusPaneTarget(kind);
  });
  // The body's width (for the 320 px rule) and the splitter's drag value while a drag is running.
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const bodyObserver = useRef<ResizeObserver | null>(null);
  const [bodyPx, setBodyPx] = useState(0);
  const [dragPct, setDragPct] = useState<number | null>(null);
  // Opening a session unmounts the canvas; a focus request left from before must not be replayed on return (020).
  useClearFocusRequestOnOpen(openSession?.id ?? null, setFocusRequest);
  // Screen reader mode (006 D11): the OS report or the Settings > Sessions toggle. Off if neither can be read.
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
  // Restart harness (087): while the call is in flight the session is shown as it was (running), not as the ended one
  // in between. The epoch remounts its open view, which then attaches to the new process.
  const [restarting, setRestarting] = useState<SessionDto | null>(null);
  // Read by the list load and the hook status listener, which outlive the render that set it.
  const restartHeld = useRef<SessionDto | null>(null);
  restartHeld.current = restarting;
  const [restartEpochs, setRestartEpochs] = useState<Record<string, number>>({});
  const [keepFocusId, setKeepFocusId] = useState<string | null>(null);
  const [focusResumeId, setFocusResumeId] = useState<string | null>(null);
  const resumeButton = useRef<HTMLButtonElement>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Search history of a session row in the tree that is not the open session (043): the open session does not change.
  const [searchTarget, setSearchTarget] = useState<SessionDto | null>(null);
  // The open session as the list shows it now (status can change without a user action).
  const openNow = openSession ? (Object.values(sessionsByWorkspace).flat().find((s) => s.id === openSession.id) ?? openSession) : null;
  // The visit history (135): the sidebar marks and the order of the palette's recent sessions.
  const visitOpen = openSession !== null && detailsProject === null && !archivedOpen ? openSession : null;
  const visits = useVisitHistory({
    open: visitOpen,
    projects,
    shownProjectId: workspacesFor,
    shownWorkspaces: workspaces,
    sessionsByWorkspace,
    revision: sehRevision,
  });
  // The seh project of the view on screen (113), for Changes, Files, Worktrees, the Terminal and the notes.
  const sehContext = useSehTaskContext(sehScope, sehTasks.snapshot, sehRevision);
  const sehPick = useSehPick(sehScope, sehTasks, sehContext);
  const sehProject = sehPick?.state === 'ready' ? sehPick.project : null;
  useRepoFocus(sehPick?.state === 'ready' ? sehPick.signal : undefined);
  const sehView = sehScope === null ? null : `${sehScope.kind}:${sehScope.id}`;
  useEffect(() => {
    setProjectOnScreen(sehView === null || sehProject === null ? null : { view: sehView, project: sehProject });
  }, [sehView, sehProject]);
  useEffect(() => {
    setOutcomeToast((text) => toasts.show({ text, retry: null }));
  }, [toasts]);
  useFallbackToast(sehTasks.snapshot, sehTasks.switching);
  // The review notes (058) live here, above the side pane's kind, so a switch to another pane and back keeps them.
  const notesProject = openSession === null ? null : sehProject;
  // The worktree the session's Files and Changes show (061): a view, not the session. Per session, in memory only; above
  // the side pane's kind, so Files, Changes and Worktrees share it. null is the session's own root.
  const [viewWorktrees, setViewWorktrees] = useState<Record<string, string | null>>({});
  const viewWorktreeOf = (sessionId: string): string | null => viewWorktrees[sessionId] ?? null;
  const reviewNotes = useReviewNotes(
    openNow?.id ?? null,
    () => toasts.show({ text: STRINGS.review.saveFailed, retry: null }),
    openNow === null || notesProject === null || sehPick?.state !== 'ready' ? null : { project: notesProject, worktree: viewWorktreeOf(openNow.id), dirs: sehPick.dirs },
  );
  // The alert "Worktree not available" of a view whose chosen worktree disappeared (D14). Kept here, not in the pane, so
  // it survives the pane's remount on the reset. Cleared by the next choice.
  const [viewVanished, setViewVanished] = useState<Record<string, boolean>>({});
  // The directory a seh session's Files shows (124), apart from the worktree that Files, Changes and Worktrees share.
  const [filesPlaces, setFilesPlaces] = useState<Record<string, FilesPlace>>({});
  const filesPlaceOf = (sessionId: string): FilesPlace | null => {
    if (sehPick?.state !== 'ready') return null;
    const kept = filesPlaces[sessionId];
    return kept !== undefined && kept.project === sehPick.project ? kept : startingFilesPlace(sehPick);
  };
  const forgetFilesPlace = (sessionId: string): void =>
    setFilesPlaces((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => id !== sessionId)));
  const setViewWorktree = (sessionId: string, path: string | null): void => {
    setViewWorktrees((prev) => ({ ...prev, [sessionId]: path }));
    setViewVanished((prev) => ({ ...prev, [sessionId]: false }));
  };
  // Another project of a session starts again at its own starting place (113).
  const choiceProject = useRef<Record<string, string>>({});
  useEffect(() => {
    if (openSession === null || sehProject === null) return;
    const sessionId = openSession.id;
    const before = choiceProject.current[sessionId];
    choiceProject.current[sessionId] = sehProject;
    if (before === undefined || before === sehProject) return;
    forgetFilesPlace(sessionId);
    setViewWorktrees((prev) => ({ ...prev, [sessionId]: null }));
    setViewVanished((prev) => ({ ...prev, [sessionId]: false }));
  }, [openSession?.id, sehProject]);
  const markViewVanished = (sessionId: string): void => {
    // The view returns to its starting place (124), and this is all that is announced.
    forgetFilesPlace(sessionId);
    dropRepoAnnouncement(`session:${sessionId}`);
    setViewWorktrees((prev) => ({ ...prev, [sessionId]: null }));
    setViewVanished((prev) => ({ ...prev, [sessionId]: true }));
  };
  // Files has shown its starting place: it is kept from here on (124). Checked after every render, since the pick is a
  // new object each time; an unchanged place causes no render.
  useEffect(() => {
    if (openSession === null || sessionLayoutNow?.kind !== 'files' || sehPick?.state !== 'ready') return;
    const sessionId = openSession.id;
    const start = startingFilesPlace(sehPick);
    setFilesPlaces((prev) => (prev[sessionId]?.project === start.project ? prev : { ...prev, [sessionId]: start }));
  });
  // The row's session as the list holds it now (043): null once it is gone (deleted, archived), so its search panel hides.
  const searchNow = searchTarget ? (Object.values(sessionsByWorkspace).flat().find((s) => s.id === searchTarget.id) ?? null) : null;
  // One history panel at a time (043): a row's search replaces the open session's panel, and the open session's search
  // replaces a row's.
  useEffect(() => {
    if (searchTarget !== null) setHistoryOpen(false);
  }, [searchTarget]);
  useEffect(() => {
    if (historyOpen) setSearchTarget(null);
  }, [historyOpen]);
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
  // Which terminal is shown: a resume changes the status and a restart its epoch, so the view remounts and attaches to the
  // new process. The ref lets text that is ready later find out whether its terminal is still the shown one (105).
  const terminalKey = openNow === null ? null : `${openNow.id}:${openNow.status}:${restartEpochs[openNow.id] ?? 0}`;
  const openTerminalKey = useRef(terminalKey);
  useLayoutEffect(() => {
    openTerminalKey.current = terminalKey;
  }, [terminalKey]);
  useEffect(() => {
    if (openNow?.status === 'lost') backButton.current?.focus();
  }, [openNow?.id, openNow?.status]);

  // What the shell entries can see of directories (029 D5). A row not loaded yet does not disable its entry.
  function shellRows(): ShellDirectoryRows {
    const tree = paletteTree.data;
    return {
      projects,
      workspaces: [...(tree?.workspaces ?? []), ...workspaces],
      sessions: Object.values(sessionsByWorkspace).flat(),
    };
  }

  function shellOk(scope: ShellScopeDto): boolean {
    return hasShellDirectory(scope, shellRows());
  }

  // The session's layout as it is shown now, or null while it loads (or no session is open).
  const sessionLayoutNow: SessionLayout | null =
    openSession !== null && layoutState?.sessionId === openSession.id ? layoutState.value : null;
  // A hidden pane leaves only the harness (079 R3).
  const paneShownNow = sessionLayoutNow?.shellShown === true;
  useEffect(() => {
    if (!paneShownNow) setFocusRegion('harness');
  }, [paneShownNow]);

  // A session created from an open session view takes over its side pane layout (091). `createdId` is the new session
  // until its harness has attached; `userMovedId` says the user moved focus meanwhile, so it is not pulled back.
  // `quietShellId`: the taken-over Terminal tab attaches without taking focus.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [userMovedId, setUserMovedId] = useState<string | null>(null);
  const [quietShellId, setQuietShellId] = useState<string | null>(null);
  useEffect(() => {
    if (createdId === null) return;
    const id = createdId;
    const inHarness = (t: EventTarget | null) => t instanceof Element && t.closest('.open-view__session') !== null;
    function onUserMove(e: Event): void {
      if (e.type === 'keydown' && (e as KeyboardEvent).key !== 'Tab') return;
      // A focus move counts only into the pane or the bar: a closing dialog restores focus elsewhere by itself.
      if (e.type === 'focusin' && !(e.target instanceof Element && e.target.closest('.side-pane, .open-view__bar') !== null)) return;
      if (e.type === 'pointerdown' && inHarness(e.target)) return;
      setUserMovedId(id);
    }
    const events = ['pointerdown', 'keydown', 'focusin'] as const;
    events.forEach((type) => document.addEventListener(type, onUserMove, true));
    return () => events.forEach((type) => document.removeEventListener(type, onUserMove, true));
  }, [createdId]);
  // Another view, or a pane that no longer shows the Terminal, ends the new session's special focus handling.
  useEffect(() => {
    const id = openSession?.id ?? null;
    if (createdId !== null && createdId !== id) setCreatedId(null);
    if (quietShellId === null) return;
    if (quietShellId !== id || (sessionLayoutNow !== null && !(sessionLayoutNow.shellShown && sessionLayoutNow.kind === 'shell'))) setQuietShellId(null);
  }, [openSession?.id, sessionLayoutNow, createdId, quietShellId]);

  const takeover = useSessionTakeover({
    openSession: openNow,
    layout: sessionLayoutNow,
    bodyPx,
    covered: detailsProject !== null || archivedOpen,
    projects,
    workspaces,
    readWorkspaces,
    rows: shellRows,
    reportError: (text) => toasts.show({ text, retry: null }),
    onTakenOver: (id, quiet) => {
      setCreatedId(id);
      setUserMovedId(null);
      setQuietShellId(quiet);
    },
  });

  // Tasks in a directory that is not a seh directory shows Terminal (099): silently for a taken-over or restored layout,
  // with a message when the config disappeared while Tasks was shown.
  const sehSeen = useRef<string | null>(null);
  const sehScopeKey = sehScope === null ? null : shellScopeKey(sehScope);
  const tasksKindWanted = openSession !== null ? sessionLayoutNow?.kind === 'tasks' : shellView?.kind === 'tasks';
  useEffect(() => {
    if (sehHere !== true && sehHere !== false) return;
    if (sehHere) {
      sehSeen.current = tasksKindWanted ? sehScopeKey : null;
      return;
    }
    if (!tasksKindWanted) return;
    const shown = openSession !== null ? sessionLayoutNow?.shellShown === true : true;
    if (sehSeen.current === sehScopeKey && shown) toasts.show({ text: STRINGS.tasks.noSeh, retry: null });
    sehSeen.current = null;
    if (openSession !== null) updateSessionLayout({ kind: 'shell' });
    else setShellView((v) => (v === null ? v : { ...v, kind: 'shell' }));
  }, [sehHere, sehScopeKey, tasksKindWanted]);

  // Loads the layout of the session view that opens (D4, D13). Replace always starts on the session terminal.
  useEffect(() => {
    const id = openSession?.id ?? null;
    // A shell requested for a tree row (043) applies only when that session is the one that opens next.
    if (pendingShowRef.current !== null && pendingShowRef.current !== id) pendingShowRef.current = null;
    // A row's search panel (043) belongs to the view as it was; another open session closes it.
    setSearchTarget(null);
    if (id === null) {
      setLayoutState(null);
      return;
    }
    let active = true;
    // The app's default mode applies while the session has no mode of its own (038 R5); an unreadable default is split.
    const defaultMode = window.seh.settings.get(SIDE_PANE_MODE_KEY, DEFAULT_SIDE_PANE_MODE).then(sidePaneModeFrom, () => DEFAULT_SIDE_PANE_MODE);
    Promise.all([window.seh.settings.get(layoutKey(id)), defaultMode]).then(
      ([stored, mode]) => {
        if (!active) return;
        const saved = parseLayout(stored);
        const base = enteredLayout(withDefaultMode(saved, mode));
        const pendingKind = pendingKindRef.current;
        pendingKindRef.current = null;
        const value = pendingShowRef.current === id ? { ...base, shellShown: true, kind: pendingKind ?? base.kind } : base;
        if (pendingShowRef.current === id) pendingShowRef.current = null;
        setLayoutState({ sessionId: id, value });
        // Write back only when entering changed the stored value (D13).
        if (JSON.stringify(layoutJson(value)) !== JSON.stringify(layoutJson(saved))) {
          void window.seh.settings.set(layoutKey(id), layoutJson(value));
        }
      },
      () => {
        if (!active) return;
        if (pendingShowRef.current === id) pendingShowRef.current = null;
        setLayoutState({ sessionId: id, value: DEFAULT_LAYOUT });
      },
    );
    return () => {
      active = false;
      if (pendingShowRef.current === id) pendingShowRef.current = null;
    };
  }, [openSession?.id]);

  // The body's width, read again on every resize (the 320 px rule and the splitter's percentages).
  const setBodyRef = useCallback((el: HTMLDivElement | null) => {
    bodyRef.current = el;
    bodyObserver.current?.disconnect();
    bodyObserver.current = null;
    if (el === null) return;
    setBodyPx(el.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => setBodyPx(entries[0]?.contentRect.width ?? 0));
    observer.observe(el);
    bodyObserver.current = observer;
  }, []);

  function updateSessionLayout(patch: Partial<SessionLayout>): void {
    if (openSession === null || sessionLayoutNow === null) return;
    const id = openSession.id;
    const next: SessionLayout = { ...sessionLayoutNow, ...patch };
    setLayoutState({ sessionId: id, value: next });
    // Write only a change: the same value is already stored (D13).
    if (JSON.stringify(layoutJson(next)) === JSON.stringify(layoutJson(sessionLayoutNow))) return;
    window.seh.settings.set(layoutKey(id), layoutJson(next)).catch((err: unknown) => {
      toasts.show({ text: `Could not save the shell layout. ${reasonOf(err)}`, retry: null });
    });
  }

  // Shows the shell of the open session (D4). Focus goes to the shell terminal (it takes focus on attach).
  function showSessionShell(): void {
    updateSessionLayout({ shellShown: true });
    setAnnouncement(STRINGS.files.shown(STRINGS.shell.title));
  }

  // Hides the session's shell; the process keeps running. Focus returns to the session terminal (D4).
  function hideSessionShell(): void {
    updateSessionLayout({ shellShown: false });
    setAnnouncement(STRINGS.files.hidden(STRINGS.shell.title));
    focusHarness();
  }

  // Focus goes to the harness input (the chat line); the region follows (079 R4).
  function focusHarness(): void {
    setFocusRegion('harness');
    requestAnimationFrame(() => terminalRef.current?.focus());
  }

  function focusShellTerminal(): void {
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.side-pane .xterm-helper-textarea')?.focus());
  }

  // The Terminal's worktree per scope (061): the worktree whose shell the pane shows; null is the scope's own shell.
  const [shellWorktrees, setShellWorktrees] = useState<Record<string, string | null>>({});
  const [shellVanished, setShellVanished] = useState<Record<string, boolean>>({});
  // In a seh directory: the project of the chosen worktree (113).
  const [shellProjects, setShellProjects] = useState<Record<string, string | null>>({});
  // A session that left the list (archived or deleted) takes its worktree choices and vanished flags with it (061 R13).
  // The list is used only once it holds sessions; before that every entry is kept.
  useEffect(() => {
    const live = new Set(Object.values(sessionsByWorkspace).flat().map((session) => session.id));
    if (live.size === 0) return;
    // Keys of a session carry its id after the prefix ('' for the session-id keys of the view maps).
    const keep = <T,>(record: Record<string, T>, prefix: string): Record<string, T> =>
      Object.fromEntries(Object.entries(record).filter(([key]) => !key.startsWith(prefix) || live.has(key.slice(prefix.length))));
    setViewWorktrees((prev) => keep(prev, ''));
    setViewVanished((prev) => keep(prev, ''));
    setFilesPlaces((prev) => keep(prev, ''));
    setShellWorktrees((prev) => keep(prev, 'session:'));
    setShellVanished((prev) => keep(prev, 'session:'));
  }, [sessionsByWorkspace]);
  function shellWorktreeOf(scope: ShellScopeDto): string | null {
    return shellWorktrees[shellScopeKey(scope)] ?? null;
  }
  function setShellWorktree(scope: ShellScopeDto, path: string | null, project: string | null = null): void {
    const key = shellScopeKey(scope);
    setShellProjects((prev) => ({ ...prev, [key]: project }));
    setShellWorktrees((prev) => ({ ...prev, [key]: path }));
    setShellVanished((prev) => ({ ...prev, [key]: false }));
  }
  function markShellVanished(scope: ShellScopeDto): void {
    const key = shellScopeKey(scope);
    setShellWorktrees((prev) => ({ ...prev, [key]: null }));
    setShellVanished((prev) => ({ ...prev, [key]: true }));
    dropRepoAnnouncement(`${scope.kind}:${scope.id}`);
  }
  // "Worktree not available" is gone after a switch of pane or session, and when the project has a repository again
  // (124). A choice and a project switch clear it where they are made.
  useEffect(() => {
    setViewVanished({});
    setShellVanished({});
  }, [openSession?.id, sessionLayoutNow?.kind, shellView?.kind]);
  const lackedRepo = useRef<readonly string[]>([]);
  const lacking = sehPick?.state === 'ready' ? (sehPick.noRepo ?? []) : null;
  useEffect(() => {
    if (lacking === null) return;
    const back = lackedRepo.current.filter((name) => !lacking.includes(name));
    lackedRepo.current = lacking;
    if (openSession === null || back.length === 0) return;
    const sessionId = openSession.id;
    const key = shellScopeKey({ kind: 'session', id: sessionId });
    if (sehProject !== null && back.includes(sehProject)) setViewVanished((prev) => ({ ...prev, [sessionId]: false }));
    const shellProject = shellProjects[key] ?? sehProject;
    if (shellProject !== null && back.includes(shellProject)) setShellVanished((prev) => ({ ...prev, [key]: false }));
  }, [lacking?.join('\u0000')]);

  function openShell(scope: ShellScopeDto, name: string, kind: PaneKind = 'shell', tasksFocus?: string) {
    // Artifacts live in the database, so the scope needs no directory (075).
    if (kind !== 'artifacts' && !shellOk(scope)) return;
    if (scope.kind === 'session') {
      if (openSession?.id === scope.id && sessionLayoutNow !== null) {
        updateSessionLayout({ kind, shellShown: true });
      } else {
        pendingShowRef.current = scope.id;
        pendingKindRef.current = kind;
      }
      focusPaneContent(kind, tasksFocus);
      setAnnouncement(STRINGS.files.opened(paneName(kind), name));
      return;
    }
    setShellView({ scope, name, kind });
    setAnnouncement(STRINGS.files.opened(kind === 'tasks' ? paneName(kind) : STRINGS.shell.title, name));
    if (kind === 'tasks') focusPaneContent(kind, tasksFocus);
  }

  // Files "Open in terminal" (046): the scope's shell is shown in `directory`. A running shell gets a `cd` typed into it
  // (best effort: a foreground program receives it); otherwise a new shell starts there. A missing folder is a toast and
  // leaves a running shell untouched.
  async function openTerminalAt(scope: ShellScopeDto, name: string, directory: string): Promise<void> {
    if (!shellOk(scope)) return;
    await openInTerminal(
      {
        shells: window.seh.openShells,
        // "Open in terminal" shows the scope's own shell (it was cd'd), so the Terminal's worktree choice goes back to none.
        showPane: () => {
          setShellWorktree(scope, null);
          openShell(scope, name);
        },
        fail: (reason) => toasts.show({ text: reasonOf(reason), retry: null }),
      },
      scope,
      directory,
    );
  }

  // Terminal and Files chords (031): the same rule in Replace and Split, and for the full-body pane. Focus follows the
  // pane's content when shown, and returns to the harness when hidden.
  function togglePaneKind(kind: PaneKind, sehChecked = false): void {
    // Tasks (099) needs a seh project: asked first, unless the pane already shows it.
    if (kind === 'tasks' && !sehChecked && !tasksShown()) {
      const canvasTarget = canvasShellTargetNow();
      const target: ShellScopeDto | null = sehScope ?? (canvasTarget === null ? null : { kind: canvasTarget.kind, id: canvasTarget.id });
      if (target === null) return;
      void window.seh.tasks
        .has(target)
        .catch(() => false)
        .then((found) => {
          if (found) togglePaneKindRef.current(kind, true);
          else toasts.show({ text: STRINGS.tasks.noSeh, retry: null });
        });
      return;
    }
    // Changes (050) and Worktrees (057) are a session's panes only: a workspace or project pane has no git scope of its own.
    if (openSession === null) {
      if (kind === 'changes' || kind === 'worktrees') return;
      if (fullPaneShown) toggleFullPaneKind(kind);
      else canvasShellChord(kind);
      return;
    }
    if (sessionLayoutNow === null) {
      pendingShowRef.current = openSession.id;
      pendingKindRef.current = kind;
      return;
    }
    // 079 R6–R9: the region decides whether a chord for the shown kind hides the pane or only moves focus into it.
    const split = displayedMode(sessionLayoutNow, bodyPx) === 'split';
    const chord = paneChord(sessionLayoutNow, kind, split, focusRegionRef.current);
    if (chord === 'focus-pane') {
      setAnnouncement(paneFocusText(kind));
      focusPaneTarget(kind);
    } else if (chord === 'hide') {
      updateSessionLayout({ shellShown: false });
      setAnnouncement(STRINGS.files.hidden(STRINGS.shell.title));
      focusHarness();
    } else {
      updateSessionLayout({ kind, shellShown: true });
      setAnnouncement(STRINGS.files.shown(paneName(kind)));
      focusPaneContent(kind);
    }
  }

  const togglePaneKindRef = useRef(togglePaneKind);
  togglePaneKindRef.current = togglePaneKind;

  function tasksShown(): boolean {
    if (openSession !== null) return sessionLayoutNow?.shellShown === true && sessionLayoutNow.kind === 'tasks' && sehHere === true;
    return fullPaneShown && shellView?.kind === 'tasks';
  }

  // Moves focus into the shown pane's content: the shell terminal, or the first row of the Files tree.
  // Focus into a pane opened from the project menu (129): retried for a few frames until its first control exists.
  function focusMenuPane(kind: PaneKind): void {
    const selector =
      kind === 'files'
        ? '.files-tree [role="treeitem"][tabindex="0"]'
        : kind === 'artifacts'
          ? '.artifacts-panel [data-list-search] button'
          : '.side-pane .xterm-helper-textarea';
    setFocusRegion('pane');
    let frames = 0;
    const tryFocus = (): void => {
      const el = document.querySelector<HTMLElement>(selector);
      if (el) {
        el.focus();
        return;
      }
      frames += 1;
      if (frames < 120) requestAnimationFrame(tryFocus);
    };
    requestAnimationFrame(tryFocus);
  }

  function focusPaneContent(kind: PaneKind, tasksFocus = TASKS_FOCUS): void {
    setFocusRegion('pane');
    requestAnimationFrame(() => {
      if (kind === 'tasks') {
        focusPaneWhenReady(tasksFocus);
      } else if (kind === 'files' || kind === 'artifacts') {
        document.querySelector<HTMLElement>('.files-tree [role="treeitem"][tabindex="0"], .artifacts-panel [data-list-search] button')?.focus();
      } else if (kind === 'worktrees') {
        document.querySelector<HTMLElement>('.worktrees-list .record:not([data-missing]) .record__main')?.focus();
      } else if (kind === 'changes') {
        focusChangesList();
      } else {
        document.querySelector<HTMLElement>('.side-pane .xterm-helper-textarea')?.focus();
      }
    });
  }

  // Focus into the pane (033 D2): the element that last had focus in it, if still mounted; else the kind's default target.
  function focusPaneTarget(kind: PaneKind): void {
    setFocusRegion('pane');
    requestAnimationFrame(() => {
      const remembered = lastPaneFocus.current;
      if (remembered !== null && remembered.sessionId === openSession?.id && remembered.el.isConnected && remembered.el.closest('.side-pane') !== null) {
        remembered.el.focus();
        return;
      }
      focusPaneContent(kind);
    });
  }

  // Opens the history search; already open, its field takes the focus (a newly mounted panel focuses it itself) (120).
  function openHistory(): void {
    setHistoryOpen(true);
    const field = document.querySelector<HTMLInputElement>('#history-query input, input#history-query');
    field?.focus();
    field?.select();
  }

  // The find chord and menu item (120): by the focus, and with nothing focused by the area used last.
  function findHere(): void {
    const active = document.activeElement;
    const pane = document.querySelector<HTMLElement>('.side-pane');
    if (openSession === null) {
      if (fullPaneShown && pane !== null) findInPane(pane, active);
      return;
    }
    const layout = sessionLayoutNow;
    let inPane: boolean;
    if (pane !== null && active !== null && pane.contains(active)) inPane = true;
    else if (active !== null && active.closest('[class*="open-view"]') !== null) inPane = false;
    else inPane = layout !== null && effectiveRegion(layout, displayedMode(layout, bodyPx) === 'split', focusRegionRef.current) === 'pane';
    if (!inPane) openHistory();
    else if (pane !== null) findInPane(pane, active);
  }

  // Focus chord (033): Split with the pane shown moves focus between harness and pane (pane kind, width, mode unchanged).
  // Replace with the pane shown switches the body to the harness and hides the pane. A hidden pane is shown with its
  // stored kind and focused once mounted.
  function switchFocusPane(): void {
    if (openSession === null || sessionLayoutNow === null) return;
    const layout = sessionLayoutNow;
    const split = displayedMode(layout, bodyPx) === 'split';
    const inPane = effectiveRegion(layout, split, focusRegionRef.current) === 'pane';
    const plan = focusSwitch(layout, split, inPane);
    if (plan === 'to-harness' || plan === 'hide-pane') {
      if (plan === 'hide-pane') updateSessionLayout({ shellShown: false });
      setAnnouncement(STRINGS.switchFocus.harness);
      focusHarness();
      return;
    }
    if (plan === 'to-pane') {
      setAnnouncement(paneFocusText(layout.kind));
      focusPaneTarget(layout.kind);
      return;
    }
    // show-pane: the pane mounts first; its focus waits for the layout effect above.
    updateSessionLayout({ shellShown: true });
    pendingPaneFocus.current = layout.kind;
    setAnnouncement(paneFocusText(layout.kind));
  }
  function paneFocusText(kind: PaneKind): string {
    if (kind === 'tasks') return STRINGS.switchFocus.tasks;
    if (kind === 'worktrees') return STRINGS.switchFocus.worktrees;
    if (kind === 'artifacts') return STRINGS.switchFocus.artifacts;
    return kind === 'changes' ? STRINGS.switchFocus.changes : kind === 'files' ? STRINGS.switchFocus.files : STRINGS.switchFocus.terminal;
  }

  // The bar's Terminal | Files switch (031 D3): shows the other kind; the pressed kind is left as it is.
  // A request is for the session that was open when it was made: another session drops it (054).
  useEffect(() => {
    const current = openSession === null ? null : `session:${openSession.id}`;
    setRevealRequest((prev) => (prev !== null && prev.scopeKey !== current && !prev.scopeKey.startsWith(`${current}\u0000`) ? null : prev));
  }, [openSession]);

  const filesProjectScope = (scope: ShellScopeDto, worktree: string | null, own?: boolean): ShellScopeDto =>
    sehPick?.state === 'ready' && (!(own ?? sehPick.filesOwn) || worktree !== null) ? projectScope(scope, sehPick) : scope;
  // Files names the project only when its tree shows the project's files, so the tree stays when it shows the session's
  // own directory through a project switch (113).
  function filesScopeOf(sessionId: string, place = filesPlaceOf(sessionId)): ShellScopeDto {
    return filesProjectScope({ kind: 'session', id: sessionId }, viewWorktreeOf(sessionId), place?.own);
  }
  // The project's directory, when the tree asks for it by its path (124).
  function filesDirectoryOf(sessionId: string, place = filesPlaceOf(sessionId)): string | null {
    if (sehPick?.state !== 'ready' || viewWorktreeOf(sessionId) !== null || place === null || place.own || !place.byPath) return null;
    return sehPick.dirs[sehPick.project] ?? null;
  }
  // The choice between the project's directory and the session folder (124). It names a directory, so a chosen worktree
  // is let go.
  function chooseFilesPlace(sessionId: string, own: boolean): void {
    if (sehPick?.state !== 'ready') return;
    const { project } = sehPick;
    setFilesPlaces((prev) => ({ ...prev, [sessionId]: { project, own, byPath: !own } }));
    setViewWorktrees((prev) => ({ ...prev, [sessionId]: null }));
    setViewVanished((prev) => ({ ...prev, [sessionId]: false }));
    queueAnnouncement(`session:${sessionId}`, own ? STRINGS.worktreeView.showingSessionDirectory : STRINGS.worktreeView.showingProjectDirectory(project));
  }

  // The key of the Files view that shows `place`. `switched`: a switch to the session folder, not yet rendered, has let
  // go of the project's directory as the chosen worktree (124).
  function filesKeyOf(sessionId: string, place: FilesPlace | null, switched: boolean): string {
    const held = viewWorktreeOf(sessionId);
    const dropped = switched && sehPick?.state === 'ready' && held === sehPick.dirs[sehPick.project];
    const chosen = dropped ? null : held;
    const scope = filesProjectScope({ kind: 'session', id: sessionId }, chosen, place?.own);
    return viewScopeKey(scope, chosen ?? filesDirectoryOf(sessionId, place));
  }

  async function revealsInSessionFolder(sessionId: string, absolutePath: string): Promise<boolean> {
    if (sehPick?.state !== 'ready') return false;
    return onlyInSessionFolder(sehPick, filesPlaceOf(sessionId), viewWorktreeOf(sessionId), { kind: 'session', id: sessionId }, absolutePath);
  }

  // The Changes pane's path button (054): show the file in the session's Files pane. The request carries the session key.
  // Files switches to the session folder when only that holds the file (124).
  async function revealInFiles(absolutePath: string, ref?: NoteRef): Promise<void> {
    if (openSession === null) return;
    const sessionId = openSession.id;
    let place = filesPlaceOf(sessionId);
    const switched = await revealsInSessionFolder(sessionId, absolutePath);
    if (switched) {
      chooseFilesPlace(sessionId, true);
      place = place === null ? null : { ...place, own: true, byPath: false };
    }
    const scopeKey = sehPick === null ? `session:${sessionId}` : filesKeyOf(sessionId, place, switched);
    setRevealRequest((prev) => ({ scopeKey, absolutePath, token: (prev?.token ?? 0) + 1, ...(ref === undefined ? {} : { ref }) }));
    switchPaneKind('files');
  }

  function openArtifactNote(ref: NoteRef): void {
    if (openSession === null) return;
    const sessionId = openSession.id;
    setArtifactJump((prev) => ({ sessionId, ref, token: (prev?.token ?? 0) + 1 }));
    switchPaneKind('artifacts');
  }

  function switchPaneKind(kind: PaneKind): void {
    if (openSession === null || sessionLayoutNow === null || sessionLayoutNow.kind === kind) return;
    updateSessionLayout({ kind });
    // Worktrees keeps focus on its switch button (051): the list is the next Tab stop. Changes keeps focus where it is, so
    // arrowing the tab strip passes over it; a click on its tab moves focus into the list (092).
    if (kind !== 'worktrees' && kind !== 'changes') focusPaneContent(kind);
  }

  // "Insert path into session" (031): the paths go into the harness input as pasted text (no Enter), the body shows the
  // harness in Replace, and focus goes to the harness terminal. Split keeps the pane.
  function insertIntoHarness(absolutePaths: string[]): void {
    if (openSession === null || sessionLayoutNow === null) return;
    referIntoHarness(absolutePaths, () => setAnnouncement(STRINGS.files.inserted));
    if (displayedMode(sessionLayoutNow, bodyPx) === 'replace') updateSessionLayout({ shellShown: false });
  }

  // A drag from session Files (031 D15) or an OS file drag (041) onto the harness in Split. Other drags (text, links)
  // are left alone: no preventDefault, no highlight.
  function harnessDragOver(e: React.DragEvent<HTMLDivElement>) {
    if (!acceptsHarnessDrop(e.dataTransfer.types)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!harnessDropActive) setHarnessDropActive(true);
  }
  function harnessDrop(e: React.DragEvent<HTMLDivElement>) {
    setHarnessDropActive(false);
    if (!acceptsHarnessDrop(e.dataTransfer.types)) return;
    e.preventDefault();
    // A drop with no resolvable path does nothing: no insertion, no focus change (041 D7).
    if (e.dataTransfer.types.includes(ARTIFACT_DRAG_TYPE)) {
      // Artifact references (075): inserted as text, separated by spaces, never with Enter.
      const refs = parseDraggedRefs(e.dataTransfer.getData(ARTIFACT_DRAG_TYPE));
      if (refs.length > 0) {
        terminalRef.current?.paste(referenceText(refs));
        focusHarness();
      }
      return;
    }
    if (e.dataTransfer.types.includes(LINE_DRAG_TYPE)) {
      // The line of "Insert prompt" (127), pasted as it is.
      const line = e.dataTransfer.getData(LINE_DRAG_TYPE);
      if (line !== '') pasteIntoHarness(line);
      return;
    }
    const paths = e.dataTransfer.types.includes(FILES_DRAG_TYPE)
      ? parseDraggedPaths(e.dataTransfer.getData(FILES_DRAG_TYPE))
      : osFilePaths(e.dataTransfer.files, (file) => window.seh.files.pathForFile(file));
    if (paths.length === 0) return;
    // The key counts as it is at the drop (105), so it is read from this event.
    if (wantsPlainPath(e, isMacPlatform())) pasteIntoHarness(insertText(paths));
    else referIntoHarness(paths);
  }

  // Review notes (058): the text goes into the harness input as a paste, never with Enter. The harness is shown as
  // insertIntoHarness does it (Replace mode hides the side pane).
  function pasteTextIntoHarness(text: string): void {
    if (openSession === null || sessionLayoutNow === null) return;
    terminalRef.current?.paste(text);
    focusHarness();
    if (displayedMode(sessionLayoutNow, bodyPx) === 'replace') updateSessionLayout({ shellShown: false });
  }

  // "Insert path into session" of a task whose prompt is kept in its tracker (127).
  function insertReference(line: string): void {
    pasteTextIntoHarness(line);
    setAnnouncement(STRINGS.tasks.referenceInserted);
  }

  // Pastes text into the harness input (no Enter) and moves focus there; the focus is deferred one frame so it wins over
  // the browser's post-drop focus handling. Shared by "Insert path into session" and a drop (040).
  function pasteIntoHarness(text: string): void {
    terminalRef.current?.paste(text);
    focusHarness();
  }

  // Inserts files as the session's harness refers to them (105). The text is ready a moment later: it goes only into the
  // terminal it was asked for, not into another session's or one that a restart or an end replaced.
  function referIntoHarness(absolutePaths: string[], onInserted?: () => void): void {
    const asked = openTerminalKey.current;
    focusHarness();
    if (openSession === null || asked === null) return;
    void harnessPathText(openSession.id, absolutePaths).then((text) => {
      if (openTerminalKey.current !== asked) return;
      terminalRef.current?.paste(text);
      onInserted?.();
    });
  }

  // The canvas Terminal / Files chord (079 R10a–c): the context menu's "Open shell" / "Browse files" for the selected
  // workspace, else the selected project. A target without a directory shows the menu item's disabled reason.
  function canvasShellTargetNow() {
    return canvasShellTarget(selection, selectedProject?.id ?? null);
  }
  function canvasShellChord(kind: PaneKind): void {
    const target = canvasShellTargetNow();
    if (target === null || (kind !== 'shell' && kind !== 'files' && kind !== 'artifacts' && kind !== 'tasks')) return;
    const project = projects.find((p) => p.id === (target.kind === 'workspace' ? target.projectId : target.id));
    if (!project) return;
    if (kind === 'artifacts' || kind === 'tasks') {
      if (target.kind === 'project') {
        openShell({ kind: 'project', id: project.id }, project.name, kind);
        return;
      }
      const wsTarget = workspaces.find((w) => w.id === target.id) ?? readWorkspaces[target.projectId]?.find((w) => w.id === target.id);
      if (wsTarget) openShell({ kind: 'workspace', id: wsTarget.id }, wsTarget.name, kind);
      return;
    }
    if (!shellOk(target.kind === 'workspace' ? { kind: 'workspace', id: target.id } : { kind: 'project', id: target.id })) {
      toasts.show({ text: kind === 'files' ? STRINGS.files.noDirectory : STRINGS.shell.noDirectory, retry: null });
      return;
    }
    if (target.kind === 'project') {
      onProjectMenu(project, kind === 'files' ? 'files' : 'shell');
      return;
    }
    const ws = workspaces.find((w) => w.id === target.id) ?? readWorkspaces[target.projectId]?.find((w) => w.id === target.id);
    if (ws) onWorkspaceMenu(project, ws, kind === 'files' ? 'files' : 'shell', 'tree');
  }

  // Terminal and Files chords on a workspace or project pane that fills the body: the same rule as in a session (031),
  // where hiding the pane closes it.
  function toggleFullPaneKind(kind: PaneKind): void {
    if (!fullPaneShown || shellView === null) return;
    const next = togglePane({ ...DEFAULT_LAYOUT, kind: shellView.kind, shellShown: true }, kind);
    if (!next.shellShown) {
      hideShell();
      return;
    }
    setShellView({ ...shellView, kind: next.kind });
    setAnnouncement(STRINGS.files.shown(paneName(kind)));
    focusPaneContent(kind);
  }

  function hideShell() {
    const fromMenu = menuPaneRef.current;
    menuPaneRef.current = false;
    setShellView(null);
    if (fromMenu && openSession === null) {
      requestAnimationFrame(() => {
        (document.querySelector<HTMLElement>('.canvas-viewport') ?? document.querySelector<HTMLElement>('.centred-card button'))?.focus();
      });
    }
    if (openSession !== null) {
      hideSessionShell();
      return;
    }
    setAnnouncement(STRINGS.files.hidden(STRINGS.shell.title));
  }

  // Replace ↔ Split (D12): the shell stays shown and gets focus.
  // The mode button and the mode chord (038 R6, R7): the other mode becomes the session's own. With the pane hidden the
  // chord changes the mode only; the next show uses it (D8).
  function toggleSplitLayout(): void {
    if (sessionLayoutNow === null) return;
    const next = toggledMode(sessionLayoutNow, displayedMode(sessionLayoutNow, bodyPx));
    updateSessionLayout({ mode: next.mode, modeOwn: next.modeOwn });
    if (sessionLayoutNow.shellShown) focusPaneContent(sessionLayoutNow.kind);
  }

  // Width of the shell pane in Split, kept inside the 25–75 % range and the 320 px minimum (D14).
  function setShellWidth(pct: number, save: boolean): void {
    const value = shellWidthClamped(pct, bodyPx);
    if (save) {
      setDragPct(null);
      updateSessionLayout({ shellWidthPct: value });
    } else {
      setDragPct(value);
    }
  }

  function onSplitterPointerDown(e: React.PointerEvent<HTMLDivElement>): void {
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  // Returns the side pane's width for the drag tooltip (133), null when no drag is running.
  function onSplitterDragMove(e: React.PointerEvent<HTMLDivElement>): number | null {
    const body = bodyRef.current;
    if (body === null || !e.currentTarget.hasPointerCapture(e.pointerId)) return null;
    const rect = body.getBoundingClientRect();
    const pct = snapRightPct(shellWidthClamped(pointerWidthPct(e.clientX, rect), bodyPx));
    setShellWidth(pct, false);
    return pct;
  }

  function onSplitterPointerUp(e: React.PointerEvent<HTMLDivElement>): void {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (dragPct !== null) setShellWidth(dragPct, true);
  }

  // A cancelled drag (lost pointer, system gesture) drops the unsaved width: the stored one applies again.
  function onSplitterPointerCancel(e: React.PointerEvent<HTMLDivElement>): void {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragPct(null);
  }

  // Arrow keys (D10): Left widens the shell, Right narrows it; each press is saved.
  function onSplitterKey(e: React.KeyboardEvent<HTMLDivElement>): void {
    if (sessionLayoutNow === null) return;
    const next = keyWidthPct(displayedWidthPct(sessionLayoutNow, bodyPx), e.key);
    if (next === null) return;
    e.preventDefault();
    setShellWidth(next, true);
  }

  function onTileAction(session: SessionDto, action: SessionTileAction) {
    if (action === 'open' || action === 'search' || action === 'shell' || action === 'resume' || action === 'restart') {
      // No tile while a session view is open (its menu): what was recorded at opening stays.
      const tile = tileWorldRect(currentView, session.id);
      if (tile) openedTile.current = { id: session.id, x: tile.x, y: tile.y };
    }
    if (action === 'sendNow') {
      // Send now (016 D6): on failure the toast says why and the pending indicator stays (it is still queued).
      // Success is announced by the pending count going to zero (wakeAnnouncement), not here, so it is said once.
      window.seh.sessions
        .sendNow(session.id)
        .catch((err: unknown) => {
          const reason = err instanceof Error ? err.message : 'Try again.';
          toasts.show({ text: sendFailedText(session.name, reason), retry: null });
        });
    } else if (action === 'open') {
      setOpenSession(session);
      setAnnouncement(`Terminal opened: ${session.name}`);
    } else if (action === 'search') {
      setOpenSession(session);
      setHistoryOpen(true);
    } else if (action === 'shell') {
      setOpenSession(session);
      openShell({ kind: 'session', id: session.id }, session.name);
    } else if (action === 'resume') {
      setOpenSession(session);
      resume.start(session.id);
    } else if (action === 'rename') setSessionDialog({ kind: 'rename', session });
    else if (action === 'delete') setSessionDialog({ kind: 'delete', session });
    else if (action === 'restart') setSessionDialog({ kind: 'restart', session });
    else setSessionDialog({ kind: 'end', session });
  }

  // The session menu of a tree row (043): acts on that row's session and never changes the open session.
  function onSidebarAction(session: SessionDto, action: SessionTileAction) {
    const plan = sidebarActionPlan(action, session.id, openSession?.id ?? null);
    if (plan === 'historyOpen') setHistoryOpen(true);
    else if (plan === 'searchTarget') setSearchTarget(session);
    else if (plan === 'resume') {
      // Resume (043, user decision): the session opens, so its failure and progress show in its view.
      if (openSession?.id !== session.id) openedTile.current = null;
      setOpenSession(session);
      resume.start(session.id);
    }
    else if (plan === 'shell') openShell({ kind: 'session', id: session.id }, session.name);
    else {
      onTileAction(session, action);
      // From the sidebar, not from the tile, also where the action later opens the session (a failed restart).
      // Only that row's own record: a dialog on another row leaves the open session's.
      if (openSession?.id !== session.id && openedTile.current?.id === session.id) openedTile.current = null;
    }
  }

  // Leaving the open view also closes the history panel: it belongs to one session's view.
  // The canvas may not have the tile in focus-ready state on the first frame after the view unmounts: retry a few frames
  // until the tile button is the active element.
  // `beforeFocus` runs once, when the tile is in the DOM and before it takes focus (035 return pan).
  function focusTileWhenReady(sessionId: string, byKeyboard: boolean, framesLeft: number, beforeFocus?: () => void): void {
    requestAnimationFrame(() => {
      const tile = document.querySelector<HTMLButtonElement>(`[data-session-id="${CSS.escape(sessionId)}"] .session-tile__open`);
      if (tile !== null && beforeFocus) {
        beforeFocus();
        beforeFocus = undefined;
      }
      // The canvas must not scroll to the tile by itself: only the return pan moves the view (119).
      tile?.focus(byKeyboard ? KEYBOARD_FOCUS : { preventScroll: true });
      if (tile !== null && document.activeElement === tile) return;
      if (framesLeft > 0) focusTileWhenReady(sessionId, byKeyboard, framesLeft - 1, beforeFocus);
    });
  }
  // The canvas rectangle of an element on screen; null while the canvas is not drawn.
  function worldRect(view: CanvasView, selector: string): WorldRect | null {
    const host = hostRef.current;
    const el = document.querySelector<HTMLElement>(selector);
    if (!host || !el) return null;
    const hostBox = host.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const topLeft = screenToWorld(view, { x: box.left - hostBox.left, y: box.top - hostBox.top });
    const scale = scaleOf(view);
    return { x: topLeft.x, y: topLeft.y, width: box.width / scale, height: box.height / scale };
  }
  function tileWorldRect(view: CanvasView, sessionId: string): WorldRect | null {
    return worldRect(view, `article.session-tile[data-session-id="${CSS.escape(sessionId)}"]`);
  }
  // Return to canvas (035 req. 8, 119): the view moves only when the tile is not fully visible at the current zoom, and
  // for a session opened from its own tile only when that tile moved meanwhile. The rectangles are measured on screen,
  // so the tile's and the frame's layout stay CSS's.
  function panForReturn(view: CanvasView, sessionId: string, workspaceId: string, from: { x: number; y: number } | null): void {
    const host = hostRef.current;
    const tile = tileWorldRect(view, sessionId);
    const frame = worldRect(view, `[data-workspace-id="${CSS.escape(workspaceId)}"]`);
    if (!host || !tile || !frame) return;
    // Within a world pixel is the same place: screen rectangles carry rounding.
    if (from !== null && Math.abs(tile.x - from.x) < 1 && Math.abs(tile.y - from.y) < 1) return;
    const hostBox = host.getBoundingClientRect();
    const next = returnView(view, tile, frame, { width: hostBox.width, height: hostBox.height });
    if (next !== view) setView(next);
  }
  // byKeyboard: the chord returns focus to the tile with a focus ring; a click does not (focusVisible, Chromium 109+).
  function closeOpenView(byKeyboard = false) {
    const returnTo = openSession?.id ?? null;
    const returnWorkspace = openSession?.workspaceId ?? null;
    const from = openedTile.current?.id === returnTo ? openedTile.current : null;
    openedTile.current = null;
    setOpenSession(null);
    setHistoryOpen(false);
    // The shell pane is part of the open view; its process keeps running after the view closes.
    setAnnouncement('Back on canvas');
    // Focus returns to the tile the session was opened from (006 D15); the canvas re-renders first, so wait a frame.
    if (returnTo !== null) {
      const view = currentView;
      focusTileWhenReady(returnTo, byKeyboard, FOCUS_RETRY_FRAMES, returnWorkspace !== null ? () => panForReturn(view, returnTo, returnWorkspace, from) : undefined);
    }
  }

  // App keyboard shortcuts (018). The handler reads the latest state through a ref; it is registered once.
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteReload, setPaletteReload] = useState(0);
  const [paletteTree, setPaletteTree] = useState<{ status: 'loading' | 'ready' | 'error'; data: TreeData | null; archived: ArchivedTreeSession[] }>({
    status: 'loading',
    data: null,
    archived: [],
  });
  const [hintVisible, setHintVisible] = useState(false);
  const platform = platformOf(isMacPlatform());
  // A workspace's sessions as its canvas tiles show them (119).
  const tilesOf = (workspaceId: string): SessionDto[] => sessionsNewestFirst(sessionsByWorkspace[workspaceId] ?? []);
  // The current project's workspaces and their sessions in canvas order (018 "current" rules, 119 tile order).
  function appContext() {
    const projectWorkspaces = selectedProject && workspacesFor === selectedProject.id ? frameOrder(workspaces.filter((w) => w.projectId === selectedProject.id)) : [];
    const currentId = currentWorkspaceId({
      openWorkspaceId: openNow?.workspaceId ?? null,
      selectedWorkspaceId: selection?.kind === 'workspace' ? selection.id : null,
      projectWorkspaceIds: projectWorkspaces.map((w) => w.id),
    });
    const order: SessionRef[] = projectWorkspaces.flatMap((w) => tilesOf(w.id).map((s) => ({ id: s.id, workspaceId: w.id })));
    return { projectWorkspaces, currentId, order };
  }
  // Shows a session from any project: its project becomes the selected one (018: opening makes its workspace current).
  function showSession(session: SessionDto, projectId: string): void {
    setSelection({ kind: 'workspace', id: session.workspaceId, projectId });
    setDetailsProjectId(null);
    setHistoryOpen(false);
    openedTile.current = null;
    setOpenSession(session);
    setAnnouncement(`Terminal opened: ${session.name}`);
  }
  function readTree(): Promise<TreeData> {
    return loadTree(orderedProjects, {
      listWorkspaces: (projectId) => window.seh.projects.listWorkspaces(projectId),
      listSessions: (workspaceId) => window.seh.sessions.list(workspaceId),
      waitingIds: () => window.seh.sessions.hookStatuses().then((held) => new Set(held.filter((h) => h.status === 'needs_input').map((h) => h.sessionId))),
    });
  }
  // The palette reads the whole tree and the archived sessions (022) when it opens; Retry reads both again. One failure
  // shows the one message with Retry; whatever did load stays usable.
  useEffect(() => {
    if (!paletteOpen) return;
    let active = true;
    setPaletteTree({ status: 'loading', data: null, archived: [] });
    void Promise.allSettled([readTree(), loadArchived(orderedProjects, { archiveList: (id) => window.seh.projects.archiveList(id) })]).then(([tree, archived]) => {
      if (!active) return;
      setPaletteTree({
        status: tree.status === 'fulfilled' && archived.status === 'fulfilled' ? 'ready' : 'error',
        data: tree.status === 'fulfilled' ? tree.value : null,
        archived: archived.status === 'fulfilled' ? archived.value : [],
      });
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paletteOpen, paletteReload]);
  // The worktrees of the open session's repository (095), read beside the tree so they never delay it. Offered only
  // while the session view has a side pane.
  const paletteWorktreeSession =
    openNow !== null && openNow.status !== 'lost' && sessionLayoutNow !== null && detailsProject === null && !archivedOpen ? openNow.id : null;
  const [paletteWorktrees, setPaletteWorktrees] = useState<{ sessionId: string; status: 'ready' | 'error'; entries: WorktreeEntryDto[]; start: string | null } | null>(null);
  const paletteWorktreesRead = paletteWorktrees !== null && paletteWorktrees.sessionId === paletteWorktreeSession ? paletteWorktrees : null;
  const paletteProject = paletteWorktreeSession === null ? null : sehProject;
  useEffect(() => {
    if (!paletteOpen || paletteWorktreeSession === null) return;
    const sessionId = paletteWorktreeSession;
    let active = true;
    const done = (status: 'ready' | 'error', entries: WorktreeEntryDto[], start: string | null = null) => {
      if (active) setPaletteWorktrees({ sessionId, status, entries, start });
    };
    window.seh.worktrees
      .list({ kind: 'session', id: sessionId, ...(paletteProject === null ? {} : { project: paletteProject }) })
      .then((snapshot) => done(snapshot.state === 'error' ? 'error' : 'ready', snapshot.state === 'ok' ? snapshot.entries : [], snapshot.seh?.start ?? null))
      .catch(() => done('error', []));
    return () => {
      active = false;
      setPaletteWorktrees(null);
    };
  }, [paletteOpen, paletteReload, paletteWorktreeSession, paletteProject]);
  // A palette or shortcut list chord, menu item or Settings button counts as using the hint (018 "dismissed also by opening").
  function dismissHint(): void {
    if (!hintVisible) return;
    setHintVisible(false);
    void window.seh.uiState.set(HINT_KEY, true).catch(() => undefined);
  }
  // Settings asked for an overlay (018): it opens once, on mount.
  useEffect(() => {
    const request = takeOverlayRequest();
    if (request === null) return;
    // Opening either overlay counts as using the hint (018).
    setHintVisible(false);
    void window.seh.uiState.set(HINT_KEY, true).catch(() => undefined);
    if (request === 'palette') openPalette();
    else setShortcutsOpen(true);
  }, []);
  // The first-run hint (018): once per install, after the first start with a project.
  useEffect(() => {
    void window.seh.uiState.get(HINT_KEY).then(
      (seen) => setHintVisible(seen !== true),
      () => undefined,
    );
  }, []);

  function openSessionById(id: string): boolean {
    if (!selectedProject) return false;
    const found = Object.values(sessionsByWorkspace).flat().find((s) => s.id === id);
    if (!found) return false;
    showSession(found, selectedProject.id);
    return true;
  }
  // Every opening starts as loading, so the previous opening's read never preselects a row (095).
  function openPalette(): void {
    setPaletteTree({ status: 'loading', data: null, archived: [] });
    setPaletteOpen(true);
  }
  function runAction(action: ShortcutAction): void {
    const ctx = appContext();
    if (action === 'newSession') {
      const ws = ctx.projectWorkspaces.find((w) => w.id === ctx.currentId);
      if (ws) void quickStart(ws);
    } else if (action === 'archiveSession') {
      // 048: only on a session screen; does nothing while another dialog is open (no stacking). Same dialog as the menu.
      if (openNow !== null && sessionDialog === null) setSessionDialog({ kind: 'delete', session: openNow });
    } else if (action === 'backToCanvas') {
      // A workspace or project pane that fills the body closes, as its Back button does.
      if (!openSession) {
        if (fullPaneShown) hideShell();
        return;
      }
      // In the pane region of a shown pane, the chord hides the pane only (029 D4, 079 R11); otherwise it leaves the session view.
      const layout = sessionLayoutNow;
      if (layout !== null && backAction(layout, displayedMode(layout, bodyPx) === 'split', focusRegionRef.current) === 'hide-pane') hideSessionShell();
      else closeOpenView(true);
    } else if (action === 'nextSession' || action === 'previousSession') {
      const target = cycleSessionTarget({
        order: ctx.order,
        openSessionId: openSession?.id ?? null,
        openWorkspaceId: openSession?.workspaceId ?? null,
        currentWorkspaceId: ctx.currentId,
        direction: action === 'nextSession' ? 1 : -1,
      });
      if (target && target.id !== openSession?.id) openSessionById(target.id);
    } else if (action === 'nextNeedsInput') {
      const openId = openSession?.id ?? null;
      readTree().then(
        (tree) => {
          const result = nextNeedsInput({ entries: needsInputEntries(tree), openSessionId: openId });
          if (result.kind === 'message') {
            toasts.show({ text: result.text, retry: null });
            return;
          }
          const target = tree.sessions.find((s) => s.session.id === result.sessionId);
          if (target) showSession(target.session, target.project.id);
        },
        () => toasts.show({ text: 'Could not read the sessions that need input.', retry: null }),
      );
    } else if (action === 'settings') {
      window.location.hash = '#settings';
    } else if (action === 'search') {
      findHere();
    } else if (action === 'focusBar') {
      if (openSession) backButton.current?.focus();
    } else if (action === 'showReviewNotes') {
      // The footer state is shared by the Changes and Files footers (060).
      setFooterExpanded(true);
    } else if (action === 'toggleShell') {
      toggleSessionShell();
    } else if (action === 'files') {
      togglePaneKind('files');
    } else if (action === 'changes') {
      togglePaneKind('changes');
    } else if (action === 'worktrees') {
      togglePaneKind('worktrees');
    } else if (action === 'artifacts') {
      togglePaneKind('artifacts');
    } else if (action === 'tasks') {
      togglePaneKind('tasks');
    } else if (action === 'switchFocus') {
      switchFocusPane();
    } else if (action === 'toggleSidePaneMode') {
      toggleSplitLayout();
    }
  }

  // Session view (029 D1, D4): the shortcut shows or hides the shell pane whatever has focus. Showing it moves focus to
  // the shell terminal; hiding it moves focus to the session terminal.
  function toggleSessionShell(): void {
    if (openSession === null) {
      if (fullPaneShown) toggleFullPaneKind('shell');
      else canvasShellChord('shell');
      return;
    }
    if (sessionLayoutNow === null) {
      pendingShowRef.current = openSession.id;
      return;
    }
    togglePaneKind('shell');
  }
  // Zoom keys belong to the canvas (Canvas.tsx listens itself); the menu re-sends them as a key press.
  function sendZoomKey(key: '=' | '-' | '0'): void {
    const code = key === '=' ? 'Equal' : key === '-' ? 'Minus' : 'Digit0';
    window.dispatchEvent(new KeyboardEvent('keydown', { key, code, metaKey: platform === 'mac', ctrlKey: platform !== 'mac' }));
  }
  function toggleOverlay(kind: 'palette' | 'shortcutList'): void {
    dismissHint();
    if (kind === 'palette') {
      setShortcutsOpen(false);
      if (paletteOpen) setPaletteOpen(false);
      else openPalette();
    } else {
      setPaletteOpen(false);
      setShortcutsOpen((open) => !open);
    }
  }
  function onAppKey(e: KeyboardEvent): void {
    if (e.defaultPrevented) return;
    const match = matchShortcut(e, platform);
    if (match === null) return;
    // The two overlay chords work over each other and over any modal (018: the palette chord replaces the list).
    if (match.action === 'shortcutList') {
      e.preventDefault();
      toggleOverlay('shortcutList');
      return;
    }
    if (match.action === 'palette') {
      e.preventDefault();
      toggleOverlay('palette');
      return;
    }
    // Every other chord waits while a modal dialog or the palette is open; zoom belongs to the canvas.
    if (paletteOpen || document.querySelector('[aria-modal="true"]') !== null) return;
    if (['zoomIn', 'zoomOut', 'zoomReset'].includes(match.action)) return;
    if (e.repeat && match.action === 'newSession') return;
    e.preventDefault();
    runAction(match.action);
  }
  const shortcutRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  shortcutRef.current = onAppKey;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => shortcutRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // macOS menu items (018) run the same action as their shortcut.
  const menuRef = useRef<(command: string) => void>(() => undefined);
  menuRef.current = (command: string) => {
    const parsed = parseMenuCommand(command);
    if (parsed === null) return;
    if (parsed.action === 'palette') toggleOverlay('palette');
    else if (parsed.action === 'shortcutList') toggleOverlay('shortcutList');
    else if (paletteOpen || document.querySelector('[aria-modal="true"]') !== null) return;
    else if (parsed.action === 'zoomIn') sendZoomKey('=');
    else if (parsed.action === 'zoomOut') sendZoomKey('-');
    else if (parsed.action === 'zoomReset') sendZoomKey('0');
    else runAction(parsed.action);
  };
  useEffect(() => window.seh.app.onMenuCommand((command) => menuRef.current(command)), []);

  // Command palette items (018): needs input, sessions, workspaces and projects of every project, and actions.
  // The object "Open shell" acts on (029 D3): the open session, else the current workspace, else the selected project.
  // The first of: the open session, the current workspace, the selected project; only when it has a directory.
  function paletteScopeTarget(): { scope: ShellScopeDto; name: string } | null {
    const ctx = appContext();
    if (openSession !== null) return { scope: { kind: 'session', id: openSession.id }, name: openSession.name };
    const current = ctx.projectWorkspaces.find((w) => w.id === ctx.currentId);
    if (current) return { scope: { kind: 'workspace', id: current.id }, name: current.name };
    if (selectedProject) return { scope: { kind: 'project', id: selectedProject.id }, name: selectedProject.name };
    return null;
  }
  // Where the palette's tasks come from (102): as above, but a session without a side pane has none.
  function paletteTasksTarget(): { scope: ShellScopeDto; name: string } | null {
    return openSession !== null && paletteWorktreeSession === null ? null : paletteScopeTarget();
  }
  // A task picked in the palette (102): the Tasks tab opens on it, with focus on its row.
  function showPaletteTask(taskKey: string): void {
    const target = paletteTasksTarget();
    if (target === null) return;
    if (target.scope.kind !== 'session') {
      setDetailsProjectId(null);
      setHistoryOpen(false);
    }
    setTaskReveal({ scopeKey: shellScopeKey(target.scope), taskKey });
    openShell(target.scope, target.name, 'tasks', `.tasks-list [data-row="${CSS.escape(rowId(taskKey))}"][tabindex="0"]`);
  }
  function currentShellTarget(): { scope: ShellScopeDto; name: string } | null {
    const candidate = paletteScopeTarget();
    return candidate !== null && shellOk(candidate.scope) ? candidate : null;
  }

  // Command palette items (018).
  function buildPaletteItems(): PaletteItem[] {
    const ctx = appContext();
    const tree = paletteTree.data;
    const current = ctx.projectWorkspaces.find((w) => w.id === ctx.currentId);
    // Session rows carry the live 011 status and the unread mark (022): shown as a badge and matched by the query.
    const sessionItems = paletteSessionItems({
      tree,
      archived: paletteTree.archived,
      liveStatus,
      staleIds,
      unreadIds: summary?.unread ?? NO_UNREAD,
      activityAt,
      visitOrder: visits.history.map((v) => v.sessionId),
      visitNumbers: visits.marks.sessions,
    });
    const workspaceItems: PaletteItem[] = (tree?.workspaces ?? []).map((w) => ({
      id: `workspace:${w.id}`,
      group: 'Workspaces',
      name: w.name,
      context: tree?.projects.find((p) => p.id === w.projectId)?.name ?? '',
    }));
    const projectItems: PaletteItem[] = orderedProjects.map((p) => ({ id: `project:${p.id}`, group: 'Projects', name: p.name, context: '' }));
    // An action that cannot run now is not listed (095). `forSession`: it acts on the open session.
    const action = (id: string, name: string, extra: Partial<PaletteItem> = {}): PaletteItem => {
      const chordAction = ACTION_CHORD_IDS[id];
      return { id: `action:${id}`, group: 'Actions', name, context: '', chord: chordAction ? primaryChord(chordAction, platform) : undefined, ...extra };
    };
    const inSession = openSession !== null;
    const own = { forSession: inSession };
    const canvasShown =
      !inSession && !fullPaneShown && detailsProject === null && !archivedOpen && selectedProject !== null && workspacesFor === selectedProject?.id && workspaces.length > 0;
    const actions: PaletteItem[] = [
      ...(current !== undefined ? [action('newSession', 'New session', own), action('new-dialog', STRINGS.palette.newSessionDialog, own)] : []),
      ...(currentShellTarget() !== null ? [action('openShell', STRINGS.shell.open, own), action('openFiles', STRINGS.files.browse, own)] : []),
      // Artifacts need no directory (083): listed whenever a target exists.
      ...(paletteScopeTarget() !== null ? [action('openArtifacts', STRINGS.artifacts.browse, own)] : []),
      ...(paletteTargetKey !== null && paletteSeh === paletteTargetKey ? [action('openTasks', STRINGS.tasks.browse, own)] : []),
      ...(inSession ? [action('showReviewNotes', 'Show review notes', own), action('archiveSession', 'Archive session', { destructive: true })] : []),
      ...(canvasShown ? [action('fitAll', 'Fit all')] : []),
      action('settings', 'Settings'),
      action('shortcutList', 'Keyboard shortcuts'),
      // macOS quits from its menu bar.
      ...(platform === 'mac' ? [] : [action('quit', STRINGS.palette.quit)]),
    ];
    return [...sessionItems, ...worktreeItems(), ...workspaceItems, ...projectItems, ...actions, ...(paletteTasksRead?.items ?? [])];
  }

  // The Worktrees group (095): the available worktrees, only when there is another one to switch to. A row is matched by
  // its branch (or short head) and folder name.
  function worktreeItems(): PaletteItem[] {
    const read = paletteWorktreesRead;
    if (read === null) return [];
    const available = read.entries.filter(isActivatable);
    // In a seh view the only entry is worth offering when it is not the one a session stands in (113).
    if (available.length < (paletteProject !== null && !available.some((e) => e.current) ? 1 : 2)) return [];
    const chosen = viewWorktreeOf(read.sessionId);
    return available.map((entry) => ({
      id: `worktree:${entry.path}`,
      group: 'Worktrees',
      name: entry.branch ?? STRINGS.worktrees.detached(shortHead(entry.head)),
      matchName: entry.branch ?? shortHead(entry.head),
      context: entry.path.split('/').filter(Boolean).at(-1) ?? entry.path,
      chips: [
        // With none chosen: the session's own entry, else the starting place of a seh project (113).
        ...((chosen === null ? entry.current || (!available.some((e) => e.current) && entry.path === read.start) : entry.path === chosen) ? [STRINGS.palette.shownBadge] : []),
        ...(entry.current ? [STRINGS.worktrees.currentBadge] : []),
      ],
    }));
  }

  // A worktree picked in the palette (095): a view change only, as in 061. The pane stays on Terminal, Files or Changes;
  // otherwise it shows Changes. Focus goes to the content and the worktree is announced.
  function viewPaletteWorktree(path: string): void {
    const entry = paletteWorktreesRead?.entries.find((e) => e.path === path);
    if (entry === undefined || openSession === null || sessionLayoutNow === null || paletteWorktreesRead?.sessionId !== openSession.id) return;
    const sessionId = openSession.id;
    const choice = worktreeChoice(entry);
    setViewWorktree(sessionId, choice);
    setShellWorktree({ kind: 'session', id: sessionId }, choice, choice === null ? null : paletteProject);
    const { shellShown, kind: shownKind } = sessionLayoutNow;
    const kind: PaneKind = shellShown && (shownKind === 'shell' || shownKind === 'files' || shownKind === 'changes') ? shownKind : 'changes';
    updateSessionLayout({ kind, shellShown: true });
    setFocusRegion('pane');
    // Cleared first: the same words twice are announced twice.
    setAnnouncement('');
    requestAnimationFrame(() => {
      setAnnouncement(STRINGS.worktreeView.showing(entry.branch ?? shortHead(entry.head)));
      if (kind === 'changes') focusChangesList();
      else focusPaneWhenReady(kind === 'files' ? '.files-tree [role="treeitem"][tabindex="0"]' : '.xterm-helper-textarea');
    });
  }

  function runPaletteItem(item: PaletteItem): void {
    setPaletteOpen(false);
    if (item.id === 'action:openShell') {
      const shell = currentShellTarget();
      if (shell !== null) openShell(shell.scope, shell.name);
      return;
    }
    if (item.id === 'action:openFiles') {
      const shell = currentShellTarget();
      if (shell !== null) openShell(shell.scope, shell.name, 'files');
      return;
    }
    if (item.id === 'action:openArtifacts') {
      const target = paletteScopeTarget();
      if (target !== null) openShell(target.scope, target.name, 'artifacts');
      return;
    }
    if (item.id === 'action:openTasks') {
      const target = paletteScopeTarget();
      if (target !== null) openShell(target.scope, target.name, 'tasks');
      return;
    }
    const sep = item.id.indexOf(':');
    const kind = item.id.slice(0, sep);
    const id = item.id.slice(sep + 1);
    if (kind === 'task') {
      showPaletteTask(id);
      return;
    }
    if (kind === 'worktree') {
      viewPaletteWorktree(id);
      return;
    }
    const target = paletteTarget(item.id, paletteTree.data, paletteTree.archived);
    if (target?.kind === 'session') {
      // 035 req. 9: no centring here. Back to canvas pans only when the tile is not fully visible (panForReturn).
      expandProject(target.projectId);
      showSession(target.session, target.projectId);
    } else if (target?.kind === 'workspace') {
      // 022: the same path as selecting the workspace in the tree (004, 038 R2): show and focus its frame, also once the
      // frames of another project have loaded.
      expandProject(target.workspace.projectId);
      showWorkspace(target.workspace);
    } else if (target?.kind === 'archived') {
      // 022: the 006 D15 entry path: project details on the Archive tab, the session selected, its output in the dialog.
      setOpenSession(null);
      setHistoryOpen(false);
      openDetails(target.projectId, target.sessionId);
    } else if (kind === 'session' || kind === 'needs' || kind === 'workspace' || kind === 'archived') {
      // The row's data is gone (a reload in flight): nothing to open.
    } else if (kind === 'project') {
      setSelection({ kind: 'project', id });
    } else if (id === 'new-dialog') {
      const ctx = appContext();
      const ws = ctx.projectWorkspaces.find((w) => w.id === ctx.currentId);
      if (ws) setSessionDialog({ kind: 'new', workspace: ws });
    } else if (id === 'fitAll') window.dispatchEvent(new Event(FIT_ALL_EVENT));
    else if (id === 'quit') void window.seh.app.requestQuit().catch(() => undefined);
    else if (id === 'shortcutList') toggleOverlay('shortcutList');
    else runAction(id as ShortcutAction);
  }

  // The last session read and the project it was for.
  const [sessionsRead, setSessionsRead] = useState<SessionsRead | null>(null);
  const sessionsLoad = sessionsState(sessionsRead, workspacesFor);
  const [sessionsError, setSessionsError] = useState('');
  // Resume (036): lost and exited sessions resume when opened; a killed one resumes by its Resume button or menu item.
  const resume = useSessionResume(openNow, (resumed) => {
    setSessionsReload((n) => n + 1);
    setOpenSession((open) => (open?.id === resumed.id ? resumed : open));
  });
  const resumeBusy = resume.state.kind === 'resuming' && openNow !== null && resume.state.id === openNow.id;
  const resumeFailure = resume.state.kind === 'failed' && openNow !== null && resume.state.id === openNow.id ? resume.state : null;
  // A resume started from a tree row (043) has no open view to show its failure: the toast says why, as for Send now.
  useEffect(() => {
    if (resume.state.kind === 'failed' && resume.state.id !== openSession?.id) {
      toasts.show({ text: `Could not resume the session: ${resume.state.reason}`, retry: null });
    }
  }, [resume.state]);
  const restartFailure = openNow !== null ? resume.restartFailures[openNow.id] : undefined;
  // Focus goes to Resume after a failed restart (087), a frame after the closing dialog has given focus back.
  useEffect(() => {
    if (focusResumeId === null || openNow?.id !== focusResumeId) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        resumeButton.current?.focus();
        setFocusResumeId(null);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusResumeId, openNow]);
  // Status summary (011): refreshed when a session's status changes and on each sessions reload.
  const [summary, setSummary] = useState<StatusSummaryDto | null>(null);
  // Cost per project, workspace, session (015): refreshed on each usage change pushed by the main process.
  const { costs, error: costError } = useCostSummaries(projects.map((p) => p.id));
  // The last hook status per session (011): tiles and the open view show it; a session with none is Unknown.
  const [liveStatus, setLiveStatus] = useState<Record<string, string>>({});
  // When the renderer last saw a status or thumbnail change of each session (025 recency for the palette).
  const [activityAt, setActivityAt] = useState<Record<string, number>>({});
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
      // The harness that Restart harness stops may report its exit on the way (087).
      if (change.status === 'exited' && restartHeld.current?.id === change.sessionId) return;
      setLiveStatus((prev) => ({ ...prev, [change.sessionId]: change.status }));
      setActivityAt((prev) => ({ ...prev, [change.sessionId]: Date.now() }));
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
    // Until the project's workspaces are read there is nothing to read sessions of.
    if (workspacesFor === null) return;
    let cancelled = false;
    // No 'loading' here: a reload keeps the current tiles until the fresh list arrives (the grid must not unmount).
    void (async () => {
      try {
        const lists: Record<string, SessionDto[]> = {};
        for (const ws of workspaces) {
          const list = await window.seh.sessions.list(ws.id);
          lists[ws.id] = list.map((s) => (restartHeld.current?.id === s.id ? restartHeld.current : s));
        }
        const ids = Object.values(lists).flatMap((list) => list.map((s) => s.id));
        const stored = ids.length > 0 ? await window.seh.sessions.thumbnails(ids) : {};
        if (cancelled) return;
        setSessionsByWorkspace(lists);
        // Thumbnails pushed while this load was in flight are newer than the stored ones: they win.
        setThumbnails((prev) => ({ ...stored, ...prev }));
        setSessionsRead({ projectId: workspacesFor, state: 'ready' });
      } catch (err) {
        if (cancelled) return;
        setSessionsError(reasonOf(err));
        setSessionsRead({ projectId: workspacesFor, state: 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workspaces, workspacesFor, sessionsReload]);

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

  useEffect(
    () =>
      window.seh.sessions.onThumbnail((event) => {
        setThumbnails((prev) => ({ ...prev, [event.sessionId]: event.text }));
        setActivityAt((prev) => ({ ...prev, [event.sessionId]: Date.now() }));
      }),
    [],
  );
  // A prompt named a task key that several seh projects hold (112): the message stays until it is closed.
  useEffect(
    () => window.seh.tasks.onAmbiguous((event) => void toasts.add({ text: STRINGS.tasks.ambiguousKey(event.sessionName, event.keys), sticky: true, pinned: true })),
    // The toast API is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // A session ended or was lost in main (exit, reconciliation): reload the lists so its tile and open view update.
  useEffect(() => window.seh.sessions.onChanged(() => setSessionsReload((n) => n + 1)), []);
  // Sessions archived to make room for a new one (045): a toast names the workspace; "Show archive" opens the Archive tab.
  useEffect(
    () =>
      window.seh.sessions.onAutoArchived((event) => {
        toasts.add({
          text: STRINGS.sessionLimit.archivedToast(event.workspaceName, event.count, event.limit),
          retry: null,
          action: {
            label: STRINGS.sessionLimit.showArchive,
            run: () => showArchiveOf(event.projectId),
          },
        });
      }),
    // Captures only stable setters and the toast API, so it is subscribed once.
    [],
  );

  const selectedProject = useMemo(() => {
    if (!selection) return projects[0] ?? null;
    if (selection.kind === 'project') return projects.find((p) => p.id === selection.id) ?? projects[0] ?? null;
    return projects.find((p) => p.id === selection.projectId) ?? projects[0] ?? null;
  }, [projects, selection]);
  // Whether the palette's target is in a seh directory (099), read while the palette is open.
  const [paletteSeh, setPaletteSeh] = useState<string | null>(null);
  const paletteTargetNow = paletteOpen ? paletteScopeTarget() : null;
  const paletteTargetKey = paletteTargetNow === null ? null : shellScopeKey(paletteTargetNow.scope);
  useEffect(() => {
    setPaletteSeh(null);
    if (paletteTargetNow === null || paletteTargetKey === null) return;
    let cancelled = false;
    window.seh.tasks.has(paletteTargetNow.scope).then(
      (found) => {
        if (!cancelled && found) setPaletteSeh(paletteTargetKey);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [paletteTargetKey]);
  // The seh tasks of the palette's scope (102), read beside the tree so they never delay it: a read of files only, no
  // tracker call and no seh script.
  const paletteTaskTarget = paletteOpen ? paletteTasksTarget() : null;
  const paletteTaskKey = paletteTaskTarget === null ? null : shellScopeKey(paletteTaskTarget.scope);
  const [paletteTasks, setPaletteTasks] = useState<{ key: string; status: 'ready' | 'error'; items: PaletteItem[]; heading?: string } | null>(null);
  const paletteTasksRead = paletteTasks !== null && paletteTasks.key === paletteTaskKey ? paletteTasks : null;
  useEffect(() => {
    if (paletteTaskTarget === null || paletteTaskKey === null) return;
    const key = paletteTaskKey;
    let active = true;
    const done = (status: 'ready' | 'error', items: PaletteItem[], heading?: string) => {
      if (active) setPaletteTasks({ key, status, items, heading });
    };
    window.seh.tasks
      .list(paletteTaskTarget.scope)
      .then((snapshot) => {
        if (snapshot.state !== 'ok') return done('ready', []);
        const failed = snapshot.configError !== null || snapshot.folderErrors.length > 0;
        // With several seh projects the group says whose tasks these are (111).
        const seh = snapshot.seh !== undefined && snapshot.seh.projects.length > 1 ? snapshot.seh.project : null;
        done(failed ? 'error' : 'ready', paletteTaskItems(snapshot), seh === null ? undefined : STRINGS.tasks.paletteProject(seh));
      })
      .catch(() => done('error', []));
    return () => {
      active = false;
      setPaletteTasks(null);
    };
    // The scope is told apart by its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paletteTaskKey, paletteReload]);

  // The menu's disabled items follow the window (018): an open session, the canvas, a current workspace.
  const openSessionId = openSession?.id ?? null;
  const canvasShown = openSession === null && detailsProjectId === null && !archivedOpen && !fullPaneShown;
  const hasWorkspaceNow = appContext().currentId !== null;
  // Terminal and Files act on the canvas when a workspace or project is the target (079 R10f).
  const canvasShellNow = openSessionId === null && canvasShellTargetNow() !== null;
  useEffect(() => {
    void window.seh.app
      .setMenuState({ sessionOpen: openSessionId !== null, canvas: canvasShown, hasWorkspace: hasWorkspaceNow, paneOpen: fullPaneShown, canvasShell: canvasShellNow })
      .catch(() => undefined);
  }, [openSessionId, canvasShown, hasWorkspaceNow, fullPaneShown, canvasShellNow]);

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
      if (request.kind !== 'canvas') toasts.show({ text: STRINGS.sessionGone, retry: null });
      return;
    }
    setSelection({ kind: 'workspace', id: request.workspaceId, projectId: request.projectId });
    setExpanded((list) => (list.includes(request.projectId) ? list : [...list, request.projectId]));
    openedTile.current = null;
    setOpenSession(session);
    setAnnouncement(`Terminal opened: ${session.name}`);
  }

  const [loadError, setLoadError] = useState('');
  // The reason the selected project's workspaces could not be read, and the Retry counter.
  const [workspacesError, setWorkspacesError] = useState<string | null>(null);
  const [workspacesReload, setWorkspacesReload] = useState(0);

  // Restore persisted state, then load projects and profiles. Loading and error states are rendered below.
  const load = useCallback(async () => {
    setLoadState('loading');
    try {
      const [projectList, profileList, savedSelection, savedExpanded, savedWidth, savedExpandedWorkspaces, savedOrder] = await Promise.all([
        window.seh.projects.list(),
        window.seh.harness.list(),
        window.seh.uiState.get(KEY_SELECTED),
        window.seh.uiState.get(KEY_EXPANDED),
        window.seh.uiState.get(KEY_TREE_WIDTH),
        window.seh.uiState.get(KEY_EXPANDED_WORKSPACES),
        // An order that cannot be read is creation order, with no message.
        window.seh.uiState.get(SIDEBAR_ORDER_KEY).catch(() => null),
      ]);
      sidebar.restore(savedOrder);
      setProjects(projectList);
      setProfiles(profileList);
      setExpanded(asStringArray(savedExpanded));
      setExpandedWorkspaces(asStringArray(savedExpandedWorkspaces));
      setTreeWidth(typeof savedWidth === 'number' ? savedWidth : DEFAULT_TREE_WIDTH);
      const restored = asSelection(savedSelection);
      setSelection(restored);
      setLoadState('ready');
    } catch (err) {
      setLoadError(reasonOf(err));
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
    setWorkspacesError(null);
    if (!selectedProject) return;
    let cancelled = false;
    void (async () => {
      let read: [WorkspaceDto[], unknown, unknown];
      try {
        read = await Promise.all([
          window.seh.projects.listWorkspaces(selectedProject.id),
          window.seh.uiState.get(viewKey(selectedProject.id)),
          window.seh.uiState.get(collapsedKey(selectedProject.id)),
        ]);
      } catch (err) {
        if (!cancelled) setWorkspacesError(reasonOf(err));
        return;
      }
      const [list, savedView, savedCollapsed] = read;
      if (cancelled) return;
      setWorkspaces(list);
      setWorkspacesFor(selectedProject.id);
      if (isCanvasView(savedView)) setViews((v) => ({ ...v, [selectedProject.id]: savedView }));
      setCollapsedByProject((c) => ({ ...c, [selectedProject.id]: liveCollapsedIds(asStringArray(savedCollapsed), list) }));
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedProject, workspacesReload]);
  // A focus request whose frame is not among the loaded workspaces of the selected project will never apply: drop it,
  // so it cannot fire on a later, unrelated canvas mount (022).
  useEffect(() => {
    if (focusRequest === null || selectedProject === null || workspacesFor !== selectedProject.id) return;
    if (!workspaces.some((w) => w.id === focusRequest.id)) setFocusRequest(null);
  }, [focusRequest, selectedProject, workspacesFor, workspaces]);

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

  useEffect(() => {
    if (loadState !== 'ready') return;
    void window.seh.uiState.set(KEY_EXPANDED_WORKSPACES, expandedWorkspaces).catch(() => undefined);
  }, [expandedWorkspaces, loadState]);

  // A workspace whose first session was just added expands once (035 req. 4). Counts come from the canvas lists of the
  // shown project and from the lists read for the other open projects; the last counts are kept per workspace.
  const workspaceCounts = useRef<Record<string, number>>({});
  useEffect(() => {
    // Not before the saved expansion is read: load() replaces the list.
    if (loadState !== 'ready') return;
    const current: Record<string, number> = {};
    for (const [id, list] of Object.entries({ ...knownSessions, ...sessionsByWorkspace })) current[id] = list.length;
    const added = firstSessionAdded(workspaceCounts.current, current);
    workspaceCounts.current = current;
    if (added.length > 0) setExpandedWorkspaces((list) => [...list, ...added.filter((id) => !list.includes(id))]);
  }, [knownSessions, sessionsByWorkspace, loadState]);

  const currentView = selectedProject ? (views[selectedProject.id] ?? DEFAULT_VIEW) : DEFAULT_VIEW;

  function setView(next: CanvasView) {
    if (!selectedProject) return;
    setViews((v) => ({ ...v, [selectedProject.id]: next }));
    void window.seh.uiState.set(viewKey(selectedProject.id), { ...next }).catch(() => undefined);
  }

  const collapsedIds = selectedProject ? (collapsedByProject[selectedProject.id] ?? NO_COLLAPSED) : NO_COLLAPSED;
  function setCollapsedIds(ids: string[]) {
    if (!selectedProject) return;
    setCollapsedByProject((c) => ({ ...c, [selectedProject.id]: ids }));
    // Main fits the layout against the stored collapsed ids (expanding pushes the frames below down), so the list is
    // read again once they are saved.
    void window.seh.uiState
      .set(collapsedKey(selectedProject.id), ids)
      .then(() => setWorkspacesReload((n) => n + 1))
      .catch(() => undefined);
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

  // The tree shows the project's workspaces, so the selected node is visible (022 palette results).
  function expandProject(projectId: string) {
    setExpanded((list) => (list.includes(projectId) ? list : [...list, projectId]));
  }

  function selectWorkspace(ws: WorkspaceDto) {
    setSelection({ kind: 'workspace', id: ws.id, projectId: ws.projectId });
    setFocusRequest({ id: ws.id, nonce: nextFocusNonce() });
  }

  // The canvas in place of the open session view, project details and the archive view (038 Q5).
  function showCanvas() {
    setDetailsProjectId(null);
    setArchivedOpen(false);
    setHistoryOpen(false);
    setOpenSession(null);
  }

  // A workspace picked in the tree or the palette (038 R2): the canvas shows with its frame selected and focused.
  function showWorkspace(ws: WorkspaceDto) {
    showCanvas();
    selectWorkspace(ws);
  }

  // A project picked in the tree (038 R3): the canvas shows with that project selected; the click still expands or
  // collapses it.
  function showProject(projectId: string, toggle: boolean) {
    showCanvas();
    setSelection({ kind: 'project', id: projectId });
    if (toggle) setExpanded((list) => expandedAfterClick(list, projectId, selectedProject?.id === projectId));
  }

  // New workspace: first free spot in the visible area, then the canvas pans to it (004 D-placement).
  async function createWorkspace(project: ProjectDto, input: { name: string; harnessProfileId: string; directory: string | null }) {
    const size = viewportSize();
    const visible = visibleWorld(currentView, size);
    // Main fits and stores the layout on every list call and checks new frames against those stored heights, so place
    // against the same list rather than the local state (which may hold other heights or be missing frames).
    const fresh = await window.seh.projects.listWorkspaces(project.id);
    // Collapsed frames are drawn at header height; place against that, and tell main which ones are collapsed.
    const place = findClusterPosition(
      fresh.map((w) => ({ id: w.id, x: w.x, y: w.y, width: w.width, height: collapsedIds.includes(w.id) ? collapsedFrameHeight() : w.height })),
      { width: frameWidthForColumns(NEW_FRAME_COLUMNS), height: frameHeightForRows(1) },
      visible,
    );
    const created = await window.seh.projects.createWorkspace(project.id, input, place);
    setWorkspaces([...fresh, created]);
    setSelection({ kind: 'workspace', id: created.id, projectId: created.projectId });
    const rect = { x: created.x, y: created.y, width: created.width, height: created.height };
    setView(centreOn(currentView, rect, size));
    setFocusRequest({ id: created.id, nonce: nextFocusNonce() });
    setAnnouncement(`${created.name} created`);
    toasts.show({ text: 'Workspace saved', retry: null });
    setDialog(null);
  }

  async function saveProject(input: { name: string; harnessProfileId: string; directory: string | null }, editing: ProjectDto | null) {
    const saved = editing
      ? await window.seh.projects.update(editing.id, input)
      : await window.seh.projects.create(input);
    setProjects((list) => (editing ? list.map((p) => (p.id === saved.id ? saved : p)) : [...list, saved]));
    // Saving shows the canvas with the project selected, even when a session view was open (it would otherwise hide the empty-project state).
    showCanvas();
    setSelection({ kind: 'project', id: saved.id });
    setAnnouncement('Project saved');
    toasts.show({ text: 'Project saved', retry: null });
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
      toasts.show({ text: 'Workspace saved', retry: null });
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
    const width = frameWidthForColumns(values.columns);
    const count = sessionsByWorkspace[workspace.id]?.length ?? 0;
    const height = effectiveHeight(snap(values.height), count, values.columns);
    // The frame's own stored height, even when collapsed: the claimed rect is for the height being saved (020).
    const currentHeight = workspaceFrame(workspace, count).height;
    const claimed = { x, y, width, height: claimedHeight(height, minFrameHeight(count, values.columns), currentHeight) };
    const clash = workspaces.find(
      (w) => w.projectId === workspace.projectId && w.id !== workspace.id && overlaps(workspaceFrame(w, sessionsByWorkspace[w.id]?.length ?? 0, collapsedIds.includes(w.id)), claimed),
    );
    if (clash) return STRINGS.refusedMove(workspace.name, clash.name);
    try {
      const saved = await window.seh.projects.setGeometry(workspace.id, {
        x,
        y,
        width,
        height,
      });
      setWorkspaces((list) => list.map((w) => (w.id === saved.id ? saved : w)));
      setAnnouncement(STRINGS.resized(workspace.name, values.columns, height));
      return null;
    } catch (err) {
      return reasonOf(err);
    }
  }

  // "+" and the empty frame's "New session" (017): start with the default harness at once and open the session. A
  // harness or directory that cannot start opens the dialog, which says why; a failed start offers it as "Options…".
  async function quickStart(ws: WorkspaceDto): Promise<void> {
    if (startingRef.current.has(ws.id)) return;
    const plan = quickStartFor(ws, profiles, viewportCells());
    if (plan.kind === 'dialog') {
      setSessionDialog({ kind: 'new', workspace: ws });
      return;
    }
    startingRef.current.add(ws.id);
    setStartingIds([...startingRef.current]);
    try {
      await startAndShow(ws, plan.input);
    } finally {
      startingRef.current.delete(ws.id);
      setStartingIds([...startingRef.current]);
    }
  }

  // Starts a session and opens its view; null after a refused start, which is shown with its reason.
  async function startAndShow(ws: WorkspaceDto, input: SessionStartDto): Promise<SessionDto | null> {
    const source = takeover.source();
    try {
      const session = await window.seh.sessions.start(input);
      takeover.apply(source, session, ws);
      setSessionsReload((n) => n + 1);
      setSelection({ kind: 'workspace', id: ws.id, projectId: ws.projectId });
      setHistoryOpen(false);
      setDetailsProjectId(null);
      setOpenSession(session);
      setAnnouncement(`Terminal opened: ${session.name}`);
      return session;
    } catch (err) {
      showStartFailure(ws, reasonOf(err));
      return null;
    }
  }

  function showStartFailure(ws: WorkspaceDto, reason: string): void {
    toasts.show({
      text: STRINGS.sessionNotStarted(reason),
      retry: null,
      sticky: true,
      action: { label: 'Options…', run: () => setSessionDialog({ kind: 'new', workspace: ws }) },
    });
  }

  // Goes to a session of a task (100); the one on screen shows its harness.
  async function openTaskSession({ id, workspaceId, projectId }: SehTaskSessionDto): Promise<void> {
    if (openSession?.id === id) {
      showHarnessOf(id);
      return;
    }
    const session = await window.seh.sessions.list(workspaceId).then((list) => list.find((s) => s.id === id), () => undefined);
    if (session === undefined) toasts.show({ text: STRINGS.sessionGone, retry: null });
    else showSession(session, projectId);
  }

  // Shows and focuses the harness of the session on screen (100); does nothing when the user is somewhere else by then.
  function showHarnessOf(sessionId: string): void {
    if (openSession?.id !== sessionId || detailsProject !== null || archivedOpen) return;
    if (document.activeElement?.closest('[role="dialog"]')) return;
    focusHarness();
    if (sessionLayoutNow?.shellShown === true && displayedMode(sessionLayoutNow, bodyPx) === 'replace') updateSessionLayout({ shellShown: false });
  }
  const taskRunner = useTaskRunner({
    openSessionId: openSession?.id ?? null,
    openSessionProfileId: openSession?.harnessProfileId ?? null,
    knownWorkspaces: () => [...workspaces, ...Object.values(readWorkspaces).flat()],
    listProjectId: shellView?.scope.kind === 'project' ? shellView.scope.id : null,
    profiles,
    profileName,
    startAndShow,
    showStartFailure,
    showHarness: showHarnessOf,
    announce: setAnnouncement,
  });

  const taskPanelProps = {
    reveal: taskReveal,
    onRevealed: () => setTaskReveal(null),
    context: sehContext,
    isStarting: taskRunner.isStarting,
    isPlanning: taskRunner.isPlanning,
    onPlan: (snapshot: Extract<SehSnapshotDto, { state: 'ok' }>, run: ItemRun) => void taskRunner.runItem(snapshot, run),
    onRun: (snapshot: Extract<SehSnapshotDto, { state: 'ok' }>, run: TaskRun) => {
      const { seh } = snapshot;
      const of = seh === undefined || seh.project === null ? undefined : { dir: seh.dir, projectDir: seh.projectDir, project: seh.project };
      void taskRunner.runTask(snapshot.root, snapshot.prefix, run, snapshot.plain === undefined ? undefined : snapshot, of);
    },
    onOpenSession: (target: SehTaskSessionDto) => void openTaskSession(target),
  };

  // The no-workspaces card's view (129): the project menu opens here, not in details, archived projects or other panes.
  const emptyCardShown =
    selectedProject !== null && projects.length > 0 && workspacesFor === selectedProject.id && workspaces.length === 0 && !fullPaneShown && detailsProject === null && openSession === null && !archivedOpen;

  // The shown project's menu items and label, shared by the canvas and the no-workspaces card (129).
  const shownProjectMenu =
    selectedProject === null
      ? null
      : {
          label: `Actions for ${selectedProject.name}`,
          items: projectMenuItems((action) => onProjectMenu(selectedProject, action), !shellOk({ kind: 'project', id: selectedProject.id }), platform),
        };
  // The card menu closes when the card goes away, so it cannot reopen at a stale point (129).
  useEffect(() => {
    if (!emptyCardShown && emptyCardMenu.isOpen) emptyCardMenu.close(false);
  }, [emptyCardShown, emptyCardMenu]);

  function onProjectMenu(project: ProjectDto, action: ProjectAction) {
    if (action === 'newWorkspace') setDialog({ kind: 'newWorkspace', project });
    else if (action === 'edit') setDialog({ kind: 'editProject', project });
    else if (action === 'details') openDetails(project.id);
    else if (action === 'shell' || action === 'files' || action === 'artifacts') {
      // A pane opened from this menu takes focus, and hiding it gives focus back to the canvas or the card (129).
      const kind = action === 'shell' ? 'shell' : action;
      // openShell opens nothing for a project without a directory (except artifacts); then no pane to return focus from.
      if (kind !== 'artifacts' && !shellOk({ kind: 'project', id: project.id })) return;
      openShell({ kind: 'project', id: project.id }, project.name, kind);
      menuPaneRef.current = true;
      // Non-session scope: openShell only focuses the pane for tasks; the pane's content loads later, so wait for it.
      focusMenuPane(kind);
    }
    else if (action === 'archive') void openArchiveProject(project);
    else setDialog({ kind: 'deleteProject', project });
  }

  // Archive project (019): the running sessions come from the project's workspaces, loaded here, so the list is complete
  // even when the project is not expanded in the tree. Nothing opens when they cannot be read.
  async function openArchiveProject(project: ProjectDto) {
    let runningNames: string[];
    try {
      const projectWorkspaces = await window.seh.projects.listWorkspaces(project.id);
      const lists = await Promise.all(projectWorkspaces.map((w) => window.seh.sessions.list(w.id)));
      runningNames = lists.flat().filter((s) => s.status === 'running').map((s) => s.name);
    } catch (err) {
      toasts.show({ text: `Could not read the sessions of "${project.name}". ${reasonOf(err)}`, retry: null });
      return;
    }
    setDialog({ kind: 'archiveProject', project, runningNames });
  }

  function onWorkspaceMenu(project: ProjectDto, ws: WorkspaceDto, action: WorkspaceAction, origin: 'tree' | 'frame') {
    // The dialogs work on the shown project: a workspace of another one is shown first.
    if (ws.projectId !== workspacesFor) {
      selectWorkspace(ws);
      setPendingMenu({ project, workspace: ws, action });
      return;
    }
    if (action === 'shell' || action === 'files' || action === 'artifacts') {
      openShell({ kind: 'workspace', id: ws.id }, ws.name, action);
      return;
    }
    if (action === 'newSession') setSessionDialog({ kind: 'new', workspace: ws });
    else if (action === 'edit') setDialog({ kind: 'editWorkspace', project, workspace: ws });
    else if (action === 'position') setDialog({ kind: 'position', workspace: ws });
    else openDeleteWorkspace(ws, origin);
  }

  // The tree menu choice that waits for its project to be read.
  useEffect(() => {
    if (pendingMenu === null) return;
    const { project, workspace, action } = pendingMenu;
    if (selectedProject?.id !== workspace.projectId || sessionsLoad === 'error') setPendingMenu(null);
    else if (workspacesFor === workspace.projectId && sessionsLoad === 'ready') {
      setPendingMenu(null);
      onWorkspaceMenu(project, workspace, action, 'tree');
    }
  }, [pendingMenu, selectedProject, workspacesFor, sessionsLoad]);

  // What the tree knows of the projects that are not on the canvas: kept from the last time each was shown, and read
  // for every other open node.
  useEffect(() => {
    if (workspacesFor !== null) setReadWorkspaces((prev) => ({ ...prev, [workspacesFor]: workspaces }));
  }, [workspaces, workspacesFor]);
  useEffect(() => {
    setKnownSessions((prev) => ({ ...prev, ...sessionsByWorkspace }));
  }, [sessionsByWorkspace]);
  const otherOpen = expanded.filter((id) => id !== selectedProject?.id && projects.some((p) => p.id === id)).join(' ');
  useEffect(() => {
    if (loadState !== 'ready' || otherOpen === '') return;
    let cancelled = false;
    for (const id of otherOpen.split(' ')) {
      const setError = (reason: string | null) =>
        setTreeErrors((prev) => {
          const { [id]: _old, ...rest } = prev;
          return reason === null ? rest : { ...rest, [id]: reason };
        });
      setError(null);
      void (async () => {
        try {
          const list = await window.seh.projects.listWorkspaces(id);
          const lists: Record<string, SessionDto[]> = {};
          for (const ws of list) lists[ws.id] = await window.seh.sessions.list(ws.id);
          if (cancelled) return;
          setReadWorkspaces((prev) => ({ ...prev, [id]: list }));
          setKnownSessions((prev) => ({ ...prev, ...lists }));
        } catch (err) {
          if (!cancelled) setError(reasonOf(err));
        }
      })();
    }
    return () => {
      cancelled = true;
    };
  }, [loadState, otherOpen, sessionsReload]);
  // Frame growth (004): when the tiles no longer fit the stored layout, the main process grows the frames, pushes the
  // ones below down and stores that; the list is read again.
  const layoutDrift =
    sessionsLoad === 'ready'
      ? fitLayout(workspaces, (id) => sessionsByWorkspace[id]?.length ?? 0, new Set(collapsedIds))
          .filter((f, i) => f.y !== workspaces[i].y || f.height !== workspaces[i].height)
          .map((f) => `${f.id}:${f.y}:${f.height}`)
          .join(' ')
      : '';
  useEffect(() => {
    if (layoutDrift === '' || workspacesFor === null) return;
    let cancelled = false;
    window.seh.projects.listWorkspaces(workspacesFor).then(
      (list) => {
        if (!cancelled) setWorkspaces(list);
      },
      (err: unknown) => {
        if (!cancelled) toasts.show({ text: `${STRINGS.layoutNotSaved} ${reasonOf(err)}`, retry: () => setWorkspacesReload((n) => n + 1) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [layoutDrift, workspacesFor]);
  // As the sidebar lists them.
  const listedIn = (projectId: string): WorkspaceDto[] | undefined => {
    const list = treeWorkspaces(projectId, workspacesFor, workspaces, readWorkspaces);
    return list && orderedWorkspaces(projectId, list);
  };

  // The sessions of a workspace as its tree rows list them (035): the canvas list for the shown project, else the list
  // read for the open project. Undefined until read.
  const sessionsOf = (workspaceId: string): SessionDto[] | undefined => {
    const list = sessionsByWorkspace[workspaceId] ?? knownSessions[workspaceId];
    return list && sessionsNewestFirst(list);
  };

  // Tree: Up/Down move across visible nodes (projects, workspaces, and the session rows of expanded workspaces); Tab visits each row.
  // Up/Down move; Right/Left expand and collapse; Left on a session moves to its workspace; Enter opens a session.
  const visibleNodes = useMemo(() => {
    const out: Array<{ key: string; kind: 'project' | 'workspace' | 'session'; id: string; projectId: string; workspaceId?: string }> = [];
    for (const p of orderedProjects) {
      out.push({ key: `p:${p.id}`, kind: 'project', id: p.id, projectId: p.id });
      if (expanded.includes(p.id)) {
        for (const w of listedIn(p.id) ?? []) {
          out.push({ key: `w:${w.id}`, kind: 'workspace', id: w.id, projectId: p.id });
          if (expandedWorkspaces.includes(w.id)) {
            for (const s of sessionsOf(w.id) ?? []) {
              out.push({ key: `s:${s.id}`, kind: 'session', id: s.id, projectId: p.id, workspaceId: w.id });
            }
          }
        }
      }
    }
    return out;
    // sessionsOf reads the two session maps below; they are the inputs.
  }, [orderedProjects, sidebar.order, expanded, workspaces, workspacesFor, readWorkspaces, expandedWorkspaces, sessionsByWorkspace, knownSessions]);


  // The focused row was archived or deleted (035 UX): focus goes to the next visible row, else to its workspace. Only when
  // focus was lost (on body), so that a focus elsewhere (a dialog, the canvas) is not taken.
  const lostFocus = useRef<{ index: number; workspaceKey: string | null } | null>(null);
  useEffect(() => {
    // A pending canvas focus request (palette, tree workspace, new frame) owns focus: do not move it to the tree.
    if (focusRequest !== null) {
      lostFocus.current = null;
      return;
    }
    const index = visibleNodes.findIndex((n) => n.key === treeFocus);
    if (index >= 0) {
      const node = visibleNodes[index];
      lostFocus.current = { index, workspaceKey: node.kind === 'session' && node.workspaceId ? `w:${node.workspaceId}` : node.key };
      return;
    }
    const lost = lostFocus.current;
    lostFocus.current = null;
    if (lost === null || treeFocus === null) return;
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    const next =
      lost.index < visibleNodes.length
        ? visibleNodes[lost.index]
        : (visibleNodes.find((n) => n.key === lost.workspaceKey) ?? visibleNodes[visibleNodes.length - 1]);
    if (next === undefined) return;
    setTreeFocus(next.key);
    document.getElementById(`tree-${next.key}`)?.focus();
  }, [visibleNodes, treeFocus, focusRequest]);

  // Moves in the sidebar (131). `projectId` null: a project among the projects, else a workspace of that project.
  const treeRef = useRef<HTMLUListElement>(null);
  const [moveSaid, setMoveSaid] = useState('');
  // The focused element of the tree while a new order moves the rows: a moved element can drop its focus.
  const heldFocus = useRef<HTMLElement | null>(null);
  function holdFocus(): void {
    const active = document.activeElement as HTMLElement | null;
    heldFocus.current = active !== null && treeRef.current?.contains(active) ? active : null;
  }
  useLayoutEffect(() => {
    const held = heldFocus.current;
    heldFocus.current = null;
    if (held?.isConnected && (document.activeElement === null || document.activeElement === document.body)) held.focus();
  }, [sidebar.order]);

  function shownIds(projectId: string | null): string[] {
    return (projectId === null ? orderedProjects : (listedIn(projectId) ?? [])).map((item) => item.id);
  }

  // False: the gap is the item's own place, so nothing changed.
  function moveInSidebar(projectId: string | null, id: string, gap: number): boolean {
    const shown = shownIds(projectId);
    const stored = projectId === null ? sidebar.order.projects : (sidebar.order.workspaces[projectId] ?? []);
    const next = movedSidebarIds(stored, shown, id, gap);
    if (next === null) return false;
    holdFocus();
    sidebar
      .save((order) => (projectId === null ? { ...order, projects: next } : { ...order, workspaces: { ...order.workspaces, [projectId]: next } }), holdFocus)
      .catch((err: unknown) => toasts.show({ text: STRINGS.sidebarOrder.saveFailed(reasonOf(err)), retry: null }));
    return true;
  }

  function sidebarMove(projectId: string | null, id: string, name: string): SidebarMove {
    const shown = shownIds(projectId);
    const index = shown.indexOf(id);
    return {
      index,
      count: shown.length,
      to(gap) {
        if (!moveInSidebar(projectId, id, gap)) return;
        const key = `${projectId === null ? 'p' : 'w'}:${id}`;
        // Cleared first: the same words twice are announced twice.
        setMoveSaid('');
        // A frame later, as in any browser window: the menu is gone and the rows have their new places.
        requestAnimationFrame(() => {
          setMoveSaid(STRINGS.sidebarOrder.moved(name, (gap > index ? gap - 1 : gap) + 1, shown.length));
          const moved = document.getElementById(`tree-${key}`);
          moved?.scrollIntoView?.({ block: 'nearest' });
          if (document.activeElement === null || document.activeElement === document.body) moved?.focus();
        });
      },
    };
  }

  const treeAreaRef = useRef<HTMLDivElement>(null);
  const treeReorder = useTreeReorder(treeAreaRef, (key, gap) => {
    const id = key.slice(2);
    if (key.startsWith('p:')) moveInSidebar(null, id, gap);
    else {
      const owner = orderedProjects.find((p) => (listedIn(p.id) ?? []).some((w) => w.id === id));
      if (owner) moveInSidebar(owner.id, id, gap);
    }
  });
  const dragClass = (key: string): string | undefined => (treeReorder.drag?.key === key ? 'tree-block--dragged' : undefined);

  function focusTreeNode(key: string) {
    setTreeFocus(key);
    document.getElementById(`tree-${key}`)?.focus();
  }

  function onTreeKey(e: React.KeyboardEvent<HTMLUListElement>) {
    const index = visibleNodes.findIndex((n) => n.key === treeFocus);
    const node = visibleNodes[index];
    if (!node) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = visibleNodes[Math.min(visibleNodes.length - 1, Math.max(0, index + (e.key === 'ArrowDown' ? 1 : -1)))];
      focusTreeNode(next.key);
    } else if (e.key === 'ArrowRight' && node.kind === 'project') {
      e.preventDefault();
      if (!expanded.includes(node.id)) toggleExpanded(node.id);
    } else if (e.key === 'ArrowRight' && node.kind === 'workspace') {
      e.preventDefault();
      if (!expandedWorkspaces.includes(node.id) && (sessionsOf(node.id)?.length ?? 0) > 0) {
        setExpandedWorkspaces((list) => workspaceToggled(list, node.id));
      }
    } else if (e.key === 'ArrowLeft' && node.kind === 'project') {
      e.preventDefault();
      if (expanded.includes(node.id)) toggleExpanded(node.id);
    } else if (e.key === 'ArrowLeft' && node.kind === 'workspace') {
      e.preventDefault();
      if (expandedWorkspaces.includes(node.id)) setExpandedWorkspaces((list) => workspaceToggled(list, node.id));
    } else if (e.key === 'ArrowLeft' && node.kind === 'session' && node.workspaceId) {
      // The workspace collapses only on the next Left: this one moves focus to it.
      e.preventDefault();
      focusTreeNode(`w:${node.workspaceId}`);
    } else if (e.key === 'Enter' && (e.target as Element).getAttribute('role') === 'treeitem') {
      // Only a row: Enter on another button in the tree ("...", Retry) stays that button's.
      e.preventDefault();
      if (node.kind === 'project') showProject(node.id, false);
      // A session row opens from its own press handler (TreeSessionRow), so Enter is not handled twice here.
      else if (node.kind === 'workspace') {
        const ws = listedIn(node.projectId)?.find((w) => w.id === node.id);
        if (ws) showWorkspace(ws);
      }
    }
  }

  function onResizeTree(e: React.PointerEvent<HTMLDivElement>) {
    // Without this the drag also selects the text it passes over.
    e.preventDefault();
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

  const settingsLink = (
    <a className="tree-settings" href="#settings" title={withChord('Settings', primaryChord('settings', platform))}>
      <Icon name="gear" />
      <span>Settings</span>
    </a>
  );
  // Archived projects (019): the entry opens the archive page; the count shows when there are archived projects.
  const archivedLink = (
    <Button
      type="button"
      className="tree-settings"
      onPress={openArchived}
      aria-label={archivedCount > 0 ? `Archived projects, ${archivedCount}` : 'Archived projects'}
    >
      <Icon name="archive" />
      <span>Archived projects</span>
      {archivedCount > 0 ? (
        <span className="chip tree-badge" aria-hidden="true">
          {archivedCount}
        </span>
      ) : null}
    </Button>
  );

  if (loadState === 'loading') {
    return (
      <div className="projects-layout" style={{ gridTemplateColumns: `${treeWidth}px 6px 1fr` }} aria-busy="true">
        <aside className="tree-pane" aria-label="Loading projects">
          <div className="tree-scroll">
            <div className="skeleton-row" />
            <div className="skeleton-row" />
          </div>
          {settingsLink}
        </aside>
        <div className="pane-splitter" />
        <section className="viewport-pane" aria-busy="true">
          <div className="skeleton-frame" />
        </section>
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div className="projects-layout" style={{ gridTemplateColumns: `${treeWidth}px 6px 1fr` }}>
        <aside className="tree-pane" aria-label="Projects">
          <div className="tree-scroll" />
          {settingsLink}
        </aside>
        <div className="pane-splitter" />
        <section className="viewport-pane viewport-pane--message">
          <LoadError text={STRINGS.loadError} reason={loadError} onRetry={() => void load()} />
        </section>
      </div>
    );
  }

  const noProjects = projects.length === 0;

  return (
    <div className="projects-layout" style={{ gridTemplateColumns: `${treeWidth}px 6px 1fr` }}>
      {/* 024 (Settings-style archive): while the archive page is open, the sidebar only holds Back to projects. */}
      {archivedOpen ? (
        <aside className="tree-pane archive-sidebar" aria-label="Archived projects navigation">
          <Button type="button" className="settings-link" onPress={closeArchived}>
            <Icon name="back" />
            <span>Back to projects</span>
          </Button>
        </aside>
      ) : (
      <aside className="tree-pane" aria-label="Projects">
        <div className="tree-header">
          <h2>Projects</h2>
          <div className="tree-header__actions">
            <SidebarSearchButton
              chord={primaryChord('palette', platform)}
              onOpen={() => {
                dismissHint();
                setShortcutsOpen(false);
                openPalette();
              }}
            />
            <Button type="button" className="icon-button compact" aria-label={STRINGS.newProject} title={STRINGS.newProject} onPress={() => setDialog({ kind: 'newProject' })}>
              <Icon name="plus" />
            </Button>
          </div>
        </div>
        <NeedsInputButton
          chord={primaryChord('nextNeedsInput', platform)}
          projects={orderedProjects}
          summary={summary}
          source={needsInputSource}
          onOpen={(entry) => void showRequested({ kind: 'session', sessionId: entry.sessionId, workspaceId: entry.workspaceId, projectId: entry.projectId })}
          onError={(text) => toasts.show({ text, retry: null })}
        />
        <div className="tree-scroll" ref={treeAreaRef} {...treeReorder.areaProps}>
          {noProjects ? null : (
            <ul role="tree" aria-label="Projects" ref={treeRef} onKeyDown={onTreeKey}>
              {orderedProjects.map((project) => {
                const isOpen = expanded.includes(project.id);
                const readError = treeError(project.id, selectedProject?.id ?? null, workspacesError, treeErrors);
                const isSelected = selection?.kind === 'project' && selection.id === project.id;
                const key = `p:${project.id}`;
                const visit = isOpen ? undefined : visits.marks.projects.get(project.id);
                return (
                  <li key={project.id} role="none" data-block={key} className={dragClass(key)}>
                    <TreeRow
                      nodeKey={key}
                      name={project.name}
                      title={project.directory ?? project.name}
                      selected={isSelected}
                      expanded={isOpen}
                      level={1}
                      visit={visit}
                      describedBy={treeStatusDescId('project', project.id)}
                      count={liveSummary(summary?.projects[project.id]).total}
                      countText={liveSummary(summary?.projects[project.id]).text}
                      menuItems={projectMenuItems((action) => onProjectMenu(project, action), !shellOk({ kind: 'project', id: project.id }), platform, sidebarMove(null, project.id, project.name))}
                      onFocus={() => setTreeFocus(key)}
                      onActivate={() => treeReorder.isClick() && showProject(project.id, true)}
                    >
                      {project.directoryMissing ? <DirectoryWarning /> : null}
                      <TreeSlots
                        node={`Project ${project.name}`}
                        agg={summary?.projects[project.id]}
                        loading={summary === null}
                        statusDescId={treeStatusDescId('project', project.id)}
                        cost={valueFor(costs, 'projects', project.id)}
                        costError={costError}
                        visit={visit}
                      />
                    </TreeRow>
                    {isOpen ? (
                      <ul role="group">
                        {readError !== null ? (
                          <li role="none">
                            <LoadError
                              text={STRINGS.workspacesError}
                              reason={readError}
                              onRetry={() => (selectedProject?.id === project.id ? setWorkspacesReload : setSessionsReload)((n) => n + 1)}
                            />
                          </li>
                        ) : listedIn(project.id) === undefined ? (
                          <li role="none">
                            <SkeletonRows count={1} label={`Workspaces of ${project.name}`} status={STRINGS.loadingWorkspaces} />
                          </li>
                        ) : null}
                        {(listedIn(project.id) ?? []).map((ws) => {
                          const wkey = `w:${ws.id}`;
                          const wSelected = selection?.kind === 'workspace' && selection.id === ws.id;
                          const wVisit = expandedWorkspaces.includes(ws.id) ? undefined : visits.marks.workspaces.get(ws.id);
                          return (
                            <li key={ws.id} role="none" data-block={wkey} className={dragClass(wkey)}>
                              <TreeRow
                                nodeKey={wkey}
                                name={ws.name}
                                title={ws.directory ?? `${ws.name} (${profileName(ws.harnessProfileId)})`}
                                selected={wSelected}
                                level={2}
                                visit={wVisit}
                                chevron={{
                                  expanded: expandedWorkspaces.includes(ws.id),
                                  disabled: (sessionsOf(ws.id)?.length ?? 0) === 0,
                                  label: expandedWorkspaces.includes(ws.id) ? STRINGS.sessionRows.collapse(ws.name) : STRINGS.sessionRows.expand(ws.name),
                                  onToggle: () => setExpandedWorkspaces((list) => workspaceToggled(list, ws.id)),
                                }}
                                describedBy={treeStatusDescId('workspace', ws.id)}
                                count={liveSummary(summary?.workspaces[ws.id]).total}
                                countText={liveSummary(summary?.workspaces[ws.id]).text}
                                menuItems={workspaceMenuItems((action) => onWorkspaceMenu(project, ws, action, 'tree'), !shellOk({ kind: 'workspace', id: ws.id }), platform, sidebarMove(project.id, ws.id, ws.name))}
                                onFocus={() => setTreeFocus(wkey)}
                                onActivate={() => treeReorder.isClick() && showWorkspace(ws)}
                              >
                                {ws.directoryMissing ? <DirectoryWarning /> : null}
                                <TreeSlots
                                  node={`Workspace ${ws.name}`}
                                  agg={summary?.workspaces[ws.id]}
                                  loading={summary === null}
                                  statusDescId={treeStatusDescId('workspace', ws.id)}
                                  cost={valueFor(costs, 'workspaces', ws.id)}
                                  costError={costError}
                                  visit={wVisit}
                                />
                              </TreeRow>
                              {expandedWorkspaces.includes(ws.id) ? (
                                <ul role="group">
                                  {(sessionsOf(ws.id) ?? []).map((s) => {
                                    const skey = `s:${s.id}`;
                                    return (
                                      <li key={s.id} role="none">
                                        <TreeSessionRow
                                          sessionId={s.id}
                                          name={s.name}
                                          view={sessionStatusView(s, liveStatus[s.id])}
                                          unread={summary?.unread.includes(s.id) ?? false}
                                          visit={visits.marks.sessions.get(s.id)}
                                          selected={openId === s.id}
                                          describedBy={`tree-session-desc-${s.id}`}
                                          menuItems={rowMenuItems(
                                            s,
                                            onSidebarAction,
                                            { search: primaryChord('search', platform) },
                                            !shellOk({ kind: 'session', id: s.id }),
                                          )}
                                          onFocus={() => setTreeFocus(skey)}
                                          onActivate={() => void showRequested({ kind: 'session', sessionId: s.id, workspaceId: ws.id, projectId: project.id })}
                                        />
                                      </li>
                                    );
                                  })}
                                </ul>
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
        </div>
        <div className="visually-hidden" role="status" aria-live="polite">
          {moveSaid}
        </div>
        {treeReorder.drag?.line ? (
          <div className={treeReorder.drag.key.startsWith('w:') ? 'tree-drop tree-drop--workspace' : 'tree-drop'} aria-hidden="true" style={treeReorder.drag.line} />
        ) : null}
        {archivedLink}
        {settingsLink}
      </aside>
      )}
      <div className="pane-splitter" role="separator" aria-orientation="vertical" aria-label="Resize tree" tabIndex={-1} onPointerDown={onResizeTree} />
      <section
        className="viewport-pane"
        aria-label="Viewport"
        onContextMenu={(e) => {
          // The card view has no canvas: the whole pane around the card is the target area, the banner is not (129).
          if (!emptyCardShown) return;
          const t = e.target as HTMLElement;
          if (!e.currentTarget.contains(t) || t.closest('.viewport-banner')) return;
          e.preventDefault();
          emptyCardMenu.openAtPoint(e.clientX, e.clientY, emptyCardRef.current?.querySelector('button') ?? null);
        }}
      >
        {noProjects || !selectedProject ? (
          <div className="empty-state centred-card">
            <p>{STRINGS.noProjects}</p>
            <Button type="button" className="primary" onPress={() => setDialog({ kind: 'newProject' })}>
              {STRINGS.newProject}
            </Button>
          </div>
        ) : workspacesFor !== selectedProject.id ? (
          detailsProject || openSession ? null : (
            <PendingWorkspaces error={workspacesError} onRetry={() => setWorkspacesReload((n) => n + 1)} />
          )
        ) : workspaces.length === 0 && !fullPaneShown ? (
          <div
            className="empty-state centred-card"
            ref={emptyCardRef}
            onKeyDown={(e) => {
              const b = (e.target as HTMLElement).closest('button');
              if (!isMenuKey(e) || !b) return;
              e.preventDefault();
              emptyCardMenu.openAtElement(b);
            }}
          >
            <p>{STRINGS.noWorkspaces}</p>
            <Button type="button" className="primary" onPress={() => setDialog({ kind: 'newWorkspace', project: selectedProject })}>
              {STRINGS.newWorkspace}
            </Button>
          </div>
        ) : null}
        {emptyCardShown && shownProjectMenu ? <Menu menu={emptyCardMenu} label={shownProjectMenu.label} items={shownProjectMenu.items} /> : null}
        <div className="canvas-host" ref={hostRef}>
          {archivedOpen ? (
            <ArchivedProjectsView
              refreshKey={archiveVersion}
              onRestored={onProjectRestored}
              onToast={(text, options) => toasts.show({ text, retry: null }, options)}
            />
          ) : null}
          {detailsProject && !archivedOpen ? (
            <ProjectDetailsView
              key={detailsProject.id}
              project={detailsProject}
              initialSessionId={detailsSessionId}
              openTab={detailsOpenTab}
              onOpenTabApplied={clearDetailsOpenTab}
              onBack={closeDetails}
              onAction={(action) => onProjectMenu(detailsProject, action)}
              onWorkspaceRestored={(restored) => onWorkspaceRestored(detailsProject.id, restored)}
              onToast={(text, options) => toasts.show({ text, retry: null }, options)}
            />
          ) : null}
          {searchTarget !== null && searchTarget.id !== openSession?.id && searchNow !== null ? (
            <HistorySearchPanel
              key={searchTarget.id}
              sessionId={searchTarget.id}
              onClose={() => setSearchTarget(null)}
              // A jump shows the line in the session: the session opens here, on the user's own choice.
              onJumped={() => {
                if (openSession?.id !== searchNow?.id) openedTile.current = null;
                setOpenSession(searchNow);
                setSearchTarget(null);
              }}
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
                <Button
                  ref={backButton}
                  type="button"
                  className="ghost compact"
                  onPress={() => closeOpenView()}
                  aria-label="Back to canvas"
                  aria-keyshortcuts="Control+W Meta+W"
                  title={withChord('Back to canvas', primaryChord('backToCanvas', platform))}
                >
                  <Icon name="back" />
                  <span>Canvas</span>
                </Button>
                <span className="open-view__name">{openNow.name}</span>
                <span className="open-view__harness">{profileName(openNow.harnessProfileId)}</span>
                <SessionStatusBadge view={sessionStatusView(openNow, liveStatus[openNow.id])} />
                <span className="open-view__spacer" />
                <CostValue className="open-view__cost" agg={valueFor(costs, 'sessions', openNow.id)} error={costError} descId={costDescId('open-view', openNow.id)} />
                {(() => {
                  // Open shell / Hide shell (029 D3, D5): pressed while this session's shell is shown.
                  const shellScope: ShellScopeDto = { kind: 'session', id: openNow.id };
                  const pressed = sessionLayoutNow?.shellShown === true;
                  const enabled = shellOk(shellScope);
                  const label = shellButtonLabel(pressed);
                  return (
                    <Button
                      type="button"
                      className="icon-button compact open-view__shell"
                      aria-label={label}
                      aria-pressed={pressed}
                      aria-disabled={!enabled}
                      title={enabled ? shellButtonTooltip(pressed, platform) : STRINGS.shell.noDirectory}
                      onPress={() => {
                        if (pressed) hideShell();
                        else if (enabled) openShell(shellScope, openNow.name);
                      }}
                    >
                      <Icon name="terminal" />
                    </Button>
                  );
                })()}
                <Button
                  type="button"
                  className="icon-button compact open-view__menu"
                  aria-label="Session actions"
                  title="Session actions"
                  aria-haspopup="menu"
                  aria-expanded={openMenu.isOpen}
                  onPress={(e) => openMenu.toggleFrom((e.target as HTMLElement))}
                >
                  <Icon name="more" />
                </Button>
                <Menu
                  menu={openMenu}
                  label="Session actions"
                  items={sessionMenuItems(
                    openViewActionsFor(openNow.status, openNow.orchestration?.pendingEvents ?? 0, openNow.resumable === true, openNow.restartable === true),
                    (action) => onTileAction(openNow, action),
                    { search: primaryChord('search', platform), delete: primaryChord('archiveSession', platform) },
                    !shellOk({ kind: 'session', id: openNow.id }),
                  )}
                />
              </div>
              {endedBannerText(openNow) !== null ? (
                <p role="status" className="open-view__banner">
                  {endedBannerText(openNow)}
                  {openNow.status === 'killed' && openNow.resumable === true ? (
                    <>
                      {' '}
                      <Button
                        ref={resumeButton}
                        type="button"
                        className="primary"
                        aria-busy={resumeBusy}
                        isDisabled={resumeBusy}
                        onPress={() => resume.start(openNow.id)}
                      >
                        Resume
                      </Button>
                    </>
                  ) : null}
                </p>
              ) : null}
              {resumeFailure !== null ? (
                <Banner tone="error" role="alert">
                  {openNow.status === 'killed'
                    ? STRINGS.restart.resumeKilledFailed(resumeFailure.reason.replace(/\.+$/, ''))
                    : `Could not resume this session: ${resumeFailure.reason}. Opening the session again tries again.`}
                </Banner>
              ) : null}
              {restartFailure !== undefined && openNow.status !== 'running' ? (
                <Banner tone="error" role="alert">
                  {STRINGS.restart.startFailed(restartFailure)}
                </Banner>
              ) : null}
              {(() => {
                // Replace: one view at a time, the other kept mounted (its process and scrollback stay). Split: side by side.
                const shown = sessionLayoutNow?.shellShown === true;
                const mode = sessionLayoutNow ? displayedMode(sessionLayoutNow, bodyPx) : 'replace';
                const split = shown && mode === 'split';
                const widthPct = sessionLayoutNow ? (dragPct ?? displayedWidthPct(sessionLayoutNow, bodyPx)) : 50;
                const sessionHidden = shown && mode === 'replace';
                return (
                  <div
                    ref={setBodyRef}
                    className={['open-view__body', split ? 'open-view__body--split' : null].filter(Boolean).join(' ')}
                    // The focus region indicator (079): only in Split with the pane shown; purely visual (CSS).
                    data-focus-region={split ? focusRegion : undefined}
                  >
                    <div
                      className={['open-view__session', sessionHidden ? 'is-hidden' : null, !sessionHidden && harnessDropActive ? 'is-drop-target' : null].filter(Boolean).join(' ')}
                      onDragOver={sessionHidden ? undefined : harnessDragOver}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHarnessDropActive(false);
                      }}
                      onDrop={sessionHidden ? undefined : harnessDrop}
                    >
                      {openNow.status === 'lost' ? (
                        <LostView
                          session={openNow}
                          lastScreen={thumbnails[openSession.id] ?? null}
                          onOpenDetails={() => openDetails(selectedProject?.id ?? openNow.workspaceId, openNow.id)}
                          resuming={resumeBusy}
                        />
                      ) : (
                        <TerminalView
                          ref={terminalRef}
                          key={terminalKey}
                          hideExit={restarting?.id === openSession.id}
                          onUserInput={visits.recordOpen}
                          keepFocus={keepFocusId === openSession.id || userMovedId === openSession.id}
                          onAttached={() => {
                            setKeepFocusId(null);
                            setCreatedId(null);
                            setUserMovedId(null);
                          }}
                          sessionId={openSession.id}
                          name={openSession.name}
                          screenReaderMode={screenReaderMode}
                          readOnly={openNow.status !== 'running'}
                          pastesFiles
                          onBack={() => closeOpenView()}
                          onFocusBar={() => backButton.current?.focus()}
                          onSearch={openHistory}
                          starting={openNow.status === 'running' && (liveStatus[openNow.id] === undefined || liveStatus[openNow.id] === 'starting')}
                          harnessName={profileName(openNow.harnessProfileId)}
                        />
                      )}
                    </div>
                    {shown ? (
                      <>
                        {split ? (
                          <DragSplitter
                            className="open-view__splitter"
                            role="separator"
                            aria-orientation="vertical"
                            aria-label={STRINGS.shell.resize}
                            aria-valuemin={Math.round(widthBounds(bodyPx)?.min ?? 25)}
                            aria-valuemax={Math.round(widthBounds(bodyPx)?.max ?? 75)}
                            aria-valuenow={Math.round(widthPct)}
                            tabIndex={0}
                            onPointerDown={onSplitterPointerDown}
                            onDragMove={onSplitterDragMove}
                            onPointerUp={onSplitterPointerUp}
                            onPointerCancel={onSplitterPointerCancel}
                            onLostPointerCapture={onSplitterPointerCancel}
                            onKeyDown={onSplitterKey}
                          />
                        ) : null}
                        <SidePane
                          kind={shownKind(sessionLayoutNow?.kind ?? 'shell', sehHere)}
                          kinds={withTasks(SESSION_PANE_KINDS, sehHere, sessionLayoutNow?.kind)}
                          onKindChange={switchPaneKind}
                          onKindPress={(kind) => {
                            if (kind === 'changes') focusPaneContent(kind);
                          }}
                          name={openNow.name}
                          hideLabel={paneHideLabel(shownKind(sessionLayoutNow?.kind ?? 'shell', sehHere))}
                          split={{ isSplit: sessionLayoutNow !== null && displayedMode(sessionLayoutNow, bodyPx) === 'split', onToggle: toggleSplitLayout }}
                          className={split ? 'side-pane--split' : 'side-pane--full'}
                          style={split ? { flexBasis: `${widthPct}%` } : undefined}
                          onHide={hideSessionShell}
                        >
                          {sessionLayoutNow?.kind === 'tasks' && sehHere !== false ? (
                            <TasksPanel
                              key={`tasks:${openNow.id}`}
                              scope={{ kind: 'session', id: openNow.id }}
                              name={openNow.name}
                              mode="session"
                              tasks={sehTasks}
                              {...taskPanelProps}
                              ended={openNow.status !== 'running'}
                              onInsert={insertIntoHarness}
                              onInsertReference={insertReference}
                              notes={reviewNotes}
                              inputStatus={liveStatus[openNow.id]}
                              onInsertText={pasteTextIntoHarness}
                              onJumpElsewhere={(ref) => (isArtifactRef(ref) ? openArtifactNote(ref) : void revealInFiles(ref.absolutePath, ref))}
                            />
                          ) : sessionLayoutNow?.kind === 'worktrees' ? (
                            <WorktreesPanel
                              scope={projectScope({ kind: 'session', id: openNow.id }, sehPick)}
                              seh={sehPick}
                              onChoose={(entry) => {
                                const path = worktreeChoice(entry);
                                setViewWorktree(openNow.id, path);
                                setShellWorktree({ kind: 'session', id: openNow.id }, path, path === null ? null : sehProject);
                                openShell({ kind: 'session', id: openNow.id }, openNow.name);
                              }}
                              onOpenView={(kind, entry) => {
                                setViewWorktree(openNow.id, worktreeChoice(entry));
                                requestViewSelectFocus(openNow.id);
                                switchPaneKind(kind);
                              }}
                              onOpenInTerminal={(directory) => void openTerminalAt({ kind: 'session', id: openNow.id }, openNow.name, directory)}
                            />
                          ) : sessionLayoutNow?.kind === 'artifacts' ? (
                            <ArtifactsPanel
                              key={`artifacts:${openNow.id}`}
                              scope={{ kind: 'session', id: openNow.id }}
                              mode="session"
                              notes={reviewNotes.sessionWide}
                              inputStatus={liveStatus[openNow.id]}
                              onInsertText={pasteTextIntoHarness}
                              jumpRequest={artifactJump !== null && artifactJump.sessionId === openNow.id ? artifactJump : null}
                              onJumpRequestHandled={() => setArtifactJump(null)}
                              onJumpElsewhere={(ref) => void revealInFiles(ref.absolutePath, ref)}
                            />
                          ) : sessionLayoutNow?.kind === 'changes' ? (
                            <SessionChangesPane
                              key={viewScopeKey(projectScope({ kind: 'session', id: openNow.id }, sehPick), viewWorktreeOf(openNow.id))}
                              notes={reviewNotes}
                              scope={projectScope({ kind: 'session', id: openNow.id }, sehPick)}
                              seh={sehPick}
                              worktree={viewWorktreeOf(openNow.id)}
                              onWorktreeChange={(path) => setViewWorktree(openNow.id, path)}
                              vanishedNotice={viewVanished[openNow.id] === true}
                              onWorktreeVanished={() => markViewVanished(openNow.id)}
                              name={openNow.name}
                              onReveal={(absolutePath) => void revealInFiles(absolutePath)}
                              inputStatus={liveStatus[openNow.id]}
                              onInsertText={pasteTextIntoHarness}
                              onOpenArtifact={openArtifactNote}
                            />
                          ) : sessionLayoutNow?.kind === 'files' ? (
                            <FilesPanel
                              key={viewScopeKey(filesScopeOf(openNow.id), viewWorktreeOf(openNow.id) ?? filesDirectoryOf(openNow.id))}
                              scope={filesScopeOf(openNow.id)}
                              directory={filesDirectoryOf(openNow.id)}
                              place={filesPlaceOf(openNow.id) ?? undefined}
                              onPlace={(own) => chooseFilesPlace(openNow.id, own)}
                              onRevealSession={async (absolutePath, ref) => {
                                if (!(await revealsInSessionFolder(openNow.id, absolutePath))) return false;
                                await revealInFiles(absolutePath, ref);
                                return true;
                              }}
                              seh={sehPick}
                              worktree={viewWorktreeOf(openNow.id)}
                              onWorktreeChange={(path) => setViewWorktree(openNow.id, path)}
                              vanishedNotice={viewVanished[openNow.id] === true}
                              onWorktreeVanished={() => markViewVanished(openNow.id)}
                              name={openNow.name}
                              mode="session"
                              onInsert={insertIntoHarness}
                              notes={reviewNotes}
                              inputStatus={liveStatus[openNow.id]}
                              onInsertText={pasteTextIntoHarness}
                              onOpenArtifact={openArtifactNote}
                              onOpenInTerminal={(directory) => void openTerminalAt({ kind: 'session', id: openNow.id }, openNow.name, directory)}
                              reveal={revealRequest}
                              onRevealSettled={(token) => setRevealRequest((prev) => (prev?.token === token ? null : prev))}
                            />
                          ) : (
                            <ShellPanel
                              scope={{ kind: 'session', id: openNow.id }}
                              name={openNow.name}
                              screenReaderMode={screenReaderMode}
                              onHide={hideSessionShell}
                              worktree={shellWorktreeOf({ kind: 'session', id: openNow.id })}
                              onWorktreeChange={(path, project) => setShellWorktree({ kind: 'session', id: openNow.id }, path, project)}
                              seh={sehPick}
                              worktreeProject={shellProjects[shellScopeKey({ kind: 'session', id: openNow.id })] ?? null}
                              vanished={shellVanished[shellScopeKey({ kind: 'session', id: openNow.id })] === true}
                              onWorktreeVanished={() => markShellVanished({ kind: 'session', id: openNow.id })}
                              keepFocus={quietShellId === openNow.id}
                              onAttached={() => setQuietShellId(null)}
                            />
                          )}
                        </SidePane>
                      </>
                    ) : null}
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
                );
              })()}
            </div>
          ) : shellView !== null && shellView.scope.kind !== 'session' ? (
            <SidePane
              kind={shownKind(shellView.kind, sehHere)}
              name={shellView.name}
              hideLabel={STRINGS.shell.back}
              className="side-pane--full"
              kinds={withTasks(SCOPE_PANE_KINDS, sehHere, shellView.kind)}
              onHide={hideShell}
              onKindChange={(kind) => {
                setShellView((v) => (v === null || v.kind === kind ? v : { ...v, kind }));
                focusPaneContent(kind);
              }}
            >
              {shellView.kind === 'tasks' && sehHere !== false ? (
                <TasksPanel key={`tasks:${shellView.scope.kind}:${shellView.scope.id}`} scope={shellView.scope} name={shellView.name} mode="scope" tasks={sehTasks} {...taskPanelProps} />
              ) : shellView.kind === 'artifacts' ? (
                <ArtifactsPanel key={`artifacts:${shellView.scope.kind}:${shellView.scope.id}`} scope={{ kind: shellView.scope.kind, id: shellView.scope.id }} mode="scope" />
              ) : shellView.kind === 'files' ? (
                <FilesPanel
                  key={viewScopeKey(filesProjectScope(shellView.scope, null), null)}
                  scope={filesProjectScope(shellView.scope, null)}
                  seh={sehPick}
                  name={shellView.name}
                  mode="scope"
                  onOpenInTerminal={(directory) => void openTerminalAt(shellView.scope, shellView.name, directory)}
                />
              ) : (
                <ShellPanel
                  scope={shellView.scope}
                  name={shellView.name}
                  screenReaderMode={screenReaderMode}
                  onHide={hideShell}
                  worktree={shellWorktreeOf(shellView.scope)}
                  onWorktreeChange={(path) => setShellWorktree(shellView.scope, path)}
                  vanished={shellVanished[shellScopeKey(shellView.scope)] === true}
                  onWorktreeVanished={() => markShellVanished(shellView.scope)}
                />
              )}
            </SidePane>
          ) : selectedProject && workspaces.length > 0 ? (
            <Canvas
              currentWorkspaceId={appContext().currentId}
              sessions={sessionsByWorkspace}
              sessionsLoad={sessionsLoad}
              sessionsError={sessionsError}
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
                if (ws) void quickStart(ws);
              }}
              startingIds={startingIds}
              collapsed={collapsedIds}
              onCollapsedChange={setCollapsedIds}
              projectMenu={shownProjectMenu ?? undefined}
              workspaces={workspaces}
              view={currentView}
              onViewChange={setView}
              onGeometry={saveGeometry}
              shellDisabled={(id) => !shellOk({ kind: 'workspace', id })}
              onFrameAction={(id, action) => {
                const ws = workspaces.find((w) => w.id === id);
                if (ws && selectedProject) onWorkspaceMenu(selectedProject, ws, action, 'frame');
              }}
              onLayoutError={(retry) => toasts.show({ text: STRINGS.layoutNotSaved, retry })}
              onAnnounce={setAnnouncement}
              profileName={profileName}
              selectedId={selection?.kind === 'workspace' ? selection.id : null}
              onSelect={(id) => {
                const ws = workspaces.find((w) => w.id === id);
                if (ws) setSelection({ kind: 'workspace', id, projectId: ws.projectId });
              }}
              focusRequest={focusRequest}
              onFocusHandled={(nonce) => setFocusRequest((r) => (r !== null && r.nonce === nonce ? null : r))}
            />
          ) : null}
        </div>
        {statusError ? (
          // 011: the info banner does not take focus; the last statuses stay on the slots. Inside the viewport so the
          // projects grid gives it no row of its own (it is positioned over the canvas, like the toast).
          <Banner className="viewport-banner" role="status">
            <p>Status updates have stopped. The statuses shown may be out of date.</p>
            <Button type="button" onPress={() => setStatusError(false)}>
              Dismiss
            </Button>
          </Banner>
        ) : null}
      </section>
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>

      {cursorOffer && (cursorOffer.offer.kind === 'plan' || cursorOffer.offer.kind === 'error') ? (
        <CursorHooksConsentDialog
          projectName={cursorOffer.projectName}
          directory={cursorOffer.directory}
          offer={cursorOffer.offer}
          onDone={() => setCursorOffer(null)}
          onToast={(text) => toasts.show({ text, retry: null })}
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
            // From the sidebar the neighbour is the one in the shown order (131).
            const shown = origin === 'tree' ? orderedWorkspaces(ws.projectId, workspaces) : workspaces;
            const index = shown.findIndex((w) => w.id === ws.id);
            const rest = shown.filter((w) => w.id !== ws.id);
            const target = rest[index] ?? rest[index - 1] ?? null;
            setWorkspaces(workspaces.filter((w) => w.id !== ws.id));
            setSessionsReload((n) => n + 1);
            // The workspace's sessions moved to the archive with it: an open session of it closes its view.
            setOpenSession((open) => (open !== null && open.workspaceId === ws.id ? null : open));
            if (target) setSelection({ kind: 'workspace', id: target.id, projectId: target.projectId });
            else if (selectedProject) setSelection({ kind: 'project', id: selectedProject.id });
            // The dialog hands focus back to its opener when it closes; the frame focus is set after that, one frame later.
            if (origin === 'frame' && target) requestAnimationFrame(() => setFocusRequest({ id: target.id, nonce: nextFocusNonce() }));
            else if (target) setDomFocus({ selector: `[data-tree-id="w:${target.id}"]`, nonce: Date.now() });
            else if (selectedProject) setDomFocus({ selector: `[data-tree-id="p:${selectedProject.id}"]`, nonce: Date.now() });
            setAnnouncement(`"${ws.name}" moved to the archive`);
            toasts.show({
              text: `"${ws.name}" and its ${dialog.sessionCount} sessions moved to the archive`,
              retry: null,
              action: detailsAction(),
            });
          }}
        />
      ) : null}
      {dialog?.kind === 'archiveProject' ? (
        <ArchiveProjectDialog
          project={dialog.project}
          runningNames={dialog.runningNames}
          onClose={() => setDialog(null)}
          onArchived={(result) => {
            const project = dialog.project;
            setDialog(null);
            onProjectArchived(project, result);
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
            toasts.show({ text: `Project "${dialog.project.name}" deleted`, retry: null });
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
          onKept={(path) => toasts.show({ text: `Project deleted. Status hooks in ${path} were left in place.`, retry: null })}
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
            height: effectiveHeight(dialog.workspace.height, sessionsByWorkspace[dialog.workspace.id]?.length ?? 0, columnsFor(dialog.workspace.width)),
          }}
          onClose={() => setDialog(null)}
          onSave={(values) => savePosition(dialog.workspace, values)}
        />
      ) : null}
      {paletteOpen ? (
        <CommandPalette
          items={buildPaletteItems()}
          status={paletteTree.status}
          openSessionId={openSession?.id ?? null}
          worktreesStatus={paletteWorktreeSession === null ? 'ready' : (paletteWorktreesRead?.status ?? 'loading')}
          tasksStatus={paletteTaskTarget === null ? 'ready' : (paletteTasksRead?.status ?? 'loading')}
          tasksHeading={paletteTasksRead?.heading}
          worktreesHeading={paletteProject !== null && sehPick?.state === 'ready' && sehPick.names.length > 1 ? STRINGS.tasks.paletteWorktrees(paletteProject) : undefined}
          onRetry={() => setPaletteReload((n) => n + 1)}
          onRun={runPaletteItem}
          onClose={() => setPaletteOpen(false)}
        />
      ) : null}
      {hintVisible && projects.length > 0 && !paletteOpen && !shortcutsOpen ? (
        <div className="shortcut-hint" role="region" aria-label="Keyboard shortcuts hint">
          <p>{`${primaryChord('palette', platform) ?? ''} to search and run anything. ${primaryChord('shortcutList', platform) ?? ''} for all shortcuts.`}</p>
          <Button
            type="button"
            onPress={() => dismissHint()}
          >
            Got it
          </Button>
        </div>
      ) : null}
      {shortcutsOpen ? (
        <ShortcutListDialog platform={platform} hasWorkspace={appContext().currentId !== null} onClose={() => setShortcutsOpen(false)} />
      ) : null}
      {sessionDialog?.kind === 'new' ? (
        <NewSessionDialog
          workspace={sessionDialog.workspace}
          workspaces={workspaces.filter((w) => w.projectId === sessionDialog.workspace.projectId)}
          profiles={profiles}
          profileName={profileName}
          onClose={() => setSessionDialog(null)}
          onStarted={(session) => {
            takeover.apply(takeover.source(), session, sessionDialog.workspace);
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
        <ArchiveSessionDialog
          session={sessionDialog.session}
          onClose={() => setSessionDialog(null)}
          onArchived={() => {
            const deleted = sessionDialog.session;
            const wasOpen = openSession?.id === deleted.id;
            // 049: archiving the open session lands on its neighbour in the workspace's tile order (119: previous, else next), else the canvas.
            const list = tilesOf(deleted.workspaceId);
            const neighbourRef = wasOpen ? archiveNeighbourTarget({ order: list, archivedId: deleted.id }) : null;
            const neighbour = neighbourRef ? (list.find((s) => s.id === neighbourRef.id) ?? null) : null;
            const projectId = workspaces.find((w) => w.id === deleted.workspaceId)?.projectId ?? null;
            setSessionDialog(null);
            setSessionsReload((n) => n + 1);
            toasts.show({ text: `"${deleted.name}" moved to the archive`, retry: null, action: detailsAction() });
            if (wasOpen && neighbour && projectId !== null) {
              // The neighbour opens through the normal open path; the 014 tile focus below must not run (it would steal focus).
              showSession(neighbour, projectId);
              // Set after showSession, which announces "Terminal opened"; this message names the archive and the landing.
              setAnnouncement(`"${deleted.name}" moved to the archive. Showing "${neighbour.name}".`);
              return;
            }
            setOpenSession((open) => (open?.id === deleted.id ? null : open));
            setAnnouncement(wasOpen ? `"${deleted.name}" moved to the archive. Showing the project canvas.` : `Session archived: "${deleted.name}"`);
            // Focus (014 rule): the next tile in the frame, else the previous one, else the frame.
            const index = list.findIndex((x) => x.id === deleted.id);
            const rest = list.filter((x) => x.id !== deleted.id);
            const target = rest[index] ?? rest[index - 1] ?? null;
            if (target) setDomFocus({ selector: `[data-session-id="${target.id}"] .session-tile__open`, nonce: Date.now() });
            else setFocusRequest({ id: deleted.workspaceId, nonce: nextFocusNonce() });
          }}
        />
      ) : null}
      {sessionDialog?.kind === 'restart' ? (
        <RestartSessionDialog
          session={sessionDialog.session}
          running={(Object.values(sessionsByWorkspace).flat().find((s) => s.id === sessionDialog.session.id) ?? sessionDialog.session).status === 'running'}
          onClose={() => setSessionDialog(null)}
          onBusy={(busy) => {
            const { session } = sessionDialog;
            setRestarting(busy ? session : null);
            if (busy) resume.setRestartFailure(session.id, null);
            else setSessionsReload((n) => n + 1);
          }}
          onRestarted={(session) => {
            setSessionDialog(null);
            setRestartEpochs((prev) => ({ ...prev, [session.id]: (prev[session.id] ?? 0) + 1 }));
            setSessionsByWorkspace((prev) => ({ ...prev, [session.workspaceId]: (prev[session.workspaceId] ?? []).map((s) => (s.id === session.id ? { ...s, ...session } : s)) }));
            if (openSession?.id === session.id) setKeepFocusId(session.id);
            setOpenSession((open) => (open?.id === session.id ? session : open));
            setAnnouncement(STRINGS.restart.done(session.name));
          }}
          onStartFailed={(session, reason) => {
            setSessionDialog(null);
            resume.setRestartFailure(session.id, reason);
            setSessionsByWorkspace((prev) => ({ ...prev, [session.workspaceId]: (prev[session.workspaceId] ?? []).map((s) => (s.id === session.id ? session : s)) }));
            setOpenSession(session);
            setFocusResumeId(session.id);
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
