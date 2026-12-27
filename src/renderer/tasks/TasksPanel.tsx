import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { FileEntryDto, ShellScopeDto } from '../../shared/api';
import { isArtifactRef, type NoteRef } from '../../shared/reviewNotes';
import { shellScopeKey } from '../../shared/shellScope';
import type { SehDocKind, SehPlain, SehSnapshotDto, SehTaskDto, SehTaskSessionDto, SehTrackerFailure } from '../../shared/sehTasks';
import { FilePreviewer, type PreviewSource } from '../files/FilePreviewer';
import { FilesSplit } from '../files/FilesSplit';
import type { SourceState } from '../files/filesStale';
import { useFileNotes } from '../notes/useFileNotes';
import type { ReviewNotesApi } from '../notes/useReviewNotes';
import { reasonOf } from '../projects/reasonOf';
import { useToasts } from '../ui/Toasts';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { SearchField } from '../ui/Forms';
import { Icon } from '../ui/Icon';
import { Menu, useMenu } from '../ui/Menu';
import { TabPanelBox, Tabs } from '../ui/Tabs';
import { TaskActions, type TaskRun } from './TaskActions';
import { matches, OPEN_ROW_ID, openKeyOf, rowChips, rowId, shownView, taskGroup, taskRows, type TaskRow } from './tasksModel';
import { canShowItem, failureLines, failureText, trackerPromptLine, type TrackerPart } from './trackerModel';
import { FailureBanner, TrackerItemView, TrackerPartView } from './TrackerParts';
import { PlainNotice, useKeptInPanel } from './PlainNotice';
import { hasPrompt, noPrompt } from './taskRules';
import { setTasksViewState, tasksViewState, type TasksViewState } from './viewState';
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
  onOpenSession(session: SehTaskSessionDto): void;
  // Inserts absolute paths into the harness input; present only in session mode.
  onInsert?(absolutePaths: string[]): void;
  notes?: ReviewNotesApi;
  inputStatus?: string;
  onInsertText?(text: string): void;
  // A note about something that is not a shown task document: the owner opens it where it belongs.
  onJumpElsewhere?(ref: NoteRef): void;
}

