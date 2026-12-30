import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import type { FileEntryDto, ShellScopeDto } from '../../shared/api';
import { isArtifactRef, type NoteRef } from '../../shared/reviewNotes';
import { shellScopeKey } from '../../shared/shellScope';
import { isTaskKey } from '../../shared/frontMatter';
import type { SehDocKind, SehItemDto, SehPlain, SehSnapshotDto, SehTaskDto, SehTaskSessionDto, SehTrackerFailure } from '../../shared/sehTasks';
import { FilePreviewer, type PreviewSource } from '../files/FilePreviewer';
import { FilesSplit } from '../files/FilesSplit';
import { setDragLabel } from '../files/dragImage';
import { FILES_DRAG_TYPE, LINE_DRAG_TYPE } from '../files/filesModel';
import type { SourceState } from '../files/filesStale';
import type { FrontMatterLinks } from '../files/frontMatterLinks';
import { useFileNotes } from '../notes/useFileNotes';
import type { ReviewNotesApi } from '../notes/useReviewNotes';
import { reasonOf } from '../projects/reasonOf';
import { useToasts } from '../ui/Toasts';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { ListSearch } from '../find/ListSearchRow';
import { Select } from '../ui/Forms';
import { Icon } from '../ui/Icon';
import { Menu, useMenu } from '../ui/Menu';
import { TabPanelBox, Tabs } from '../ui/Tabs';
import { ItemActions, type ItemRun } from './ItemActions';
import { TaskActions, type TaskRun } from './TaskActions';
import { ChangeTitleButton, ChangeTitleDialog } from './ChangeTitle';
import { BACKLOG_GROUP, itemChips, itemRowId, matches, matchesItem, OPEN_ROW_ID, openKeyOf, rowChips, rowId, shownView, taskFile, taskGroup, taskName, taskNumber, taskRows, type TaskRow } from './tasksModel';
import { canUpdate, failureLines, failureText, rereadingLine, trackerPromptLine, type TrackerPart } from './trackerModel';
import { FailureBanner, TrackerItemView, TrackerPartView } from './TrackerParts';
import type { TrackerActions } from './TrackerButton';
import { PlainNotice, useKeptInPanel } from './PlainNotice';
import { relatedTask } from './relatedTasks';
import { namesMore, StubFrontMatter } from './StubFrontMatter';
import { isUnready, noPrompt } from './taskRules';
import { fileInsert, taskInsert, type RowInsert } from './taskInsert';
import { useSortChoice } from './sortChoice';
import { SORT_KEYS, startDirection, type SortChoice } from './taskSort';
import { carrySharedItem, keepOwnSelection, selectionPatch, setTaskTrail, setTasksViewState, tasksViewState, taskTrail, type TaskStep, type TasksViewState } from './viewState';
import type { SehTaskContextState, SehTasksState } from './useSehTasks';

interface Pending {
  // The pressed control, for "Not now".
  returnTo: HTMLElement | null;
  kind: 'show' | 'open';
  run(): void;
}

interface Opening {
  key: string;
  pending: boolean;
  failure: SehTrackerFailure | null;
  from: { selected: string | null; search: string };
  // The user went elsewhere meanwhile: a failure shows above the list.
  moved?: boolean;
}

// The side pane's Tasks kind (099): the seh tasks of the view's project, read-only. The document is on the left, the
// search and the list on the right, as in Files.

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

// A task picked outside the tab (102): the tab of that scope selects it and focuses its row.
export interface TaskReveal {
  scopeKey: string;
  taskKey: string;
}

interface PanelProps {
  reveal?: TaskReveal | null;
  onRevealed?(): void;
  scope: ShellScopeDto;
  name: string;
  mode: 'session' | 'scope';
  tasks: SehTasksState;
  // The task actions (100): what they need beside the files, and what they do.
  context: SehTaskContextState;
  // Session mode: the shown session has ended.
  ended?: boolean;
  // Whether a new session of this task is starting.
  isStarting(root: string, taskKey: string): boolean;
  onRun(snapshot: Snapshot, run: TaskRun): void;
  // "Plan it" of a parked item (116), and whether a new session of that item is starting.
  isPlanning(item: SehItemDto): boolean;
  onPlan(snapshot: Snapshot, run: ItemRun): void;
  onOpenSession(session: SehTaskSessionDto): void;
  // Inserts absolute paths into the harness input; present only in session mode.
  onInsert?(absolutePaths: string[]): void;
  // The same for the line of a prompt kept in the tracker (127).
  onInsertReference?(line: string): void;
  notes?: ReviewNotesApi;
  inputStatus?: string;
  onInsertText?(text: string): void;
  // A note about something that is not a shown task document: the owner opens it where it belongs.
  onJumpElsewhere?(ref: NoteRef): void;
}

// The view state of a scope; in a seh directory that of its shown project (111).
function viewKeyOf(scopeKey: string, snapshot: SehSnapshotDto | null): string {
  const project = snapshot?.state === 'ok' ? (snapshot.seh?.project ?? null) : null;
  return project === null ? scopeKey : `${scopeKey}\0${project}`;
}

// Controls with a focus target of their own when they go away (107), and the list, which keeps focus on its rows.
const OWN_FOCUS = '.tasks-actions, .tasks-changes, .tasks-changes__log, .tasks-list, .tasks-plain, .tasks-consent';
const KEPT_FOCUS = ['.tasks-project .select__trigger', '.tasks-list [aria-selected="true"]', '.list-toolbar input', '.tasks-panel__state button'];

// When the app takes away the focused control, focus never stays on the body (111).
function useFocusInPanel(): void {
  const held = useRef<Element | null>(null);
  useEffect(() => {
    const track = (e: Event): void => {
      const target = e.target as Element;
      // An open option list stands outside the panel; its select is still the control that holds the focus.
      if (target.closest?.('.list-popover')) return;
      // A press on the control that has the focus brings no `focusin` after it.
      if (e.type === 'pointerdown' && held.current?.contains(target)) return;
      held.current = e.type === 'focusin' && target.closest?.('.tasks-panel') && !target.closest(OWN_FOCUS) ? target : null;
    };
    document.addEventListener('focusin', track);
    document.addEventListener('pointerdown', track);
    return () => {
      document.removeEventListener('focusin', track);
      document.removeEventListener('pointerdown', track);
    };
  }, []);
  useLayoutEffect(() => {
    if (held.current === null || held.current.isConnected) return;
    held.current = null;
    const active = document.activeElement;
    if (active !== null && active !== document.body && !active.closest('.list-popover')) return;
    const move = (): void => {
      for (const selector of KEPT_FOCUS) {
        const el = document.querySelector<HTMLElement>(`.tasks-panel ${selector}, .tasks-panel${selector}`);
        if (el === null) continue;
        el.focus();
        return;
      }
    };
    move();
    // An option list that goes away with its select still keeps the rest of the page inert in this commit.
    setTimeout(() => {
      if (document.activeElement === null || document.activeElement === document.body) move();
    }, 0);
  });
}

// The chosen project left the registry while the tab is open: said once (111), however many views showed it.
const saidGone = new Set<string>();
export function useFallbackToast(snapshot: SehSnapshotDto | null, switching: boolean): void {
  const toasts = useToasts();
  const shown = useRef<{ dir: string; project: string } | null>(null);
  useEffect(() => {
    const seh = snapshot?.state === 'ok' ? snapshot.seh : undefined;
    // An unusable registry keeps the choice; an empty one is its own state.
    if (seh === undefined || seh.project === null || switching) {
      if (seh?.registry?.kind === 'empty') shown.current = null;
      return;
    }
    const last = shown.current;
    // Registered again, its next removal is news.
    for (const p of seh.projects) saidGone.delete(`${seh.dir}\0${p.name}`);
    if (last !== null && last.dir === seh.dir && last.project !== seh.project && !seh.projects.some((p) => p.name === last.project) && !saidGone.has(`${seh.dir}\0${last.project}`)) {
      saidGone.add(`${seh.dir}\0${last.project}`);
      toasts.show({ text: STRINGS.tasks.sehGone(last.project, seh.project), retry: null });
    }
    shown.current = { dir: seh.dir, project: seh.project };
  }, [snapshot, switching, toasts]);
}

