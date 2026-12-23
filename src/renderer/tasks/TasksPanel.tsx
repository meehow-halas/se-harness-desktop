import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { FileEntryDto, ShellScopeDto } from '../../shared/api';
import { isArtifactRef, type NoteRef } from '../../shared/reviewNotes';
import { shellScopeKey } from '../../shared/shellScope';
import type { SehDocKind, SehSnapshotDto, SehTaskDto, SehTaskSessionDto, SehTrackerName } from '../../shared/sehTasks';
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
import { matches, rowChips, rowId, shownView, taskRows, type TaskRow } from './tasksModel';
import { setTasksViewState, tasksViewState, type TasksViewState } from './viewState';
import type { SehTaskContextState, SehTasksState } from './useSehTasks';

// The side pane's Tasks kind (099): the seh tasks of the view's project, read-only. The document is on the left, the
// search and the list on the right, as in Files.

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

interface PanelProps {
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
  onRun(root: string, prefix: string, run: TaskRun): void;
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
  if (snapshot.tasks.length === 0 && snapshot.folderErrors.length === 0 && snapshot.configError === null) {
    return <State text={STRINGS.tasks.empty} action={STRINGS.tasks.refreshShort} onAction={() => void refresh()} />;
  }
  return <TasksBody key={shellScopeKey(props.scope)} {...props} snapshot={snapshot} />;
}

function State({ text, action, onAction, alert = false }: { text: string; action: string; onAction(): void; alert?: boolean }) {
  return (
    <div className="tasks-panel tasks-panel__state tasks-panel--no-rows" role={alert ? 'alert' : 'status'}>
      <p>{text}</p>
      <Button type="button" className="compact" onPress={onAction}>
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
    listRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  });
  useLayoutEffect(() => {
    if (listRef.current !== null) listRef.current.scrollTop = view.scroll;
    // Restored once, when the view mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function select(next: SehTaskDto): void {
    patch({ selected: next.key });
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

  function promptOf(of: SehTaskDto): string | null {
    return of.docs.prompt.state === 'file' ? of.docs.prompt.absolutePath : null;
  }
  function insert(of: SehTaskDto): void {
    const path = promptOf(of);
    if (session && path !== null) onInsert?.([path]);
  }

  function focusRow(id: string): void {
    setFocusId(id);
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"]`);
    el?.focus();
    el?.scrollIntoView?.({ block: 'nearest' });
  }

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
    else if (row.type === 'group') {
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
      if (session && promptOf(row.task) === null) toasts.show({ text: STRINGS.tasks.noPromptFile, retry: null });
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
    } finally {
      setRefreshing(false);
    }
  }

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
    const tracker: SehTrackerName | null = of.docs[kind].state === 'tracker' ? (of.tracker?.name ?? null) : null;
    return (
      <div className="tasks-doc__message">
        <p>{tracker === null ? STRINGS.tasks.missing(kind) : STRINGS.tasks.inTracker(kind, tracker)}</p>
        {tracker === null ? null : link(of)}
      </div>
    );
  };

  const views: SehDocKind[] =
    task !== null && task.docs.tests.state === 'file' ? ['spec', 'prompt', 'log', 'tests'] : ['spec', 'prompt', 'log'];

  const docPane = (
    <div className="tasks-doc">
      {task === null ? (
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
            onRun={(run) => onRun(snapshot.root, snapshot.prefix, run)}
            onInsertPrompt={() => insert(task)}
            onOpenSession={onOpenSession}
          />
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
        </>
      )}
    </div>
  );

  const list = (
    <div className="files-panel__tree">
      <div className="tasks-toolbar">
        <SearchField
          id={`tasks-search-${key}`}
          label={STRINGS.tasks.search}
          className="tasks-toolbar__search"
          placeholder={STRINGS.tasks.search}
          value={view.search}
          onChange={(search) => patch(search.trim() === '' ? { search, closedInSearch: {} } : { search })}
        />
        <Button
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
      </div>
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
          const chips = rowChips(row.task, context.context?.sessions.filter((s) => s.taskKey === row.task.key).length);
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
              disabled: menuTask === null || promptOf(menuTask) === null,
              hint: menuTask !== null && promptOf(menuTask) === null ? STRINGS.tasks.noPromptFile : undefined,
              onSelect: () => {
                if (menuTask !== null) insert(menuTask);
              },
            },
          ]}
        />
      ) : null}
      {fileNotes.footer}
    </div>
  );
}