export function TasksPanel(props: PanelProps) {
  const { snapshot, error, refresh } = props.tasks;
  useKeptInPanel(snapshot?.state === 'ok' ? (snapshot.plain?.reason ?? 'seh') : null);
  // A picked task that is gone is said in the body, also when it was the last one (102).
  const picked = useRef<{ scopeKey: string; taskKey: string } | null>(null);
  const scopeKey = shellScopeKey(props.scope);
  if (props.reveal?.scopeKey === scopeKey) picked.current = props.reveal;
  else {
    const selected = tasksViewState(scopeKey).selected;
    // Another task was taken up: the empty list is the empty state again.
    if (snapshot?.state === 'ok' && selected !== picked.current?.taskKey && snapshot.tasks.some((t) => t.key === selected)) picked.current = null;
  }
  if (snapshot === null || snapshot.state === 'none') {
    return error === null ? (
      <div className="tasks-panel tasks-panel__state" role="status">
        {STRINGS.tasks.loading}
      </div>
    ) : (
      <State text={error} action={STRINGS.tasks.retry} onAction={() => void refresh()} alert />
    );
  }
  if (snapshot.unreadable) {
    const reason = snapshot.folderErrors.map((e) => STRINGS.tasks.folderError(e.path, e.reason)).join(' ');
    return <State text={reason} action={STRINGS.tasks.retry} onAction={() => void refresh()} alert />;
  }
  if (snapshot.tasks.length === 0 && snapshot.folderErrors.length === 0 && snapshot.configError === null && picked.current?.scopeKey !== scopeKey) {
    const plain = snapshot.plain === undefined ? null : <PlainNotice plain={snapshot.plain} />;
    return <State text={STRINGS.tasks.empty} plain={plain} note={sehLine(snapshot.sehSkew)} action={STRINGS.tasks.refreshShort} onAction={() => void refresh()} />;
  }
  return <TasksBody key={shellScopeKey(props.scope)} {...props} snapshot={snapshot} />;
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

function TasksBody({
  scope,
  name,
  mode,
  tasks,
  context,
  ended = false,
  isStarting,
  onRun,
  onOpenSession,
  snapshot,
  onInsert,
  notes,
  inputStatus,
  onInsertText,
  onJumpElsewhere,
  reveal,
  onRevealed,
}: PanelProps & { snapshot: Snapshot }) {
  const key = shellScopeKey({ kind: scope.kind, id: scope.id });
  const session = mode === 'session';
  const [view, setView] = useState<TasksViewState>(() => tasksViewState(key));
  const patch = (next: Partial<TasksViewState>): void => {
    setTasksViewState(key, next);
    setView((prev) => ({ ...prev, ...next }));
  };
  const [focusId, setFocusId] = useState<string | null>(view.selected === null ? null : rowId(view.selected));
  const [refreshing, setRefreshing] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const menu = useMenu();
  const toasts = useToasts();
  const [menuKey, setMenuKey] = useState<string | null>(null);

  const rows = taskRows(snapshot, view.search, view.opened, view.closedInSearch);
  const focusable =
    rows.find((r) => r.id === focusId)?.id ??
    rows.find((r) => r.type === 'task' && r.task.key === view.selected)?.id ??
    rows[0]?.id ??
    null;

  const task = view.selected === null ? null : (snapshot.tasks.find((t) => t.key === view.selected) ?? null);
  const kind: SehDocKind = task === null ? 'spec' : shownView(view.view, task);
  const remote = snapshot.tracker;
  const plain: SehPlain | null = snapshot.plain ?? null;
  const allowed = remote?.consent === 'allowed';
  // 101: the press waiting for consent, the tracker view shown in place of local files, and "Open <KEY>".
  const [pending, setPending] = useState<Pending | null>(null);
  const [itemFor, setItemFor] = useState<{ key: string; label: string } | null>(null);
  const [opening, setOpening] = useState<Opening | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const allowRef = useRef<HTMLButtonElement | null>(null);
  const backRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const refreshRef = useRef<HTMLButtonElement | null>(null);
  const withdrawMenu = useMenu();
  // Where focus goes once the target is there: a row just listed, or a control that replaces the pressed one.
  const focusNext = useRef<(() => boolean) | null>(null);
  // Asking for a focus renders once, so it is tried even when nothing else changes.
  const [, setFocusAsked] = useState(0);
  // A selection the app made itself needs no read.
  const skipRead = useRef<string | null>(null);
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

  useEffect(() => {
    if (!hasTracker) return;
    const open: ShellScopeDto = { kind: scope.kind, id: scope.id };
    void window.seh.tasks.trackerRefresh(open).catch(() => undefined);
    return () => void window.seh.tasks.trackerClose(open).catch(() => undefined);
  }, [scope.kind, scope.id, hasTracker]);
  useEffect(() => {
    if (!allowed || view.selected === null) return;
    if (skipRead.current === view.selected) {
      skipRead.current = null;
      return;
    }
    void window.seh.tasks.trackerRead({ kind: scope.kind, id: scope.id }, view.selected).catch(() => undefined);
  }, [scope.kind, scope.id, view.selected, allowed]);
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
  const entry: FileEntryDto | null =
    doc !== null && doc.state === 'file' && doc.path !== null && doc.absolutePath !== null
      ? { name: doc.path.slice(doc.path.lastIndexOf('/') + 1), path: doc.path, absolutePath: doc.absolutePath, kind: 'file', ignored: false }
      : null;

  // A change on disk can move the focused row to another group: focus stays on it.
  // Tracked from events: a removed row leaves focus on the body without any of them.
  const hadFocus = useRef(false);
  useEffect(() => {
    const track = (e: Event): void => {
      hadFocus.current = listRef.current?.contains(e.target as Node) ?? false;
    };
    document.addEventListener('focusin', track);
    document.addEventListener('pointerdown', track);
    return () => {
      document.removeEventListener('focusin', track);
      document.removeEventListener('pointerdown', track);
    };
  }, []);
  useLayoutEffect(() => {
    if (!hadFocus.current || document.activeElement !== document.body) return;
    (listRef.current?.querySelector<HTMLElement>('[tabindex="0"]') ?? searchRef.current)?.focus();
  });
  useLayoutEffect(() => {
    if (listRef.current !== null) listRef.current.scrollTop = view.scroll;
    // Restored once, when the view mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function select(next: SehTaskDto): void {
    if (next.key !== view.selected) {
      setItemFor(null);
      setPending(null);
      setOpening((prev) => (prev?.pending ? prev : null));
    }
    patch({ selected: next.key });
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
    toasts.show({ text: STRINGS.tasks.readingOff(name) });
    refreshRef.current?.focus();
  }

  function showItem(of: SehTaskDto, label: string, opener: HTMLElement): void {
    press({
      returnTo: opener,
      kind: 'show',
      run: () => {
        if (!of.byKey) {
          setItemFor({ key: of.key, label });
          focusLater(() => backRef.current);
        }
        void window.seh.tasks.trackerShow(target, of.key, label).catch(() => undefined);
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
        setOpening({ key, pending: true, failure: null, from });
        void window.seh.tasks.trackerOpenKey(target, key, label).then(
          async (result) => {
            await tasks.refresh();
            openPending.current = false;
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
      if (docOfPath(absolutePath) !== null) preview = await window.seh.tasks.readDoc(scope, absolutePath);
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

  const fileNotes = useFileNotes({
    session,
    notes,
    inputStatus,
    onInsertText,
    shownPath: entry?.absolutePath ?? null,
    panelRef,
    loadSource,
    jumpTo,
  });

  // A note on a task document opens that task and view; any other note opens where it does from Artifacts.
  function jumpTo(ref: NoteRef): void {
    const found = isArtifactRef(ref) ? null : docOfPath(ref.absolutePath);
    if (found === null) {
      onJumpElsewhere?.(ref);
      return;
    }
    patch({ selected: found.task.key, view: found.kind });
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

  const source: PreviewSource = {
    key: `tasks:${key}`,
    // The previewer asks by the entry's relative path; the document is read by its absolute one.
    read: (path) => window.seh.tasks.readDoc(scope, path === entry?.path ? entry.absolutePath : path),
    onChanged: (listener) =>
      window.seh.tasks.onChanged((event) => {
        if (event.scopeKey === key) listener();
      }),
  };

  function insert(of: SehTaskDto): void {
    if (!session || !hasPrompt(of, plain !== null)) return;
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
    const group = taskGroup(found);
    const search = matches(found, view.search) ? view.search : '';
    patch({
      selected: found.key,
      search,
      closedInSearch: search.trim() === '' ? {} : { ...view.closedInSearch, [group]: false },
      opened: { ...view.opened, [group]: true },
    });
    setFocusId(rowId(found.key));
    focusLater(() => {
      const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(rowId(found.key))}"]`);
      el?.scrollIntoView?.({ block: 'nearest' });
      return el;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, checked, snapshot]);

  // Landing on a task shows it; landing on a header leaves the document as it is.
  function land(row: TaskRow): void {
    focusRow(row.id);
    if (row.type === 'task') select(row.task);
  }

  function setOpen(group: string, open: boolean): void {
    if (view.search.trim() !== '') patch({ closedInSearch: { ...view.closedInSearch, [group]: !open } });
    else patch({ opened: { ...view.opened, [group]: open } });
  }

  function openMenuFor(of: SehTaskDto, open: () => void): void {
    setMenuKey(of.key);
    open();
  }

  const openKeyText = openKeyOf(snapshot, view.search);

  // Enter and Down in the search field (101): the key's task, or the "Open <KEY>" row.
  function onSearchKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (e.key === 'ArrowDown' && openKeyText !== null) {
      e.preventDefault();
      focusRow(OPEN_ROW_ID);
    } else if (e.key === 'Enter' && remote !== null) {
      const text = view.search.trim();
      const held = snapshot.tasks.find((t) => t.key === text || t.tracker?.key === text);
      if (openKeyText !== null) openKey(openKeyText, searchRef.current);
      else if (held) select(held);
    }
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
        else if (rows[index + 1]?.type === 'task') land(rows[index + 1]);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (row.open) setOpen(row.group, false);
      }
    } else if (e.key === 'ArrowLeft' && row.group !== null) {
      e.preventDefault();
      focusRow(`group:${row.group}`);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      select(row.task);
      // The disabled button says why; the key says it too.
      const reason = session ? noPrompt(row.task, plain !== null) : null;
      if (reason !== null) toasts.show({ text: reason.text, retry: null });
      else insert(row.task);
    } else if (session && ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu')) {
      e.preventDefault();
      const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(row.id)}"]`);
      if (el) openMenuFor(row.task, () => menu.openAtElement(el));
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

  const failures = failureLines(snapshot);
  const menuTask = snapshot.tasks.find((t) => t.key === menuKey) ?? null;
  const noMatch = view.search.trim() !== '' && !snapshot.tasks.some((t) => matches(t, view.search));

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

  const body = (of: SehTaskDto): ReactNode => {
    if (entry !== null) {
      return (
        <FilePreviewer
          key={`${of.key}:${kind}`}
          scope={scope}
          source={source}
          entry={entry}
          errorView={(message, retry) => (
            <div role="alert" className="files-preview__centered">
              <p>{STRINGS.tasks.cantReadFile(kind, message)}</p>
              <Button type="button" className="compact" onPress={retry}>
                {STRINGS.tasks.retry}
              </Button>
            </div>
          )}
          {...fileNotes.previewProps}
        />
      );
    }
    const item = of.docs[kind].state === 'tracker' ? of.tracker : null;
    if (plain !== null && item !== null && kind !== 'tests') {
      return (
        <div className="tasks-doc__message">
          <p>{STRINGS.tasks.partKept(kind, item.name)}</p>
          {link(of)}
        </div>
      );
    }
    if (item === null || kind === 'tests' || remote === null) {
      return (
        <div className="tasks-doc__message">
          <p>{STRINGS.tasks.missing(kind)}</p>
        </div>
      );
    }
    const part: TrackerPart = kind;
    // What the app reads by itself, else what the user asked for.
    const read = item.writes[part] ? item.read : item.item;
    const retry = (opener: HTMLElement | null): void => {
      press({
        returnTo: opener,
        kind: 'show',
        run: () => {
          focusLater(() => panelRef.current?.querySelector<HTMLElement>('.tasks-doc__views [role="tab"][aria-selected="true"]'), true);
          if (item.writes[part]) void window.seh.tasks.trackerRead(target, of.key).catch(() => undefined);
          else void window.seh.tasks.trackerShow(target, of.key, STRINGS.tasks.showItem(item.name)).catch(() => undefined);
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
    if (!allowed) return said(STRINGS.tasks.notAllowedPart(kind, item.name));
    const unread = item.writes[part] ? (
      said(STRINGS.tasks.notReadYet(item.name))
    ) : (
      <div className="tasks-doc__message">
        <p>{STRINGS.tasks.notReadYet(item.name)}</p>
        {link(of)}
      </div>
    );
    return <TrackerPartView key={`${of.key}:${part}`} read={read} tracker={item.name} itemKey={item.key} part={part} unread={unread} onRetry={() => retry(null)} />;
  };

  const views: SehDocKind[] =
    task !== null && task.docs.tests.state === 'file' ? ['spec', 'prompt', 'log', 'tests'] : ['spec', 'prompt', 'log'];

  const docPane = (
    <div className="tasks-doc">
      {opening?.failure && opening.moved !== true && remote !== null ? (
        <div className="tasks-doc__head">
          <strong>{opening.key}</strong>
          <FailureBanner failure={opening.failure} tracker={remote.name} itemKey={opening.key} alert onRetry={() => openKey(opening.key, null)} />
        </div>
      ) : task === null ? (
        <p className="tasks-doc__message">{view.selected === null ? STRINGS.tasks.selectTask : STRINGS.tasks.removed}</p>
      ) : (
        <>
          <div className="tasks-doc__head">
            <span className="tasks-doc__title" title={task.title === null ? task.key : `${task.key} ${task.title}`}>
              <strong>{task.key}</strong> {task.title}
            </span>
            {task.worktree === null ? null : (
              <span className="tasks-doc__branch" title={task.worktree.branch}>
                {STRINGS.tasks.fromWorktree(task.worktree.branch)}
              </span>
            )}
            {link(task)}
          </div>
          <TaskActions
            key={task.key}
            task={task}
            configUnreadable={snapshot.configError !== null}
            context={context}
            session={session ? { id: scope.id, ended } : null}
            starting={isStarting(snapshot.root, task.key)}
            plain={plain !== null}
            tasks={snapshot.tasks}
            onRun={(run) => onRun(snapshot, run)}
            onInsertPrompt={() => insert(task)}
            onShowItem={remote === null || !canShowItem(task) ? undefined : { label: STRINGS.tasks.showItem(remote.name), run: (opener) => showItem(task, STRINGS.tasks.showItem(remote.name), opener) }}
            onRemove={task.byKey ? () => removeByKey(task) : undefined}
            onOpenSession={onOpenSession}
            onShowLog={() => {
              setItemFor(null);
              patch({ view: 'log' });
              // Said again on a repeated press: the text has to differ to be announced.
              setAnnouncement((said) => (said === STRINGS.tasks.logShown ? `${said}\u00a0` : STRINGS.tasks.logShown));
            }}
            focusFallback={() => (itemFor?.key === task.key ? backRef.current : panelRef.current?.querySelector<HTMLElement>('.tasks-doc__views [role="tab"][aria-selected="true"]'))}
          />
          {itemFor?.key === task.key && task.tracker !== null && remote !== null ? (
            <TrackerItemView
              item={task.tracker}
              view={view.view}
              onView={(next) => patch({ view: next })}
              link={link(task)}
              backRef={backRef}
              onBack={() => {
                setItemFor(null);
                focusLater(() => panelRef.current?.querySelector<HTMLElement>('[data-action="show-item"]'));
              }}
              onRetry={() => {
                focusLater(() => backRef.current, true);
                void window.seh.tasks.trackerShow(target, task.key, itemFor.label).catch(() => undefined);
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

  const list = (
    <div className="files-panel__tree">
      <div className="tasks-toolbar">
        <div className="tasks-toolbar__search" onKeyDownCapture={onSearchKey}>
          <SearchField
            id={`tasks-search-${key}`}
            label={STRINGS.tasks.search}
            placeholder={STRINGS.tasks.search}
            value={view.search}
            inputRef={searchRef}
            onChange={onSearch}
          />
        </div>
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
      </div>
      {plain === null || snapshot.configError !== null ? null : <PlainNotice plain={plain} />}
      {snapshot.sehSkew === null ? null : <p className="tasks-seh-version">{sehLine(snapshot.sehSkew)}</p>}
      {remote !== null && !allowed && (remote.always || pending !== null) ? (
        <Banner className="tasks-tracker__banner">
          <p>
            {remote.consent === 'changed' ? STRINGS.tasks.consentChanged : STRINGS.tasks.consent(remote.name)} {STRINGS.tasks.consentRuns} <code>{remote.command}</code> {STRINGS.tasks.consentIn(remote.directory)}
          </p>
          <Button type="button" className="compact" ref={allowRef} onPress={() => void allow()}>
            {STRINGS.tasks.allow}
          </Button>
          {remote.always ? null : (
            <Button type="button" className="compact" onPress={notNow}>
              {STRINGS.tasks.notNow}
            </Button>
          )}
        </Banner>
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
      {snapshot.configError === null ? null : (
        <Banner tone="error" role="alert">
          {STRINGS.tasks.cantReadConfig(snapshot.configError)}{' '}
          <Button type="button" className="compact" onPress={() => void refresh()}>
            {STRINGS.tasks.retry}
          </Button>
        </Banner>
      )}
      {snapshot.folderErrors.map((folder) => (
        <Banner key={folder.path} tone="error" role="alert">
          {STRINGS.tasks.folderError(folder.path, folder.reason)}{' '}
          <Button type="button" className="compact" onPress={() => void refresh()}>
            {STRINGS.tasks.retry}
          </Button>
        </Banner>
      ))}
      {noMatch ? (
        <p role="status" className="files-panel__notice">
          {STRINGS.tasks.noMatch}
        </p>
      ) : null}
      <div
        ref={listRef}
        role="tree"
        aria-label={STRINGS.tasks.listLabel}
        className="files-tree tasks-list"
        onKeyDown={onKeyDown}
        onScroll={(e) => setTasksViewState(key, { scroll: e.currentTarget.scrollTop })}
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
          const chips = rowChips(row.task, context.context?.sessions.filter((s) => s.taskKey === row.task.key || s.taskKey === row.task.tracker?.key).length);
          const selected = row.task.key === view.selected;
          const label = row.task.title === null ? row.task.key : `${row.task.key} ${row.task.title}`;
          return (
            <div
              key={row.id}
              role="treeitem"
              data-row={row.id}
              aria-level={row.group === null ? 1 : 2}
              aria-selected={selected}
              tabIndex={tabIndex}
              title={label}
              className={['files-row', 'tasks-row', selected ? 'is-selected' : null].filter(Boolean).join(' ')}
              onFocus={() => setFocusId(row.id)}
              onClick={() => {
                setFocusId(row.id);
                select(row.task);
              }}
              onContextMenu={(e) => {
                if (!session) return;
                e.preventDefault();
                const el = e.currentTarget;
                const { clientX, clientY } = e;
                openMenuFor(row.task, () => menu.openAtPoint(clientX, clientY, el));
              }}
            >
              <span className="files-row__name">{label}</span>
              {chips.map((chip) => (
                <span key={chip} className="chip">
                  {chip}
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className={['files-panel', 'tasks-panel', rows.length === 0 ? 'tasks-panel--no-rows' : null].filter(Boolean).join(' ')} ref={panelRef}>
      <FilesSplit preview={docPane} tree={list} />
      {session ? (
        <Menu
          menu={menu}
          label={STRINGS.tasks.region(name)}
          items={[
            {
              key: 'insert',
              menuKey: 'I',
              label: STRINGS.tasks.insert,
              disabled: menuTask === null || !hasPrompt(menuTask, plain !== null),
              hint: menuTask === null ? undefined : noPrompt(menuTask, plain !== null)?.text,
              onSelect: () => {
                if (menuTask !== null) insert(menuTask);
              },
            },
          ]}
        />
      ) : null}
      {remote === null ? null : (
        <Menu menu={withdrawMenu} label={STRINGS.tasks.trackerReading} items={[{ key: 'stop', label: STRINGS.tasks.stopReading(remote.name), onSelect: stopReading }]} />
      )}
      {fileNotes.footer}
    </div>
  );
}