// The title dialog stands beside the panel's states: it stays when the preview it was opened from goes away (128).
export function TasksPanel(props: PanelProps) {
  const scopeKey = shellScopeKey(props.scope);
  const [editing, setEditing] = useState<{ scopeKey: string; file: string } | null>(null);
  // Counts the writes; the body says each one and keeps the selected row in view.
  const [saved, setSaved] = useState(0);
  // The file of a closed dialog, until focus has a place again.
  const [closed, setClosed] = useState<string | null>(null);
  // Another view was taken up: the dialog does not come back with the old one.
  if (editing !== null && editing.scopeKey !== scopeKey) setEditing(null);
  useEffect(() => {
    if (closed === null) return;
    // After the dialog has given focus back to its opener, which may be gone.
    const frame = requestAnimationFrame(() => {
      setClosed(null);
      for (const selector of [`.tasks-panel [data-retitle="${CSS.escape(closed)}"]`, '.tasks-panel [role="treeitem"][aria-selected="true"]', '.tasks-panel .list-toolbar input', '.tasks-panel__state button']) {
        const el = document.querySelector<HTMLElement>(selector);
        if (el === null) continue;
        el.focus();
        return;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [closed]);
  return (
    <>
      <TasksContent {...props} saved={saved} onRetitle={(file) => setEditing({ scopeKey, file })} />
      {editing === null ? null : (
        <ChangeTitleDialog
          scope={{ kind: props.scope.kind, id: props.scope.id }}
          file={editing.file}
          onSaved={async () => {
            await props.tasks.refresh();
            setSaved((n) => n + 1);
          }}
          onClose={() => {
            setClosed(editing.file);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

interface RetitleProps {
  saved: number;
  onRetitle(file: string): void;
}

function TasksContent(props: PanelProps & RetitleProps) {
  const { snapshot, error, refresh, switching } = props.tasks;
  const inSeh = snapshot?.state === 'ok' && snapshot.seh !== undefined;
  const { kind, id } = props.scope;
  // The counts of all projects follow the files while the tab is open (111).
  useEffect(() => {
    if (!inSeh) return;
    const open: ShellScopeDto = { kind, id };
    void window.seh.tasks.watchCounts(open).catch(() => undefined);
    return () => void window.seh.tasks.unwatchCounts(open).catch(() => undefined);
  }, [inSeh, kind, id]);
  useFocusInPanel();
  useFallbackToast(snapshot, switching);
  // Read before any row is shown, so the list does not reorder after it (125).
  const [sort, setSort] = useSortChoice();
  // A config error hides the line about seh as well (112).
  useKeptInPanel(snapshot?.state === 'ok' ? (snapshot.configError !== null ? 'config' : (snapshot.plain?.reason ?? 'seh')) : null);
  // A picked task that is gone is said in the body, also when it was the last one (102).
  const picked = useRef<{ scopeKey: string; taskKey: string } | null>(null);
  const scopeKey = shellScopeKey(props.scope);
  // A selected item that goes away is said in the body, also when it was the last thing listed (115).
  const heldItem = useRef<string | null>(null);
  const hasItems = snapshot?.state === 'ok' && (snapshot.items?.length ?? 0) > 0;
  if (hasItems) heldItem.current = scopeKey;
  if (props.reveal?.scopeKey === scopeKey) picked.current = props.reveal;
  else {
    const selected = tasksViewState(viewKeyOf(scopeKey, snapshot)).selected;
    // Another task was taken up: the empty list is the empty state again.
    if (snapshot?.state === 'ok' && selected !== picked.current?.taskKey && snapshot.tasks.some((t) => t.key === selected)) picked.current = null;
  }
  if (snapshot === null || snapshot.state === 'none' || sort === null) {
    return error === null ? (
      <div className="tasks-panel tasks-panel__state" role="status">
        {STRINGS.tasks.loading}
      </div>
    ) : (
      <State text={error} action={STRINGS.tasks.retry} onAction={() => void refresh()} alert />
    );
  }
  const seh = snapshot.seh;
  if (seh !== undefined && seh.registry !== null) {
    const { kind: what, reason, setup } = seh.registry;
    const empty = what === 'empty';
    return (
      <State
        text={empty ? STRINGS.tasks.sehEmptyRegistry(setup) : STRINGS.tasks.sehBadRegistry(reason, setup)}
        note={sehLine(snapshot.sehSkew)}
        action={empty ? STRINGS.tasks.refreshShort : STRINGS.tasks.retry}
        onAction={() => void refresh()}
        alert={!empty}
      />
    );
  }
  // With a selector every state of a project is said in the list column.
  const selector = seh !== undefined && seh.projects.length > 1;
  // Parked items are listed whatever the tasks give (115).
  const itemsHere = hasItems || (heldItem.current === scopeKey && tasksViewState(viewKeyOf(scopeKey, snapshot)).item !== null);
  if (snapshot.unreadable && !selector && !itemsHere) {
    const reason = problemLines(snapshot, null).map((line) => line.text).join(' ');
    return <State text={reason} note={seh === undefined ? null : sehLine(snapshot.sehSkew)} action={STRINGS.tasks.retry} onAction={() => void refresh()} alert />;
  }
  const problems = problemLines(snapshot, error).length > 0;
  if (!selector && !itemsHere && snapshot.tasks.length === 0 && !problems && picked.current?.scopeKey !== scopeKey) {
    const plain = snapshot.plain === undefined ? null : <PlainNotice plain={snapshot.plain} seh={plainProject(seh)} />;
    return <State text={seh === undefined ? STRINGS.tasks.empty : STRINGS.tasks.sehEmptyProject(seh.taskDir)} plain={plain} note={sehLine(snapshot.sehSkew)} action={STRINGS.tasks.refreshShort} onAction={() => void refresh()} />;
  }
  return <TasksBody key={shellScopeKey(props.scope)} {...props} snapshot={snapshot} sort={sort} onSort={setSort} />;
}

// Every current problem of the shown project, one line each (111).
function problemLines(snapshot: Snapshot, readError: string | null): { id: string; text: string }[] {
  const seh = snapshot.seh;
  const config =
    seh === undefined
      ? snapshot.configError === null
        ? []
        : [{ id: 'config', text: STRINGS.tasks.cantReadConfig(snapshot.configError) }]
      : seh.configErrors.map((e) => ({ id: `config:${e.file}`, text: STRINGS.tasks.sehConfigError(e.file, e.reason) }));
  return [
    ...config,
    ...snapshot.folderErrors.map((e) => ({ id: `folder:${e.path}`, text: STRINGS.tasks.folderError(e.path, e.reason) })),
    ...(seh?.gitMissing === true ? [{ id: 'git', text: STRINGS.tasks.sehGitMissing }] : []),
    ...(seh?.directoryErrors ?? []).map((e) => ({ id: `directory:${e.path}`, text: STRINGS.tasks.sehDirectoryError(e) })),
    ...(readError === null ? [] : [{ id: 'read', text: readError }]),
  ];
}

// One banner and one Retry for all of them; the lines scroll when there are many, and are then a tab stop.
function ProblemBanner({ lines, onRetry }: { lines: { id: string; text: string }[]; onRetry(): void }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (el !== null) setOverflows(el.scrollHeight > el.clientHeight);
  });
  if (lines.length === 0) return null;
  return (
    <Banner tone="error" className={lines.length === 1 ? 'tasks-problems tasks-problems--one' : 'tasks-problems'}>
      <div ref={box} className="tasks-problems__lines" tabIndex={overflows ? 0 : undefined}>
        {lines.map((line) => (
          <p key={line.id} role="alert">
            {line.text}
          </p>
        ))}
      </div>{' '}
      <Button type="button" className="compact" onPress={onRetry}>
        {STRINGS.tasks.retry}
      </Button>
    </Banner>
  );
}

// The covered projects (114): plain text, never cut; past six lines it scrolls and is then a tab stop.
function CoveredNames({ id, text, menu = false }: { id: string; text: string; menu?: boolean }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (el !== null) setOverflows(el.scrollHeight > el.clientHeight);
  });
  return (
    <div
      ref={box}
      id={id}
      className={menu ? 'tasks-covered menu__hint' : 'tasks-covered'}
      tabIndex={overflows ? 0 : undefined}
      role={overflows ? 'group' : undefined}
      aria-label={overflows ? STRINGS.tasks.coveredLabel : undefined}
    >
      {text}
    </div>
  );
}

// The first part of a task or backlog row (117): the number, then the title, which goes under it in a narrow list. The
// space keeps the two apart as words where the layout does not.
function RowName({ number = null, name }: { number?: string | null; name: string }) {
  return (
    <span className="tasks-row__head">
      {number === null ? null : (
        <>
          <RowChip text={number} outline />{' '}
        </>
      )}
      <span className="files-row__name">{name}</span>
    </span>
  );
}

function RowChip({ text, outline = false }: { text: string; outline?: boolean }) {
  return (
    <span className={outline ? 'chip chip--outline' : 'chip'}>
      <span className="chip__text">{text}</span>
    </span>
  );
}

// The line about a seh the app may not mirror (107); null when there is nothing to say.
function sehLine(skew: Snapshot['sehSkew']): string | null {
  if (skew === null) return null;
  return skew.version === null ? STRINGS.tasks.sehUnknown : STRINGS.tasks.sehNewer(skew.version);
}

interface StateProps {
  text: string;
  plain?: ReactNode;
  note?: string | null;
  action: string;
  onAction(): void;
  alert?: boolean;
}

function State({ text, plain = null, note = null, action, onAction, alert = false }: StateProps) {
  return (
    <div className="tasks-panel tasks-panel__state tasks-panel--no-rows" role={alert ? 'alert' : 'status'}>
      <p>{text}</p>
      {plain}
      {note === null ? null : <p className="tasks-seh-version">{note}</p>}
      <Button type="button" className="compact" data-action="refresh" onPress={onAction}>
        {action}
      </Button>
    </div>
  );
}

function plainProject(seh: Snapshot['seh']): { project: string; sharedMissing?: boolean } | undefined {
  return seh === undefined || seh.project === null ? undefined : { project: seh.project, sharedMissing: seh.sharedMissing };
}

// The notices about a task of another project that were announced (112): once for each session and task.
const saidNamed = new Set<string>();

// The whole selected value, for a trigger that cuts it (111).
// What the select says beside a project: its count, and that it has no git repository (123).
function projectFacts({ count, noRepo }: NonNullable<Snapshot['seh']>['projects'][number]): string[] {
  return [...(count === null ? [] : [STRINGS.tasks.sehCount(count.n, count.status)]), ...(noRepo ? [STRINGS.tasks.sehNoRepo] : [])];
}

function projectTitle(seh: NonNullable<Snapshot['seh']>): string {
  const shown = seh.projects.find((p) => p.name === seh.project);
  if (shown === undefined) return '';
  return [shown.name, ...projectFacts(shown)].join(' · ');
}

function TasksBody({
  scope,
  name,
  mode,
  tasks,
  context,
  ended = false,
  isStarting,
  onRun,
  isPlanning,
  onPlan,
  onOpenSession,
  snapshot,
  onInsert,
  onInsertReference,
  notes,
  inputStatus,
  onInsertText,
  onJumpElsewhere,
  reveal,
  onRevealed,
  sort,
  onSort,
  saved,
  onRetitle,
}: PanelProps & RetitleProps & { snapshot: Snapshot; sort: SortChoice; onSort(next: SortChoice): void }) {
  const key = shellScopeKey({ kind: scope.kind, id: scope.id });
  const session = mode === 'session';
  const seh = snapshot.seh;
  const selector = seh !== undefined && seh.projects.length > 1;
  const viewKey = viewKeyOf(key, snapshot);
  const [view, setView] = useState<TasksViewState>(() => tasksViewState(viewKey));
  const patch = (next: Partial<TasksViewState>): void => {
    setTasksViewState(viewKey, next);
    setView((prev) => ({ ...prev, ...selectionPatch(next) }));
  };
  const selectedRow = (of: TasksViewState): string | null => (of.item !== null ? itemRowId(of.item) : of.selected === null ? null : rowId(of.selected));
  const [focusId, setFocusId] = useState<string | null>(() => selectedRow(view));
  const [refreshing, setRefreshing] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const menu = useMenu();
  const toasts = useToasts();
  const [menuKey, setMenuKey] = useState<string | null>(null);
  // Another seh project: its own selection, search and open groups, and nothing of the previous one.
  const [viewFor, setViewFor] = useState(viewKey);
  if (viewFor !== viewKey) {
    const next = tasksViewState(viewKey);
    setViewFor(viewKey);
    setView(next);
    setFocusId(selectedRow(next));
    setMenuKey(null);
  }

  const items = snapshot.items ?? [];
  // Backlog starts open only where there are no tasks, and stays as it started while the tab is open (115, D1).
  const backlogDefaults = useRef(new Map<string, boolean>());
  if (items.length > 0 && !backlogDefaults.current.has(viewKey)) backlogDefaults.current.set(viewKey, snapshot.tasks.length === 0);
  // The carried item's row, still to be scrolled to: the other project restores its own position (115, D13).
  const carriedRow = useRef<string | null>(null);
  // Before paint, so the other project's own selection is never shown in its place (115, D13).
  useLayoutEffect(() => {
    if (!carrySharedItem(key, viewKey, matchesItem)) return;
    const next = tasksViewState(viewKey);
    setView(next);
    setFocusId(selectedRow(next));
    carriedRow.current = selectedRow(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, viewKey]);
  const rows = taskRows(snapshot, view.search, view.opened, view.closedInSearch, backlogDefaults.current.get(viewKey) ?? false, sort);
  const focusable =
    rows.find((r) => r.id === focusId)?.id ??
    rows.find((r) => r.id === selectedRow(view))?.id ??
    rows[0]?.id ??
    null;

  // The selected item as it reads now; undefined once its file is gone.
  const parkedItem = view.item === null ? null : items.find((i) => i.absolutePath === view.item?.absolutePath);
  const task = view.selected === null ? null : (snapshot.tasks.find((t) => t.key === view.selected) ?? null);
  const kind: SehDocKind = task === null ? 'spec' : shownView(view.view, task);
  const remote = snapshot.tracker;
  const plain: SehPlain | null = snapshot.plain ?? null;
  // Nothing is read from a tracker without seh (109).
  const unreadTracker = plain !== null;
  // The names of the projects the consent covers, with more than one registered (114).
  const covered = remote?.seh?.covered ?? null;
  // The project whose tracker-kept prompt this session's repository cannot read (114).
  const only = context.context?.seh?.confinedTo;
  const refusedFor = session && only !== undefined && seh?.project != null && only !== seh.project ? seh.project : null;
  const allowed = remote?.consent === 'allowed';
  // 101: the press waiting for consent, the tracker view shown in place of local files, and "Open <KEY>".
  const [pending, setPending] = useState<Pending | null>(null);
  const [itemFor, setItemFor] = useState<string | null>(null);
  const [opening, setOpening] = useState<Opening | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const allowRef = useRef<HTMLButtonElement | null>(null);
  const backRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const refreshRef = useRef<HTMLButtonElement | null>(null);
  const withdrawMenu = useMenu();
  const sortMenu = useMenu();
  // Set by a choice: the selected row is brought into view once the new order is there (125).
  const resorted = useRef(false);
  const consentId = useId();
  // Where focus goes once the target is there: a row just listed, or a control that replaces the pressed one.
  const focusNext = useRef<(() => boolean) | null>(null);
  // Asking for a focus renders once, so it is tried even when nothing else changes.
  const [, setFocusAsked] = useState(0);
  // A selection the app made itself needs no read.
  const skipRead = useRef<string | null>(null);
  // Another project: nothing of the previous one's reading stays, the same key being two items (114).
  const [readFor, setReadFor] = useState(viewKey);
  if (readFor !== viewKey) {
    setReadFor(viewKey);
    setPending(null);
    setItemFor(null);
    setOpening(null);
  }
  const shownKey = useRef(viewKey);
  shownKey.current = viewKey;
  // What the user looks at now, for an answer that arrives later.
  const where = useRef({ selected: view.selected, search: view.search });
  where.current = { selected: view.selected, search: view.search };
  const target: ShellScopeDto = { kind: scope.kind, id: scope.id };
  const hasTracker = remote !== null;
  // Without a tracker to read, its item view gives way to the document tabs (109).
  useEffect(() => {
    if (hasTracker) return;
    setItemFor(null);
    setPending(null);
    setOpening(null);
  }, [hasTracker]);

  // In a seh directory also without a tracker: a task can depend on a project that has one (114).
  const reads = !tasks.switching && (hasTracker || (seh !== undefined && seh.project !== null));
  useEffect(() => {
    if (!reads) return;
    const open: ShellScopeDto = { kind: scope.kind, id: scope.id };
    void window.seh.tasks.trackerRefresh(open).catch(() => undefined);
    return () => void window.seh.tasks.trackerClose(open).catch(() => undefined);
  }, [scope.kind, scope.id, reads, seh?.project]);
  useEffect(() => {
    // Also without consent for this project: a dependency of the task can be in an allowed one.
    if (!(allowed || seh !== undefined) || tasks.switching || view.selected === null) return;
    if (skipRead.current === view.selected) {
      skipRead.current = null;
      return;
    }
    void window.seh.tasks.trackerRead({ kind: scope.kind, id: scope.id }, view.selected).catch(() => undefined);
  }, [scope.kind, scope.id, view.selected, allowed, seh?.project, tasks.switching]);
  useLayoutEffect(() => {
    if (focusNext.current?.() === true) focusNext.current = null;
  });
  const focusLater = (find: () => HTMLElement | null | undefined, onlyIfLost = false): void => {
    focusNext.current = () => {
      if (onlyIfLost && document.activeElement !== document.body) return false;
      const el = find();
      if (!el) return false;
      el.focus();
      return true;
    };
    setFocusAsked((n) => n + 1);
  };
  const doc = task?.docs[kind] ?? null;
  const entryOf = (path: string, absolutePath: string): FileEntryDto => ({ name: path.slice(path.lastIndexOf('/') + 1), path, absolutePath, kind: 'file', ignored: false });
  const entry: FileEntryDto | null = parkedItem
    ? entryOf(parkedItem.path, parkedItem.absolutePath)
    : doc !== null && doc.state === 'file' && doc.path !== null && doc.absolutePath !== null
      ? entryOf(doc.path, doc.absolutePath)
      : null;
  const gone = view.item !== null && parkedItem === undefined && !tasks.switching;
  useEffect(() => {
    if (gone) setAnnouncement(STRINGS.tasks.itemGone);
  }, [gone]);

  // A change on disk can move the focused row to another group: focus stays on it.
  // Tracked from events: a removed row leaves focus on the body without any of them.
  const hadFocus = useRef(false);
  // Whether the focus is in the consent banner (114).
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const inBanner = useRef(false);
  useEffect(() => {
    const track = (e: Event): void => {
      hadFocus.current = listRef.current?.contains(e.target as Node) ?? false;
      inBanner.current = bannerRef.current?.contains(e.target as Node) ?? false;
    };
    document.addEventListener('focusin', track);
    document.addEventListener('pointerdown', track);
    return () => {
      document.removeEventListener('focusin', track);
      document.removeEventListener('pointerdown', track);
    };
  }, []);
  // Allowed from another view: the banner with the focus is gone, and the search field takes it (114).
  useLayoutEffect(() => {
    if (!inBanner.current || bannerRef.current !== null) return;
    inBanner.current = false;
    if (document.activeElement === document.body) searchRef.current?.focus();
  });
  useLayoutEffect(() => {
    if (!hadFocus.current || document.activeElement !== document.body) return;
    (listRef.current?.querySelector<HTMLElement>('[tabindex="0"]') ?? searchRef.current)?.focus();
  });
  useLayoutEffect(() => {
    if (listRef.current !== null) listRef.current.scrollTop = view.scroll;
    // Restored when the view mounts and when another project's tasks are shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewFor, tasks.switching]);
  // Declared after the restore above, so it has the last word.
  useLayoutEffect(() => {
    // Waits for the render that has the carried selection, then tries once.
    if (carriedRow.current === null || tasks.switching || selectedRow(view) !== carriedRow.current) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(carriedRow.current)}"]`);
    carriedRow.current = null;
    el?.scrollIntoView?.({ block: 'nearest' });
  });
  useLayoutEffect(() => {
    if (!resorted.current) return;
    resorted.current = false;
    listRef.current?.querySelector<HTMLElement>('[role="treeitem"][aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  });
  const closeRowMenu = menu.close;
  useEffect(() => {
    closeRowMenu(false);
    // Only a change of project closes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewFor]);
  // The user's choice is said once its tasks are shown.
  const chosen = useRef<string | null>(null);
  useEffect(() => {
    if (chosen.current === null || tasks.switching || seh?.project !== chosen.current) return;
    setAnnouncement(STRINGS.tasks.sehShowing(chosen.current));
    chosen.current = null;
  }, [seh?.project, tasks.switching, snapshot]);

  // The session works on a task of a project that is not the shown one (112).
  const last = context.context?.seh?.named ?? null;
  const named = session && seh !== undefined && !tasks.switching && last !== null && last.project !== seh.project && seh.projects.some((p) => p.name === last.project) ? last : null;
  const namedName = named === null ? null : `${named.project}/${named.key}`;
  useEffect(() => {
    if (namedName === null || saidNamed.has(`${scope.id}\0${namedName}`)) return;
    saidNamed.add(`${scope.id}\0${namedName}`);
    setAnnouncement(STRINGS.tasks.sessionWorksOn(namedName));
  }, [scope.id, namedName]);
  // 121: a task shown by a link, back, the palette or "Show <project>": its group opens, a search that hides it is
  // cleared, and with `focus` its row is scrolled to and focused.
  function showTask(found: SehTaskDto, how: { spec?: boolean; focus: boolean }): void {
    const group = taskGroup(found);
    const search = matches(found, view.search) ? view.search : '';
    leaveTracker();
    patch({
      missing: null,
      selected: found.key,
      search,
      closedInSearch: search.trim() === '' ? {} : { ...view.closedInSearch, [group]: false },
      opened: { ...view.opened, [group]: true },
      ...(how.spec === true ? { view: 'spec' as const } : {}),
    });
    setFocusId(rowId(found.key));
    if (!how.focus) return;
    focusLater(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(rowId(found.key))}"]`);
      el?.scrollIntoView?.({ block: 'nearest' });
      return el;
    });
  }

  // A task that is not there: said, with the focus on the list's tab stop.
  function showMissing(name: string): void {
    leaveTracker();
    patch({ selected: name, item: null, missing: name });
    setFocusId(null);
    setAnnouncement(STRINGS.tasks.removed);
    focusLater(() => listRef.current?.querySelector<HTMLElement>('[tabindex="0"]') ?? searchRef.current);
  }

  // The switch a link, back or "Show <project>" waits for. It is not another selection.
  const arriving = useRef<{ project: string; key: string; by: 'named' | 'link' | 'back'; left: boolean } | null>(null);
  const shownProject = seh?.project ?? null;
  // Declared before the arrival below, which ends the wait.
  useLayoutEffect(() => {
    if (arriving.current !== null) return;
    const trail = taskTrail(key);
    if (trail !== null && (view.item !== null || trail.at.project !== shownProject || trail.at.key !== view.selected)) setTaskTrail(key, null);
  });

  // The steps that can still be followed: in the shown project only listed tasks, another project's is known on arrival.
  const followable = (steps: TaskStep[]): TaskStep[] => steps.filter((s) => tasks.switching || s.project !== shownProject || snapshot.tasks.some((t) => t.key === s.key));

  function switchProject(project: string, name: string, by: 'named' | 'link' | 'back'): void {
    setTasksViewState(`${key}\0${project}`, by === 'named' ? { selected: name, search: '', closedInSearch: {} } : { selected: null, item: null });
    keepOwnSelection(key);
    arriving.current = { project, key: name, by, left: false };
    chosen.current = project;
    setAnnouncement('');
    panelRef.current?.querySelector<HTMLElement>('.tasks-project .select__trigger')?.focus();
    tasks.choose(project);
  }

  // "Show <project>": that project, with the named task selected once its tasks are read.
  function showNamed(of: { project: string; key: string }): void {
    switchProject(of.project, of.key, 'named');
  }

  // A step in the shown project.
  function showHere(taskKey: string): void {
    const found = snapshot.tasks.find((t) => t.key === taskKey);
    if (found !== undefined) showTask(found, { spec: true, focus: true });
  }

  function follow(entry: string): void {
    if (task === null) return;
    const to = relatedTask(entry, { tasks: snapshot.tasks, project: shownProject, projects, shown: task.key });
    if (to === null) return;
    const at = { project: to.project ?? shownProject, key: to.key };
    setTaskTrail(key, { steps: [...(taskTrail(key)?.steps ?? []), { project: shownProject, key: task.key }], at });
    if (to.project !== null) switchProject(to.project, to.key, 'link');
    else showHere(to.key);
  }

  // Back to the nearest step that can be followed; that step and those after it are gone.
  function goBack(): void {
    const steps = followable(taskTrail(key)?.steps ?? []);
    const to = steps.pop();
    if (to === undefined) return;
    setTaskTrail(key, { steps, at: to });
    if (to.project !== null && to.project !== shownProject) switchProject(to.project, to.key, 'back');
    else showHere(to.key);
  }

  useEffect(() => {
    const wanted = arriving.current;
    if (wanted === null) return;
    if (tasks.switching) {
      wanted.left = true;
      return;
    }
    if (seh?.project !== wanted.project) {
      // The switch was refused or the project left: nothing to wait for. A render drops what waited on it.
      if (wanted.left) {
        arriving.current = null;
        setFocusAsked((n) => n + 1);
      }
      return;
    }
    arriving.current = null;
    const found = snapshot.tasks.find((t) => (wanted.by === 'back' ? t.key === wanted.key : isTaskKey(t, wanted.key)));
    if (wanted.by === 'named') {
      if (found !== undefined) showTask(found, { focus: false });
      return;
    }
    const trail = taskTrail(key);
    if (found !== undefined) {
      if (trail !== null) setTaskTrail(key, { ...trail, at: { project: wanted.project, key: found.key } });
      showTask(found, { spec: true, focus: true });
      return;
    }
    // Back to a task that is gone goes on to the step before it.
    if (wanted.by === 'back' && followable(trail?.steps ?? []).length > 0) {
      goBack();
      return;
    }
    chosen.current = null;
    if (trail !== null) setTaskTrail(key, { ...trail, at: { project: wanted.project, key: wanted.key } });
    showMissing(wanted.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seh?.project, tasks.switching, snapshot]);

  function leaveTracker(): void {
    setItemFor(null);
    setPending(null);
    setOpening((prev) => (prev?.pending ? prev : null));
  }

  function select(next: SehTaskDto): void {
    if (next.key !== view.selected) leaveTracker();
    patch({ selected: next.key });
  }

  function selectItem(next: SehItemDto, also: Partial<TasksViewState> = {}): void {
    leaveTracker();
    setAnnouncement('');
    patch({ ...also, selected: null, item: next });
  }

  // A press that needs the tracker: without consent "Allow reading" takes the focus and continues it.
  function press(next: Pending): void {
    if (allowed) {
      next.run();
      return;
    }
    setPending(next);
    focusLater(() => allowRef.current);
  }

  async function allow(): Promise<void> {
    const waiting = pending;
    try {
      await window.seh.tasks.trackerAllow(target);
      // The panel may not have been registered when consent came in: it asks for its reads again (equal calls merge).
      await window.seh.tasks.trackerRefresh(target);
    } catch (err) {
      // The banner and the waiting press stay.
      toasts.show({ text: reasonOf(err), retry: null });
      return;
    }
    await tasks.refresh();
    setPending(null);
    if (waiting === null) searchRef.current?.focus();
    else waiting.run();
  }

  function notNow(): void {
    const back = pending?.returnTo;
    setPending(null);
    back?.focus();
  }

  function stopReading(): void {
    if (remote === null) return;
    const name = remote.name;
    setItemFor(null);
    setOpening(null);
    void window.seh.tasks.trackerWithdraw(target).then(() => tasks.refresh(), () => undefined);
    toasts.show({ text: covered === null ? STRINGS.tasks.readingOff(name) : STRINGS.tasks.readingOffFor(name, covered) });
    refreshRef.current?.focus();
  }

  // Updates asked for and not yet ended (122): the task and when its item was read before.
  const updating = useRef(new Map<string, string | null>());
  useEffect(() => updating.current.clear(), [viewKey]);
  // Ended well once the item has a new read time; a failure has the banner, and a dropped call ends with neither.
  useEffect(() => {
    for (const [key, before] of updating.current) {
      const item = snapshot.tasks.find((t) => t.key === key)?.tracker;
      if (!item || item.item.reading || item.item.readAt === null || item.item.readAt === before) continue;
      updating.current.delete(key);
      toasts.add({ text: STRINGS.tasks.itemRead(item.name) });
    }
  }, [snapshot, toasts]);

  function update(of: SehTaskDto): void {
    if (of.tracker === null) return;
    updating.current.set(of.key, of.tracker.item.readAt);
    void window.seh.tasks.trackerShow(target, of.key, STRINGS.tasks.updateFrom(of.tracker.name)).catch(() => undefined);
  }

  function showItem(of: SehTaskDto, opener: HTMLElement): void {
    press({
      returnTo: opener,
      kind: 'show',
      run: () => {
        if (!of.byKey) {
          setItemFor(of.key);
          focusLater(() => backRef.current);
        }
        update(of);
      },
    });
  }

  const openPending = useRef(false);

  function openKey(key: string, opener: HTMLElement | null): void {
    if (remote === null || openPending.current) return;
    const label = STRINGS.tasks.openKey(key, remote.name);
    const stayed = (from: { selected: string | null; search: string }): boolean => where.current.selected === from.selected && where.current.search === from.search;
    press({
      returnTo: opener,
      kind: 'open',
      run: () => {
        // A repeat that arrives before the pending state is rendered must not read twice.
        if (openPending.current) return;
        openPending.current = true;
        const from = { ...where.current };
        const project = shownKey.current;
        setOpening({ key, pending: true, failure: null, from });
        void window.seh.tasks.trackerOpenKey(target, key, label).then(
          async (result) => {
            await tasks.refresh();
            openPending.current = false;
            // Another project is shown: the answer is not about it.
            if (shownKey.current !== project) return;
            const moved = !stayed(from);
            if (!result.ok) {
              setOpening({ key, pending: false, failure: result.failure, from, moved });
              return;
            }
            setOpening(null);
            if (moved) {
              setAnnouncement(STRINGS.tasks.keyOpened(key));
              return;
            }
            skipRead.current = result.taskKey;
            patch({ search: '', closedInSearch: {}, selected: result.taskKey, opened: Object.fromEntries(['step:0', 'step:1', 'step:2', 'step:3', 'step:4', 'unmatched', 'archived'].map((g) => [g, true])) });
            focusLater(() => {
              const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(rowId(result.taskKey))}"]`);
              el?.scrollIntoView?.({ block: 'nearest' });
              if (el) setFocusId(rowId(result.taskKey));
              return el;
            });
          },
          () => {
            openPending.current = false;
            setOpening(null);
          },
        );
      },
    });
  }

  function removeByKey(of: SehTaskDto): void {
    const at = rows.findIndex((r) => r.id === rowId(of.key));
    // A removed row the search hides has no neighbours.
    const next = at < 0 ? undefined : (rows.slice(at + 1).find((r) => r.type === 'task') ?? rows.slice(0, at).reverse().find((r) => r.type === 'task'));
    patch({ selected: null });
    setItemFor(null);
    if (next) focusRow(next.id);
    else searchRef.current?.focus();
    void window.seh.tasks.trackerRemoveKey(target, of.key).then(() => tasks.refresh(), () => undefined);
    toasts.show({
      text: STRINGS.tasks.removedFromList(of.key),
      sticky: true,
      action: {
        label: STRINGS.tasks.undo,
        run: () => {
          skipRead.current = of.key;
          void window.seh.tasks.trackerRestoreKey(target, of.key).then(async () => {
            await tasks.refresh();
            patch({ selected: of.key });
          });
        },
      },
    });
  }

  const docOfPath = (absolutePath: string): { task: SehTaskDto; kind: SehDocKind } | null => {
    for (const found of snapshot.tasks) {
      for (const docKind of Object.keys(found.docs) as SehDocKind[]) {
        if (found.docs[docKind].absolutePath === absolutePath) return { task: found, kind: docKind };
      }
    }
    return null;
  };

  // Reads a file a note points at, for the stale check (059): a task document, else a file of the session's folder.
  async function loadSource(absolutePath: string): Promise<SourceState> {
    try {
      let preview;
      if (docOfPath(absolutePath) !== null || items.some((i) => i.absolutePath === absolutePath)) preview = await window.seh.tasks.readDoc(scope, absolutePath);
      else {
        const rel = await window.seh.files.relativeTo(scope, absolutePath).catch(() => null);
        if (rel === null) return { kind: 'skip' };
        preview = await window.seh.files.readPreview(scope, rel);
      }
      return preview.kind === 'text' ? { kind: 'text', lines: preview.text.split('\n') } : { kind: 'skip' };
    } catch (err) {
      return /ENOENT|File not found|FILE_NOT_FOUND/.test(reasonOf(err)) ? { kind: 'missing' } : { kind: 'skip' };
    }
  }

  // A note on a shared item carries no project, so every project shows it (115).
  const shared = parkedItem?.shared === true;
  const shownNotes = useMemo<ReviewNotesApi | undefined>(
    () => (shared && notes?.addShared !== undefined ? { ...notes, add: (note) => (notes.addShared?.(note), null) } : notes),
    [shared, notes],
  );
  const fileNotes = useFileNotes({
    session,
    notes: shownNotes,
    inputStatus,
    onInsertText,
    shownPath: entry?.absolutePath ?? null,
    panelRef,
    loadSource,
    jumpTo,
  });

  // A note on a task document opens that task and view; any other note opens where it does from Artifacts.
  function jumpTo(ref: NoteRef): void {
    const parked = isArtifactRef(ref) ? undefined : items.find((i) => i.absolutePath === ref.absolutePath);
    const found = isArtifactRef(ref) || parked !== undefined ? null : docOfPath(ref.absolutePath);
    if (parked !== undefined) {
      selectItem(parked, {
        opened: { ...view.opened, [BACKLOG_GROUP]: true },
        ...(matchesItem(parked, view.search) ? { closedInSearch: { ...view.closedInSearch, [BACKLOG_GROUP]: false } } : { search: '', closedInSearch: {} }),
      });
      setFocusId(itemRowId(parked));
    } else if (found !== null) patch({ selected: found.task.key, view: found.kind });
    else {
      onJumpElsewhere?.(ref);
      return;
    }
    fileNotes.jumpTokenRef.current += 1;
    fileNotes.setBarWarning(null);
    fileNotes.setJump({ ref, token: fileNotes.jumpTokenRef.current });
  }

  // A jump is done once: leaving its document drops it, so coming back (the previewer mounts again) does not replay it.
  const shownPath = entry?.absolutePath ?? null;
  const jumpedPath = fileNotes.previewProps.jump?.ref.absolutePath ?? null;
  const previousPath = useRef(shownPath);
  const { setJump } = fileNotes;
  useLayoutEffect(() => {
    const left = previousPath.current;
    previousPath.current = shownPath;
    if (left !== null && left !== shownPath && left === jumpedPath) setJump(null);
  }, [shownPath, jumpedPath, setJump]);

  // A title was written (128): the document is read again without waiting for the watcher.
  const rereads = useRef(new Set<() => void>());
  const said = useRef(saved);
  useEffect(() => {
    if (said.current === saved) return;
    said.current = saved;
    // Said every time: the text has to differ to be announced.
    setAnnouncement((last) => (last === STRINGS.tasks.retitle.done ? `${last}\u00a0` : STRINGS.tasks.retitle.done));
    listRef.current?.querySelector<HTMLElement>('[role="treeitem"][aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
    for (const reread of rereads.current) reread();
  }, [saved]);

  const source: PreviewSource = {
    key: `tasks:${key}`,
    // The previewer asks by the entry's relative path; the document is read by its absolute one.
    read: (path) => window.seh.tasks.readDoc(scope, path === entry?.path ? entry.absolutePath : path),
    onChanged: (listener) => {
      rereads.current.add(listener);
      const stop = window.seh.tasks.onChanged((event) => {
        if (event.scopeKey === key) listener();
      });
      return () => {
        rereads.current.delete(listener);
        stop();
      };
    },
  };

  const unreadyOf = (of: SehTaskDto): boolean => isUnready(of, snapshot.configError !== null, unreadTracker);
  const insertOf = (of: SehTaskDto): RowInsert => taskInsert(snapshot, of, refusedFor);

  // "Insert path into session" (127): what a drag of the row drops.
  function insertRow(what: RowInsert): void {
    if (what.kind === 'file') onInsert?.([what.path]);
    else if (what.kind === 'line') onInsertReference?.(what.text);
  }

  // Changes neither the selection nor the list (127).
  function dragRow(e: DragEvent<HTMLDivElement>, what: RowInsert): void {
    if (!session || what.kind === 'none') return;
    if (what.kind === 'file') e.dataTransfer.setData(FILES_DRAG_TYPE, JSON.stringify([what.path]));
    else e.dataTransfer.setData(LINE_DRAG_TYPE, what.text);
    e.dataTransfer.effectAllowed = 'copy';
    setDragLabel(e.dataTransfer, what.name);
  }

  function insert(of: SehTaskDto): void {
    if (!session || noPrompt(of, unreadTracker, refusedFor) !== null) return;
    if (of.docs.prompt.state === 'file' && of.docs.prompt.absolutePath !== null) {
      onInsert?.([of.docs.prompt.absolutePath]);
      return;
    }
    const line = trackerPromptLine(snapshot, of);
    if (line !== null) onInsertText?.(line);
  }

  function focusRow(id: string): void {
    setFocusId(id);
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
    el?.focus();
    el?.scrollIntoView?.({ block: 'nearest' });
  }

  // 102: a task picked in the palette. Whether it still exists is asked of the files: the held snapshot can be older.
  const [checked, setChecked] = useState<{ reveal: TaskReveal; present: boolean } | null>(null);
  const asked = reveal && reveal.scopeKey === key ? reveal : null;
  useEffect(() => {
    if (asked === null) return;
    let cancelled = false;
    const answer = (present: boolean): void => {
      if (!cancelled) setChecked({ reveal: asked, present });
    };
    const held = snapshot.tasks.some((t) => t.key === asked.taskKey);
    window.seh.tasks.list(target).then(
      (fresh) => {
        if (cancelled) return;
        const present = fresh.state === 'ok' && fresh.tasks.some((t) => t.key === asked.taskKey);
        // Without its project, or with a folder that cannot be read, a task is not known to be gone.
        if (!present && (fresh.state !== 'ok' || fresh.folderErrors.length > 0)) {
          onRevealed?.();
          return;
        }
        if (present && !held) void tasks.refresh();
        answer(present);
      },
      () => answer(held),
    );
    return () => {
      cancelled = true;
    };
    // Once per pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);
  useEffect(() => {
    if (asked === null || checked?.reveal !== asked) return;
    const found = snapshot.tasks.find((t) => t.key === asked.taskKey);
    // The held snapshot does not have it yet: the next one does.
    if (checked.present && found === undefined) return;
    onRevealed?.();
    setItemFor(null);
    setPending(null);
    setOpening((prev) => (prev?.pending ? prev : null));
    if (!checked.present || found === undefined) {
      patch({ selected: asked.taskKey });
      setFocusId(null);
      void tasks.refresh().finally(() => {
        setAnnouncement(STRINGS.tasks.removed);
        focusLater(() => listRef.current?.querySelector<HTMLElement>('[tabindex="0"]') ?? searchRef.current);
      });
      return;
    }
    showTask(found, { focus: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, checked, snapshot]);

  // Landing on a task shows it; landing on a header leaves the document as it is.
  function land(row: TaskRow): void {
    focusRow(row.id);
    if (row.type === 'task') select(row.task);
    else if (row.type === 'item') selectItem(row.item);
  }

  function setOpen(group: string, open: boolean): void {
    if (view.search.trim() !== '') patch({ closedInSearch: { ...view.closedInSearch, [group]: !open } });
    else patch({ opened: { ...view.opened, [group]: open } });
  }

  function openMenuFor(rowKey: string, open: () => void): void {
    setMenuKey(rowKey);
    open();
  }

  const openKeyText = openKeyOf(snapshot, view.search);

  // Down in the search field: the "Open <KEY>" row (101), else the first matching task or Backlog item (120).
  function onSearchDown(): void {
    if (openKeyText !== null) focusRow(OPEN_ROW_ID);
    else if (view.search.trim() !== '') {
      const first = rows.find((r) => r.type === 'task' || r.type === 'item');
      if (first !== undefined) focusRow(first.id);
    }
  }

  // Enter in the search field (101): the key's task, or the "Open <KEY>" row.
  function onSearchEnter(): void {
    if (remote === null) return;
    const text = view.search.trim();
    const held = snapshot.tasks.find((t) => t.key === text || t.tracker?.key === text);
    if (openKeyText !== null) openKey(openKeyText, searchRef.current);
    else if (held) select(held);
  }

  function onSearch(search: string): void {
    // The "Open <KEY>" row went away with its press waiting.
    if (pending?.kind === 'open' && openKeyOf(snapshot, search) !== openKeyText) setPending(null);
    patch(search.trim() === '' ? { search, closedInSearch: {} } : { search });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
    const index = rows.findIndex((r) => r.id === focusable);
    const row = rows[index];
    if (row === undefined) return;
    const to = (next: number): void => {
      e.preventDefault();
      land(rows[Math.min(rows.length - 1, Math.max(0, next))]);
    };
    if (e.key === 'ArrowDown') to(index + 1);
    else if (e.key === 'ArrowUp') to(index - 1);
    else if (e.key === 'Home') to(0);
    else if (e.key === 'End') to(rows.length - 1);
    else if (row.type === 'open') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openKey(row.key, e.target as HTMLElement);
      }
    } else if (row.type === 'group') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(row.group, !row.open);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (!row.open) setOpen(row.group, true);
        else if (rows[index + 1]?.type === 'task' || rows[index + 1]?.type === 'item') land(rows[index + 1]);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (row.open) setOpen(row.group, false);
      }
    } else if (e.key === 'ArrowLeft' && row.group !== null) {
      e.preventDefault();
      focusRow(`group:${row.group}`);
    } else if (session && ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu')) {
      e.preventDefault();
      const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(row.id)}"]`);
      if (el) openMenuFor(row.id, () => menu.openAtElement(el));
    } else if (row.type === 'item') {
      // Enter selects and never inserts (115).
      if (e.key === 'Enter') {
        e.preventDefault();
        selectItem(row.item);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      select(row.task);
      // An unready task has no "Insert prompt" (127).
      if (unreadyOf(row.task)) return;
      // The disabled button says why; the key says it too.
      const reason = session ? noPrompt(row.task, unreadTracker, refusedFor) : null;
      if (reason !== null) toasts.show({ text: reason.text, retry: null });
      else insert(row.task);
    }
  }

  async function refresh(): Promise<void> {
    setRefreshing(true);
    try {
      await tasks.refresh();
      if (remote !== null) await window.seh.tasks.trackerRefresh(target);
    } finally {
      setRefreshing(false);
    }
  }

  const projectNames = seh?.projects.map((p) => p.name).join('\0') ?? '';
  const projects = useMemo(() => projectNames.split('\0'), [projectNames]);
  const shownTaskKey = task?.key;
  // Stable while nothing it reads changes, so the shown text is not rebuilt.
  const resolveEntry = useMemo(
    () =>
      shownTaskKey === undefined
        ? undefined
        : (entry: string): string | null => relatedTask(entry, { tasks: snapshot.tasks, project: shownProject, projects, shown: shownTaskKey })?.label ?? null,
    [snapshot.tasks, shownProject, projects, shownTaskKey],
  );
  const links: FrontMatterLinks | undefined = resolveEntry === undefined ? undefined : { resolve: resolveEntry, follow };

  // The stub's block goes when the tracker's text names the same: focus stays on the entry (121).
  const stubLink = useRef<Element | null>(null);
  useEffect(() => {
    const track = (e: Event): void => {
      stubLink.current = (e.target as Element).closest?.('.tasks-stub a.md-entry') ?? null;
    };
    document.addEventListener('focusin', track);
    document.addEventListener('pointerdown', track);
    return () => {
      document.removeEventListener('focusin', track);
      document.removeEventListener('pointerdown', track);
    };
  }, []);
  useLayoutEffect(() => {
    const held = stubLink.current;
    if (held === null || held.isConnected) return;
    stubLink.current = null;
    if (document.activeElement !== document.body) return;
    const selector = `a.md-entry[data-entry="${CSS.escape(held.getAttribute('data-entry') ?? '')}"]`;
    panelRef.current?.querySelector<HTMLElement>(`.tasks-stub ${selector}, .tasks-doc ${selector}`)?.focus();
  });

  const failures = failureLines(snapshot);
  const menuTask = snapshot.tasks.find((t) => rowId(t.key) === menuKey) ?? null;
  const menuItem = items.find((i) => itemRowId(i) === menuKey) ?? null;
  const menuInsert: RowInsert =
    menuTask !== null ? insertOf(menuTask) : menuItem !== null ? fileInsert(menuItem.absolutePath) : { kind: 'none', reason: STRINGS.tasks.noFileToInsert };
  // A backlog item and an unready task have no prompt to insert.
  const menuPrompt = menuItem === null && (menuTask === null || !unreadyOf(menuTask));
  // With a selector, a project with nothing to list says so by itself, not through a saved search (111).
  const nothingToSearch = selector && (tasks.switching || (snapshot.tasks.length === 0 && items.length === 0));
  const noMatch = !nothingToSearch && view.search.trim() !== '' && !snapshot.tasks.some((t) => matches(t, view.search)) && !items.some((i) => matchesItem(i, view.search));

  // The two tracker actions of a task (122), each where it is available.
  const trackerActions = (of: SehTaskDto): TrackerActions | undefined => {
    const tracker = of.tracker;
    if (tracker === null) return undefined;
    const url = tracker.url;
    const open = url === null ? undefined : () => void window.seh.shell.openExternal(url).catch(() => undefined);
    const updates = remote !== null && canUpdate(of) ? (opener: HTMLElement) => showItem(of, opener) : undefined;
    return open === undefined && updates === undefined ? undefined : { tracker: tracker.name, itemKey: tracker.key, open, update: updates };
  };

  const rereading = task === null ? null : rereadingLine(task, kind, itemFor === task.key);

  const link = (of: SehTaskDto): ReactNode => {
    const tracker = of.tracker;
    if (tracker === null || tracker.url === null) return null;
    const url = tracker.url;
    return (
      <Button type="button" variant="link" compact onPress={() => void window.seh.shell.openExternal(url).catch(() => undefined)}>
        {STRINGS.tasks.openItem(tracker.key)}
      </Button>
    );
  };

  const previewer = (previewKey: string, shownEntry: FileEntryDto, cantRead: (reason: string) => string, frontMatterLinks?: FrontMatterLinks): ReactNode => (
    <FilePreviewer
      key={previewKey}
      scope={scope}
      source={source}
      entry={shownEntry}
      errorView={(message, retry) => (
        <div role="alert" className="files-preview__centered">
          <p>{cantRead(message)}</p>
          <Button type="button" className="compact" onPress={retry}>
            {STRINGS.tasks.retry}
          </Button>
        </div>
      )}
      {...fileNotes.previewProps}
      frontMatterLinks={frontMatterLinks}
    />
  );

  const body = (of: SehTaskDto): ReactNode => {
    if (entry !== null) return previewer(`${of.key}:${kind}`, entry, (message) => STRINGS.tasks.cantReadFile(kind, message), kind === 'spec' ? links : undefined);
    const item = of.docs[kind].state === 'tracker' ? of.tracker : null;
    // What the app reads by itself, else what the user asked for.
    const read = item === null || kind === 'tests' ? null : item.writes[kind] ? item.read : item.item;
    const stub = kind === 'spec' && of.stub !== undefined && namesMore(of.stub, read?.content?.spec ?? '') ? <StubFrontMatter block={of.stub} links={links} /> : null;
    if (unreadTracker && item !== null && kind !== 'tests') {
      return (
        <>
          {stub}
          <div className="tasks-doc__message">
            <p>{STRINGS.tasks.partKept(kind, item.name)}</p>
            {link(of)}
          </div>
        </>
      );
    }
    if (item === null || kind === 'tests' || read === null || remote === null) {
      return (
        <div className="tasks-doc__message">
          <p>{STRINGS.tasks.missing(kind)}</p>
        </div>
      );
    }
    const part: TrackerPart = kind;
    const retry = (opener: HTMLElement | null): void => {
      press({
        returnTo: opener,
        kind: 'show',
        run: () => {
          focusLater(() => panelRef.current?.querySelector<HTMLElement>('.tasks-doc__views [role="tab"][aria-selected="true"]'), true);
          // A failed update of a task opened by key is retried as one, so it ends like one (122).
          const failedUpdate = of.byKey && item.item.failure !== null;
          if (item.writes[part] && !failedUpdate) void window.seh.tasks.trackerRead(target, of.key).catch(() => undefined);
          else update(of);
        },
      });
    };
    const said = (text: string): ReactNode => (
      <div className="tasks-doc__message">
        <p>{text}</p>
        {link(of)}
        <Button type="button" className="compact" onPress={(e) => retry(e.target as HTMLElement)}>
          {STRINGS.tasks.retry}
        </Button>
      </div>
    );
    if (!allowed) {
      return (
        <>
          {stub}
          {said(STRINGS.tasks.notAllowedPart(kind, item.name))}
        </>
      );
    }
    const unread = item.writes[part] ? (
      said(STRINGS.tasks.notReadYet(item.name))
    ) : (
      <div className="tasks-doc__message">
        <p>{STRINGS.tasks.notReadYet(item.name)}</p>
        {link(of)}
      </div>
    );
    return <TrackerPartView key={`${of.key}:${part}`} read={read} tracker={item.name} itemKey={item.key} part={part} unread={unread} onRetry={() => retry(null)} links={part === 'spec' ? links : undefined} above={stub} />;
  };

  const views: SehDocKind[] =
    task !== null && task.docs.tests.state === 'file' ? ['spec', 'prompt', 'log', 'tests'] : ['spec', 'prompt', 'log'];

  const trail = taskTrail(key);
  const onTrail = trail !== null && (arriving.current !== null || (view.item === null && trail.at.project === shownProject && trail.at.key === view.selected));
  const backStep = onTrail ? followable(trail.steps).at(-1) : undefined;
  const backName = backStep === undefined ? null : backStep.project === shownProject || backStep.project === null ? backStep.key : `${backStep.project}/${backStep.key}`;

  const docPane = (
    <div className="tasks-doc">
      {backName === null ? null : (
        <div className="tasks-back">
          <Button type="button" variant="link" compact className="tasks-back__button" aria-label={STRINGS.tasks.backTo(backName)} title={STRINGS.tasks.backTo(backName)} onPress={goBack}>
            <Icon name="back" />
            <span>{backName}</span>
          </Button>
        </div>
      )}
      {opening?.failure && opening.moved !== true && remote !== null ? (
        <div className="tasks-doc__head">
          <strong>{opening.key}</strong>
          <FailureBanner failure={opening.failure} tracker={remote.name} itemKey={opening.key} alert onRetry={() => openKey(opening.key, null)} />
        </div>
      ) : view.item !== null ? (
        tasks.switching ? null : !parkedItem || entry === null ? (
          <p className="tasks-doc__message">{STRINGS.tasks.itemGone}</p>
        ) : (
          <>
            <div className="tasks-doc__head">
              <span className="tasks-doc__name">
                <span className="tasks-doc__title" title={parkedItem.title}>
                  <strong>{parkedItem.title}</strong>
                </span>
                <ChangeTitleButton file={parkedItem.absolutePath} reason={null} onPress={() => onRetitle(parkedItem.absolutePath)} />
              </span>
              <span className="tasks-doc__item-line">
                <span className="tasks-doc__item-path" title={parkedItem.path}>
                  {parkedItem.path}
                </span>
                {parkedItem.date === null ? null : <span className="tasks-doc__item-date">{parkedItem.date}</span>}
              </span>
            </div>
            <ItemActions
              key={`${viewKey}:${parkedItem.absolutePath}`}
              item={parkedItem}
              configUnreadable={snapshot.configError !== null}
              context={context}
              session={session ? { id: scope.id, ended } : null}
              starting={isPlanning(parkedItem)}
              plain={plain !== null}
              seh={seh}
              onRun={(run) => onPlan(snapshot, run)}
              onOpenSession={onOpenSession}
              focusFallback={() => listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')}
            />
            <div className="tasks-doc__panel">{previewer(itemRowId(parkedItem), entry, STRINGS.tasks.cantReadItem)}</div>
          </>
        )
      ) : task === null && nothingToSearch && (tasks.switching || view.missing === null || view.missing !== view.selected) ? null : task === null ? (
        <p className="tasks-doc__message">
          {view.selected !== null ? STRINGS.tasks.removed : snapshot.tasks.length === 0 && items.length > 0 ? STRINGS.tasks.selectItem : STRINGS.tasks.selectTask}
        </p>
      ) : (
        <>
          <div className="tasks-doc__head">
            <span className="tasks-doc__name">
              <span className="tasks-doc__title" title={task.title === null ? task.key : `${task.key} ${task.title}`}>
                <strong>{task.key}</strong> {task.title}
              </span>
              <ChangeTitleButton
                file={task.docs.spec.absolutePath}
                reason={
                  task.docs.spec.state === 'tracker'
                    ? STRINGS.tasks.retitle.keptIn(task.tracker?.name ?? '')
                    : task.docs.spec.absolutePath === null
                      ? STRINGS.tasks.retitle.noSpec
                      : null
                }
                onPress={() => {
                  if (task.docs.spec.absolutePath !== null) onRetitle(task.docs.spec.absolutePath);
                }}
              />
            </span>
            {task.worktree === null ? null : (
              <span className="tasks-doc__branch" title={task.worktree.branch}>
                {STRINGS.tasks.fromWorktree(task.worktree.branch)}
              </span>
            )}
          </div>
          <TaskActions
            key={`${viewKey}:${task.key}`}
            task={task}
            configUnreadable={snapshot.configError !== null}
            seh={seh}
            context={context}
            session={session ? { id: scope.id, ended } : null}
            starting={isStarting(snapshot.root, task.key)}
            plain={plain !== null}
            tasks={snapshot.tasks}
            refusedFor={refusedFor}
            onRun={(run) => onRun(snapshot, run)}
            onInsertPrompt={() => insert(task)}
            tracker={trackerActions(task)}
            onRemove={task.byKey ? () => removeByKey(task) : undefined}
            onOpenSession={onOpenSession}
            onShowLog={() => {
              setItemFor(null);
              patch({ view: 'log' });
              // Said again on a repeated press: the text has to differ to be announced.
              setAnnouncement((said) => (said === STRINGS.tasks.logShown ? `${said}\u00a0` : STRINGS.tasks.logShown));
            }}
            focusFallback={() => (itemFor === task.key ? backRef.current : panelRef.current?.querySelector<HTMLElement>('.tasks-doc__views [role="tab"][aria-selected="true"]'))}
          />
          <p role="status" className={rereading === null ? 'visually-hidden' : 'tasks-reading'}>
            {rereading}
          </p>
          {itemFor === task.key && task.tracker !== null && remote !== null ? (
            <TrackerItemView
              item={task.tracker}
              view={view.view}
              onView={(next) => patch({ view: next })}
              link={link(task)}
              links={links}
              backRef={backRef}
              onBack={() => {
                setItemFor(null);
                // The half that was used: the chevron of the split button, else the single button.
                focusLater(() => panelRef.current?.querySelector<HTMLElement>('.tasks-tracker-button .split-button__more, button.tasks-tracker-button'));
              }}
              onRetry={() => {
                focusLater(() => backRef.current, true);
                update(task);
              }}
            />
          ) : (
          <Tabs
            label={STRINGS.tasks.viewSwitch}
            items={views.map((id) => ({ id, label: STRINGS.tasks.views[id] }))}
            selectedId={kind}
            onSelectionChange={(id) => patch({ view: id as SehDocKind })}
            rootClassName="tasks-doc__views"
          >
            <TabPanelBox id={kind} className="tasks-doc__panel">
              {body(task)}
            </TabPanelBox>
          </Tabs>
          )}
        </>
      )}
    </div>
  );

  const sortText = STRINGS.tasks.sort;
  const directions = sort.by === 'name' ? sortText.name : sortText.date;
  function resort(next: SortChoice): void {
    resorted.current = true;
    onSort(next);
    setAnnouncement(sortText.said(sortText.criteria[next.by], (next.by === 'name' ? sortText.name : sortText.date)[next.dir].said));
  }
  const sortLabel = sortText.button(sortText.criteria[sort.by], directions[sort.dir].said);
  const sortItems = [
    ...SORT_KEYS.map((by) => ({
      key: `by:${by}`,
      label: sortText.criteria[by],
      group: sortText.by,
      checked: by === sort.by,
      onSelect: () => resort({ by, dir: by === sort.by ? sort.dir : startDirection(by) }),
    })),
    ...(sort.by === 'name' ? (['asc', 'desc'] as const) : (['desc', 'asc'] as const)).map((dir, i) => ({
      key: `dir:${dir}`,
      label: directions[dir].item,
      group: sortText.direction,
      separatorBefore: i === 0,
      checked: dir === sort.dir,
      onSelect: () => resort({ by: sort.by, dir }),
    })),
  ];

  const list = (
    <div className="files-panel__tree tasks-column">
      {selector ? (
        <div className="tasks-project">
          <span className="tasks-project__label" aria-hidden="true">
            {STRINGS.tasks.sehProject}
          </span>
          <Select
            id={`tasks-project-${key}`}
            label={STRINGS.tasks.sehProject}
            hideLabel
            className="tasks-project__control"
            selectedKey={seh.project}
            triggerTitle={projectTitle(seh)}
            wrapOptions
            options={seh.projects.map((p) => {
              const facts = projectFacts(p);
              const mark = STRINGS.tasks.sehNoRepo;
              return {
                id: p.name,
                label: p.name,
                ...(facts.length === 0 ? {} : { detail: { text: facts.join(' · '), spoken: facts.join(', ') } }),
                // The closed select leaves the count out, so the mark is never cut (123).
                ...(p.noRepo ? { closedDetail: { text: mark, spoken: mark }, detailKept: true } : {}),
              };
            })}
            onSelectionChange={(name) => {
              if (name === seh.project) return;
              arriving.current = null;
              chosen.current = name;
              setAnnouncement('');
              tasks.choose(name);
            }}
          />
        </div>
      ) : null}
      {named === null ? null : (
        <div className="tasks-named">
          <p>{STRINGS.tasks.sessionWorksOn(namedName as string)}</p>
          <Button type="button" compact onPress={() => showNamed(named)}>
            {STRINGS.tasks.showProject(named.project)}
          </Button>
        </div>
      )}
      <ListSearch
        id={`tasks-search-${key}`}
        label={STRINGS.tasks.search}
        value={view.search}
        inputRef={searchRef}
        onChange={onSearch}
        onArrowDown={onSearchDown}
        onEnter={onSearchEnter}
       
      >
        <Button
          ref={refreshRef}
          type="button"
          iconOnly
          aria-label={STRINGS.tasks.refresh}
          title={STRINGS.tasks.refresh}
          className="icon-button compact"
          isDisabled={refreshing}
          aria-busy={refreshing}
          onPress={() => void refresh()}
        >
          <Icon name="refresh" />
        </Button>
        <Button
          type="button"
          iconOnly
          aria-label={sortLabel}
          title={sortLabel}
          className="icon-button compact"
          aria-haspopup="menu"
          aria-expanded={sortMenu.isOpen}
          onPress={(e) => sortMenu.toggleFrom(e.target as HTMLElement)}
        >
          <Icon name="sort" />
        </Button>
        {remote !== null && allowed ? (
          <Button
            type="button"
            iconOnly
            aria-label={STRINGS.tasks.trackerReading}
            title={STRINGS.tasks.trackerReading}
            className="icon-button compact"
            aria-haspopup="menu"
            aria-expanded={withdrawMenu.isOpen}
            onPress={(e) => withdrawMenu.toggleFrom(e.target as HTMLElement)}
          >
            <Icon name="link" />
          </Button>
        ) : null}
      </ListSearch>
      {plain === null || snapshot.configError !== null ? null : <PlainNotice plain={plain} seh={plainProject(seh)} />}
      {snapshot.sehSkew === null ? null : <p className="tasks-seh-version">{sehLine(snapshot.sehSkew)}</p>}
      {remote !== null && !allowed && (remote.always || pending !== null) ? (
        <div ref={bannerRef} className={remote.seh === undefined ? 'tasks-consent' : 'tasks-consent tasks-consent--seh'}>
          <Banner className="tasks-tracker__banner">
            {remote.seh === undefined ? (
              <p>
                {remote.consent === 'changed' ? STRINGS.tasks.consentChanged : STRINGS.tasks.consent(remote.name)} {STRINGS.tasks.consentRuns} <code>{remote.command}</code> {STRINGS.tasks.consentIn(remote.directory)}
              </p>
            ) : (
              // One question, whatever made it necessary, with the server and the projects it is about (114).
              <>
                <p id={`${consentId}-question`}>{STRINGS.tasks.consent(remote.name)}</p>
                <p id={`${consentId}-server`}>{STRINGS.tasks.consentServer(remote.seh.server)}</p>
                {covered === null ? null : <CoveredNames id={`${consentId}-names`} text={STRINGS.tasks.coveredNames(covered)} />}
                <p>
                  {STRINGS.tasks.consentRuns} <code>{remote.command}</code> {STRINGS.tasks.consentIn(remote.directory)}
                </p>
              </>
            )}
            <Button
              type="button"
              className="compact"
              ref={allowRef}
              aria-describedby={remote.seh === undefined ? undefined : [`${consentId}-question`, `${consentId}-server`, ...(covered === null ? [] : [`${consentId}-names`])].join(' ')}
              onPress={() => void allow()}
            >
              {STRINGS.tasks.allow}
            </Button>
            {remote.always ? null : (
              <Button type="button" className="compact" onPress={notNow}>
                {STRINGS.tasks.notNow}
              </Button>
            )}
          </Banner>
        </div>
      ) : null}
      {failures.length === 0 && !(remote !== null && opening?.failure && opening.moved) ? null : (
        <Banner tone="error" role={opening?.failure && opening.moved ? 'alert' : 'status'} className="tasks-tracker__banner">
          {opening?.failure && opening.moved && remote !== null ? <p>{failureText(opening.failure, remote.name, opening.key)}</p> : null}
          {failures.map((failure) => (
            <p key={failure.id}>
              {failure.text}
              {failure.line === null ? null : <code className="tasks-tracker__line"> {failure.line}</code>}
            </p>
          ))}
          <Button
            type="button"
            className="compact"
            onPress={() => {
              focusLater(() => searchRef.current, true);
              if (opening?.failure && opening.moved) openKey(opening.key, null);
              void window.seh.tasks.trackerRefresh(target).catch(() => undefined);
            }}
          >
            {STRINGS.tasks.retry}
          </Button>
        </Banner>
      )}
      <span role="status" className="visually-hidden">
        {announcement}
      </span>
      <ProblemBanner lines={problemLines(snapshot, tasks.error)} onRetry={() => void refresh()} />
      {tasks.switching && tasks.error === null ? (
        <p role="status" className="files-panel__notice">
          {STRINGS.tasks.loading}
        </p>
      ) : null}
      {selector && !tasks.switching && !snapshot.unreadable && snapshot.tasks.length === 0 && items.length === 0 ? (
        <p role="status" className="files-panel__notice">
          {STRINGS.tasks.sehEmptyProject(seh.taskDir)}
        </p>
      ) : null}
      {noMatch ? (
        <p role="status" className="files-panel__notice">
          {items.length > 0 ? STRINGS.tasks.noMatchWithItems : STRINGS.tasks.noMatch}
        </p>
      ) : null}
      <div
        ref={listRef}
        role="tree"
        aria-label={STRINGS.tasks.listLabel}
        className="files-tree tasks-list"
        onKeyDown={onKeyDown}
        onScroll={(e) => {
          // A list emptied by a switch must not overwrite the next project's place.
          if (!tasks.switching) setTasksViewState(viewKey, { scroll: e.currentTarget.scrollTop });
        }}
      >
        {rows.map((row) => {
          const tabIndex = row.id === focusable ? 0 : -1;
          if (row.type === 'open') {
            const busy = opening?.pending === true && opening.key === row.key;
            return (
              <div
                key={row.id}
                role="treeitem"
                data-row={row.id}
                aria-level={1}
                aria-disabled={busy}
                tabIndex={tabIndex}
                className="files-row tasks-row tasks-row--open"
                onFocus={() => setFocusId(row.id)}
                onClick={(e) => openKey(row.key, e.currentTarget)}
              >
                <span className="files-row__name">{busy ? STRINGS.tasks.openingKey(row.key) : STRINGS.tasks.openKey(row.key, remote?.name ?? '')}</span>
              </div>
            );
          }
          if (row.type === 'group') {
            return (
              <div
                key={row.id}
                role="treeitem"
                data-row={row.id}
                aria-level={1}
                aria-expanded={row.open}
                tabIndex={tabIndex}
                className="files-row tasks-row--group"
                onFocus={() => setFocusId(row.id)}
                onClick={() => {
                  setFocusId(row.id);
                  setOpen(row.group, !row.open);
                }}
              >
                <span className="files-row__chevron" aria-hidden="true">
                  <Icon name={row.open ? 'chevron-down' : 'chevron-right'} />
                </span>
                <span className="files-row__name">{row.label}</span>
                <span className="chip">{row.count}</span>
              </div>
            );
          }
          if (row.type === 'item') {
            const selected = row.item.absolutePath === view.item?.absolutePath;
            return (
              <div
                key={row.id}
                role="treeitem"
                data-row={row.id}
                aria-level={2}
                aria-selected={selected}
                tabIndex={tabIndex}
                title={row.item.path}
                className={['files-row', 'tasks-row', 'tasks-row--wrap', selected ? 'is-selected' : null].filter(Boolean).join(' ')}
                onFocus={() => setFocusId(row.id)}
                onClick={() => {
                  setFocusId(row.id);
                  selectItem(row.item);
                }}
                draggable={session}
                onDragStart={(e) => dragRow(e, fileInsert(row.item.absolutePath))}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (!session) return;
                  const el = e.currentTarget;
                  const { clientX, clientY } = e;
                  openMenuFor(row.id, () => menu.openAtPoint(clientX, clientY, el));
                }}
              >
                <RowName name={row.item.title} />
                {itemChips(row.item, context.context?.itemSessions?.filter((s) => s.item === row.item.realPath).length).map((chip, i) => (
                  <RowChip key={i} text={chip} />
                ))}
              </div>
            );
          }
          const chips = rowChips(row.task, context.context?.sessions.filter((s) => s.taskKey === row.task.key || s.taskKey === row.task.tracker?.key).length, unreadyOf(row.task));
          const dragged = insertOf(row.task);
          const selected = row.task.key === view.selected;
          return (
            <div
              key={row.id}
              role="treeitem"
              data-row={row.id}
              aria-level={row.group === null ? 1 : 2}
              aria-selected={selected}
              tabIndex={tabIndex}
              title={taskFile(row.task) ?? undefined}
              className={['files-row', 'tasks-row', 'tasks-row--wrap', selected ? 'is-selected' : null].filter(Boolean).join(' ')}
              onFocus={() => setFocusId(row.id)}
              onClick={() => {
                setFocusId(row.id);
                select(row.task);
              }}
              draggable={session && dragged.kind !== 'none'}
              onDragStart={(e) => dragRow(e, dragged)}
              onContextMenu={(e) => {
                if (!session) return;
                e.preventDefault();
                const el = e.currentTarget;
                const { clientX, clientY } = e;
                openMenuFor(row.id, () => menu.openAtPoint(clientX, clientY, el));
              }}
            >
              <RowName number={taskNumber(row.task)} name={taskName(row.task)} />
              {chips.map((chip) => (
                <RowChip key={chip} text={chip} />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className={['files-panel', 'tasks-panel', rows.length === 0 ? (selector ? 'tasks-panel--empty' : 'tasks-panel--no-rows') : null].filter(Boolean).join(' ')}
      ref={panelRef}
    >
      <FilesSplit preview={docPane} tree={list} documentKey={`${view.item?.absolutePath ?? ''}|${view.selected ?? ''}|${view.item !== null ? '' : itemFor !== null && itemFor === task?.key ? `item:${view.view}` : kind}`} />
      {session ? (
        <Menu
          menu={menu}
          label={STRINGS.tasks.region(name)}
          items={[
            ...(menuPrompt
              ? [
                  {
                    key: 'insert',
                    menuKey: 'I' as const,
                    label: STRINGS.tasks.insert,
                    disabled: menuTask === null || noPrompt(menuTask, unreadTracker, refusedFor) !== null,
                    hint: menuTask === null ? undefined : noPrompt(menuTask, unreadTracker, refusedFor)?.text,
                    onSelect: () => {
                      if (menuTask !== null) insert(menuTask);
                    },
                  },
                ]
              : []),
            {
              key: 'path',
              // I is "Insert prompt" here; P in every row of this list (127).
              menuKey: 'P',
              label: STRINGS.files.insert,
              detail: menuInsert.kind === 'none' ? undefined : menuInsert.name,
              // With nothing to insert it stays focusable and says why.
              disabled: menuInsert.kind === 'none',
              softDisabled: menuInsert.kind === 'none',
              hint: menuInsert.kind === 'none' ? menuInsert.reason : undefined,
              onSelect: () => insertRow(menuInsert),
            },
          ]}
        />
      ) : null}
      <Menu menu={sortMenu} label={sortText.menu} items={sortItems} />
      {remote === null ? null : (
        <Menu
          menu={withdrawMenu}
          label={STRINGS.tasks.trackerReading}
          header={covered === null ? undefined : <CoveredNames id={`${consentId}-read-for`} text={STRINGS.tasks.readForNames(covered)} menu />}
          items={[{ key: 'stop', label: STRINGS.tasks.stopReading(remote.name), onSelect: stopReading, ...(covered === null ? {} : { describedBy: `${consentId}-read-for` }) }]}
        />
      )}
      {fileNotes.footer}
    </div>
  );
}
