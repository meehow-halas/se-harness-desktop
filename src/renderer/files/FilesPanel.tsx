import { useCallback, useEffect, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { FileEntryDto, FileSearchDto, ShellScopeDto } from '../../shared/api';
import type { RevealRequest } from '../../shared/revealPath';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { ListSearch } from '../find/ListSearchRow';
import { FILE_SEARCH_LIMIT, normalizeQuery } from '../../shared/textSearch';
import { Icon } from '../ui/Icon';
import { Menu, useMenu, type MenuItem } from '../ui/Menu';
import { STRINGS } from '../projects/strings';
import { FilePreviewer } from './FilePreviewer';
import type { ReviewNotesApi } from '../notes/useReviewNotes';
import { useFileNotes } from '../notes/useFileNotes';
import { isArtifactRef, type NoteRef } from '../../shared/reviewNotes';
import { FilesSplit } from './FilesSplit';
import { useChangeMarks } from './useChangeMarks';
import { heldFiles, type HeldFiles } from '../heldContents';
import { useKeptFocus } from '../ui/useKeptFocus';
import type { SourceState } from './filesStale';
import { terminalDirectoryOf } from './terminalTarget';
import { viewScopeKey } from '../worktrees/viewKey';
import { ForeignWorktreeBar, WorktreeGone, WorktreeSelect, type ViewPlace } from '../worktrees/WorktreeSelect';
import { DirectorySelect } from './DirectorySelect';
import { ProjectSelect, SehNamedNotice, takeQueuedAnnouncement, takeRepoAnnouncement, takeShownAnnouncement, type SehPick } from '../seh/sehPick';
import type { WorktreeEntryDto } from '../../shared/worktrees';
import { filesViewState, listSearchText, setFilesFolders, setFilesPreview, setListSearchText } from '../worktrees/viewState';
import { setDragLabel } from './dragImage';
import {
  FILES_DRAG_TYPE,
  FOLDER_NOT_FOUND_PREFIX,
  entryAccessibleName,
  flattenRows,
  rowMark,
  searchRows,
  sortEntries,
  type DirState,
  type TreeRow,
} from './filesModel';

// Message without the IPC wrapper Electron adds to a rejected invoke.
function reasonOf(err: unknown): string {
  // Electron prefixes the main error with its class name (`FolderNotFoundError: ...`), so any `...Error: ` is stripped (062).
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '') : String(err);
}

// How long after the last key the search starts (120).
const SEARCH_DEBOUNCE_MS = 300;

// The Files tree (031). Read-only: it lists folders when they are expanded and never writes. Every row's item menu
// (046) starts with "Open in terminal". `mode` 'session' adds "Insert path into session" (Enter, item menu, drag to the
// harness); 'scope' (workspace, project) has none of those.
// One instance per view key (062): a new scope is a new mount, so no state of the previous scope is ever shown or saved.
export function FilesPanel(props: Parameters<typeof FilesPanelBody>[0]) {
  // Before the registry is read it is not known which directory the tree shows (113).
  if (props.seh?.state === 'loading') {
    return (
      <div className="files-panel" data-seh-view={`${props.scope.kind}:${props.scope.id}`}>
        <div className="files-panel__skeleton" role="status" aria-label={STRINGS.files.loading}>
          <span /> <span /> <span />
        </div>
      </div>
    );
  }
  return <FilesPanelBody key={viewScopeKey(props.scope, props.worktree ?? props.directory ?? null)} {...props} />;
}

function FilesPanelBody({
  scope,
  name,
  mode,
  onInsert,
  onOpenInTerminal,
  reveal = null,
  onRevealSettled,
  onOpenArtifact,
  notes,
  inputStatus,
  onInsertText,
  worktree = null,
  onWorktreeChange,
  vanishedNotice = false,
  onWorktreeVanished,
  seh = null,
  directory = null,
  place,
  onPlace,
  onRevealSession,
}: {
  scope: ShellScopeDto;
  // A seh session's Files without a chosen worktree (124): the project's directory when the tree shows it by its path,
  // which directory it shows, the choice of the other, and a reveal of a file that lies only in the session folder.
  directory?: string | null;
  place?: { own: boolean };
  onPlace?(own: boolean): void;
  onRevealSession?(absolutePath: string, ref: NoteRef): Promise<boolean>;
  // The chosen worktree's path (061); null is the scope's own root. The pane is remounted when it changes.
  worktree?: string | null;
  // Choosing a worktree in the select (061); the owner keeps it per session.
  onWorktreeChange?(path: string | null): void;
  // The alert of a chosen worktree that disappeared, and the reset it causes (061, D14); owned by the caller.
  vanishedNotice?: boolean;
  onWorktreeVanished?(): void;
  name: string;
  mode: 'session' | 'scope';
  // Inserts absolute paths into the harness input; present only in session mode.
  onInsert?(absolutePaths: string[]): void;
  // Shows the scope's terminal in the given absolute directory (046); the caller owns pane switching and focus.
  onOpenInTerminal(directoryAbsolutePath: string): void;
  // A file chosen in the Changes pane (054). Read once when this panel mounts or the request changes.
  reveal?: RevealRequest | null;
  // Called once per request, with its token, after it is handled (shown, refused, or the panel went away).
  onRevealSettled?(token: number): void;
  // A note of the shared list is about an artifact (077): the owner opens it in the Artifacts pane.
  onOpenArtifact?(ref: NoteRef): void;
  // The session's review notes (059), with the session's live status and the paste into its harness. Session mode only.
  notes?: ReviewNotesApi;
  inputStatus?: string;
  onInsertText?(text: string): void;
  // A view in a seh directory (113). `scope` names the project only when the tree shows that project's files.
  seh?: SehPick;
}) {
  const pick = seh?.state === 'ready' ? seh : null;
  const view = `${scope.kind}:${scope.id}`;
  // The worktrees and the marks are those of the shown project, whatever the tree shows.
  const asked: ShellScopeDto = pick === null ? scope : { kind: scope.kind, id: scope.id, project: pick.project };
  const [viewPlace, setViewPlace] = useState<ViewPlace | undefined>(undefined);
  const [said, setSaid] = useState('');
  // The directory every read names: the chosen worktree, else the project's directory (124).
  const root = worktree ?? directory;
  const key = viewScopeKey(scope, root);
  const ownShown = place?.own ?? pick?.filesOwn ?? true;
  const plain = pick !== null && pick.noRepo?.includes(pick.project) === true;
  const projectDir = pick?.dirs[pick.project];
  // What the view showed last (137): its folders, and the matches of the search that is still typed.
  const [cached] = useState(() => heldFiles.get(key) ?? null);
  const [dirs, setDirs] = useState<Record<string, DirState | undefined>>(() => ({ ...cached?.dirs }));
  // The root was read in this visit: only then is anything announced about the tree.
  const [visited, setVisited] = useState(false);
  const remembered = filesViewState(key);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(remembered.folders));
  const [selected, setSelected] = useState<string[]>([]);
  const [focusPath, setFocusPath] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<string | null>(null);
  // The file the previewer shows (032): set by selecting a file; a folder never changes it. Restored from the view
  // state on mount, in the first render (062), so no empty preview shows first.
  const [previewEntry, setPreviewEntry] = useState<FileEntryDto | null>(() => remembered.preview);
  const [refreshing, setRefreshing] = useState(false);
  // The worktree entry the select shows (061), for the foreign-worktree note.
  const [viewEntry, setViewEntry] = useState<WorktreeEntryDto | null>(null);
  const treeRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useKeptFocus(panelRef);
  // The message for a reveal that could not show its file (054). Cleared by the next selection of a file.
  const [notice, setNotice] = useState<string | null>(null);
  // The file a reveal selected; focus moves to its row once the row is rendered.
  const pendingFocus = useRef<string | null>(null);
  // A revealed file waiting for the search's answer, which says whether the search hides it (120).
  const [revealed, setRevealed] = useState<string | null>(null);
  // The expanded set for the watcher and the change listener, which run outside the render.
  const expandedRef = useRef(expanded);
  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);
  // The search (120): the typed text, the last answer, and the folders the user opened or closed in that answer.
  const searchKey = `files:${key}`;
  const [query, setQueryState] = useState(() => listSearchText(searchKey));
  const queryRef = useRef(query);
  const [found, setFound] = useState<{ query: string; result: FileSearchDto } | null>(() => (cached?.found?.query === normalizeQuery(query) ? cached.found : null));
  const [searching, setSearching] = useState(() => normalizeQuery(query) !== '' && found === null);
  const [failed, setFailed] = useState<string | null>(null);
  const failedRef = useRef(false);
  failedRef.current = failed !== null;
  const [toggled, setToggled] = useState<{ query: string; open: Record<string, boolean> }>({ query: '', open: {} });
  const searchRun = useRef(0);
  const searchTimer = useRef<number | undefined>(undefined);
  // The search in flight, so that changes on disk never keep restarting it.
  const runningSearch = useRef<{ text: string; done: Promise<void> } | null>(null);
  const searchAgain = useRef(false);
  const searchInput = useRef<HTMLInputElement | null>(null);
  // The folders already read for the current answer.
  const readFor = useRef<{ result: FileSearchDto | null; paths: Set<string> }>({ result: null, paths: new Set() });
  const menu = useMenu();
  const session = mode === 'session';
  // The change marks of the tree (106). The tree never waits for them.
  // The session folder outside the shown project's repository has no marks of it.
  const unrelatedFolder = pick !== null && worktree === null && place?.own === true && !pick.filesOwn;
  // Where the project's directory is the default, the comparison followed is the one of no chosen worktree.
  const comparisonOf = worktree ?? (pick?.filesOwn === false ? null : directory);
  const changes = useChangeMarks(asked, root, session, seh?.state !== 'registry' && !unrelatedFolder, comparisonOf);
  // The session's review notes in Files (059): the shared bar, insertion through the harness with the same gate as Changes.
  const fileNotes = useFileNotes({
    session,
    notes,
    inputStatus,
    onInsertText,
    shownPath: previewEntry?.absolutePath ?? null,
    panelRef,
    loadSource,
    jumpTo: (ref) => void jumpToRef(ref),
  });

  useEffect(() => {
    setFilesFolders(key, [...expanded]);
  }, [key, expanded]);

  // A return shows what was read without an error: a failed folder keeps its last entries here.
  useEffect(() => {
    const last = heldFiles.get(key);
    const held: HeldFiles['dirs'] = { ...last?.dirs };
    for (const [path, state] of Object.entries(dirs)) {
      if (state?.kind === 'loaded') held[path] = state;
      // A folder confirmed missing does not come back; the root keeps its entries, as after any failed read.
      else if (path !== '' && state?.kind === 'error' && state.reason.startsWith(FOLDER_NOT_FOUND_PREFIX)) delete held[path];
    }
    if (held[''] !== undefined) heldFiles.set(key, { dirs: held, found });
  }, [key, dirs, found]);
  const restoreRef = useRef<() => void>(() => undefined);

  // The one place the previewed file changes: it is also remembered for this view (062).
  function choosePreview(entry: FileEntryDto | null): void {
    setPreviewEntry(entry);
    setFilesPreview(key, entry);
  }

  // Reads one folder. Returns its read state, so a caller can act on the result (refresh, restore).
  // `quiet` keeps the rows of a folder already read while it is read again (120).
  const readFolder = useCallback(
    async (path: string, quiet = false): Promise<DirState> => {
      setDirs((d) => (quiet && d[path]?.kind === 'loaded' ? d : { ...d, [path]: { kind: 'loading' } }));
      let next: DirState;
      try {
        next = { kind: 'loaded', entries: sortEntries(await window.seh.files.list(scope, path, root)) };
      } catch (err) {
        next = { kind: 'error', reason: reasonOf(err) };
      }
      setDirs((d) => ({ ...d, [path]: next }));
      return next;
    },
    [scope],
  );

  // First open: the root, then the folders that were expanded earlier in this run. A folder that no longer exists
  // collapses silently (031 D9). Every expanded folder, the root included, is watched while it is expanded.
  useEffect(() => {
    let cancelled = false;
    // A preview that a reveal (054) requests replaces the remembered one, so the remembered one is not restored then.
    const revealPending = reveal !== null && reveal.scopeKey === key;
    const savedPreview = remembered.preview;
    // Held rows stay on screen while they are read again (137).
    const restore = (): void => void readFolder('', true).then((state) => {
      if (cancelled) return;
      setVisited(true);
      if (state.kind !== 'loaded') return;
      void window.seh.files.watch(scope, '', root).catch(() => undefined);
      for (const path of remembered.folders) {
        void readFolder(path, true).then((restored) => {
          if (cancelled) return;
          // Only a folder confirmed missing is dropped (062); any other failure keeps it remembered, with its error.
          if (restored.kind === 'error') {
            if (restored.reason.startsWith(FOLDER_NOT_FOUND_PREFIX)) {
              setExpanded((set) => {
                const copy = new Set(set);
                copy.delete(path);
                return copy;
              });
            }
          } else {
            void window.seh.files.watch(scope, path, root).catch(() => undefined);
          }
        });
      }
      if (savedPreview !== null && !revealPending) {
        const slash = savedPreview.path.lastIndexOf('/');
        const parent = slash < 0 ? '' : savedPreview.path.slice(0, slash);
        // A file gone while the pane was away closes the preview silently (062). A transient read error keeps it. Only
        // while the remembered file is still the shown one: a selection made during the read is never cleared.
        const check = (listed: DirState): void => {
          if (cancelled) return;
          if (listed.kind === 'loaded' && listed.entries.some((e) => e.path === savedPreview.path && e.kind !== 'directory')) return;
          if (listed.kind === 'error' && !listed.reason.startsWith(FOLDER_NOT_FOUND_PREFIX)) return;
          if (filesViewState(key).preview?.absolutePath === savedPreview.absolutePath) choosePreview(null);
        };
        if (parent === '') check(state);
        else void readFolder(parent, true).then(check);
      }
    });
    restoreRef.current = restore;
    restore();
    // A change in a watched folder re-reads that folder (031: appears without a manual refresh).
    const stop = window.seh.files.onChanged((event) => {
      if (event.scopeKey !== key) return;
      if (event.path !== '' && !expandedRef.current.has(event.path)) return;
      void readFolder(event.path);
      if (!failedRef.current) void searchSilently();
    });
    if (normalizeQuery(queryRef.current) !== '') void runSearch();
    return () => {
      cancelled = true;
      stop();
      window.clearTimeout(searchTimer.current);
      searchRun.current += 1;
      // Hiding the pane or leaving the view releases every watch (031 architecture).
      for (const path of ['', ...expandedRef.current]) void window.seh.files.unwatch(scope, path, root).catch(() => undefined);
    };
    // The scope is the key: a new scope gets a new panel from the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Runs the search for the typed text. Only the newest run is shown.
  function runSearch(): Promise<void> {
    window.clearTimeout(searchTimer.current);
    const text = queryRef.current;
    if (normalizeQuery(text) === '') return Promise.resolve();
    const run = ++searchRun.current;
    searchAgain.current = false;
    const done = (async () => {
      try {
        const result = await window.seh.files.search(scope, text, root);
        if (run !== searchRun.current) return;
        setFound({ query: normalizeQuery(text), result });
        setFailed(null);
      } catch (err) {
        if (run !== searchRun.current) return;
        setFound(null);
        setFailed(reasonOf(err));
      }
      setSearching(false);
      runningSearch.current = null;
      if (searchAgain.current) await runSearch();
    })();
    runningSearch.current = { text, done };
    return done;
  }

  // A refresh or a change on disk: the same search again, without "Searching…".
  function searchSilently(): Promise<void> {
    const running = runningSearch.current;
    if (running !== null && running.text === queryRef.current) {
      searchAgain.current = true;
      return running.done;
    }
    return runSearch();
  }

  function setQuery(text: string): void {
    queryRef.current = text;
    setQueryState(text);
    setListSearchText(searchKey, text);
    setFailed(null);
    window.clearTimeout(searchTimer.current);
    searchRun.current += 1;
    runningSearch.current = null;
    const next = normalizeQuery(text);
    if (next === '') {
      setFound(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchTimer.current = window.setTimeout(() => void runSearch(), SEARCH_DEBOUNCE_MS);
  }

  const searchActive = found !== null && normalizeQuery(query) !== '';
  const open = found !== null && toggled.query === found.query ? toggled.open : {};
  const results = searchActive ? searchRows(found.result, dirs, open) : null;
  const rows = failed !== null ? [] : (results?.rows ?? flattenRows(dirs, expanded));

  // A folder matched by name shows its whole listing: read once for each answer.
  const listed = results?.listed.join('\0') ?? '';
  useEffect(() => {
    if (results === null || found === null) return;
    if (readFor.current.result !== found.result) readFor.current = { result: found.result, paths: new Set() };
    for (const path of results.listed) {
      if (readFor.current.paths.has(path)) continue;
      readFor.current.paths.add(path);
      void readFolder(path, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, listed]);
  const entryRows = rows.filter((r): r is Extract<TreeRow, { type: 'entry' }> => r.type === 'entry');
  const rootState = dirs[''];
  // A project switch is announced once the tree is read, or with why it could not be (113).
  useEffect(() => {
    if (!visited || rootState === undefined || rootState.kind === 'loading') return;
    const switched = takeShownAnnouncement(view);
    if (switched === null) {
      const chosen = takeQueuedAnnouncement(view);
      if (chosen !== null) setSaid(chosen);
      return;
    }
    setSaid(
      rootState.kind !== 'error'
        ? switched
        : rootState.reason.startsWith(FOLDER_NOT_FOUND_PREFIX)
          ? STRINGS.files.notFound(rootState.reason.slice(FOLDER_NOT_FOUND_PREFIX.length))
          : STRINGS.files.cantRead(rootState.reason),
    );
  }, [pick?.project, rootState, view, visited]);

  // A repository came or went (124): the same directory is read again, and the change is said.
  const signal = pick?.signal;
  const lastSignal = useRef(signal);
  useEffect(() => {
    const before = lastSignal.current;
    lastSignal.current = signal;
    const change = takeRepoAnnouncement(view, pick?.project, worktree);
    if (change !== null) setSaid(change.has ? STRINGS.worktreeView.repositoryAdded(change.project) : STRINGS.worktreeView.repositoryGone(change.project));
    if (before === undefined || before === signal) return;
    changes.refresh();
    for (const path of ['', ...expandedRef.current]) void readFolder(path, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signal]);

  // While a search is shown, opening and closing changes only that search's rows.
  function toggleResult(path: string, value: boolean): void {
    if (found !== null) setToggled({ query: found.query, open: { ...open, [path]: value } });
  }

  function expand(path: string) {
    if (searchActive) return toggleResult(path, true);
    setExpanded((set) => new Set(set).add(path));
    void readFolder(path).then((state) => {
      if (state.kind === 'loaded') void window.seh.files.watch(scope, path, root).catch(() => undefined);
    });
  }

  function collapse(path: string) {
    if (searchActive) return toggleResult(path, false);
    setExpanded((set) => {
      const copy = new Set(set);
      copy.delete(path);
      return copy;
    });
    void window.seh.files.unwatch(scope, path, root).catch(() => undefined);
  }

  // Refresh re-reads the root and every expanded folder, and searches again; a selected item that no longer exists in a
  // folder that was read is dropped.
  async function refresh() {
    setRefreshing(true);
    changes.refresh();
    const paths = ['', ...expanded];
    const results = await Promise.all(paths.map((p) => readFolder(p, searchActive)));
    const existing = new Set<string>();
    const read = new Set<string>();
    const unreadable = new Set<string>();
    results.forEach((state, i) => {
      if (state.kind === 'loaded') {
        read.add(paths[i]);
        for (const e of state.entries) existing.add(e.path);
      }
      if (state.kind === 'error') unreadable.add(paths[i]);
    });
    // An item under a folder that could not be read is kept: the read failed, the item was not removed. A search also
    // lists items of folders that are not open: those are kept (120).
    setSelected((list) =>
      list.filter((p) => {
        const folder = p.slice(0, Math.max(0, p.lastIndexOf('/')));
        return existing.has(p) || unreadable.has(folder) || (searchActive && !read.has(folder));
      }),
    );
    if (!failedRef.current) await searchSilently();
    setRefreshing(false);
  }

  // Loads a file into the previewer. Folders are ignored: the preview stays on the last file (032).
  function previewIfFile(entry: FileEntryDto) {
    if (entry.kind !== 'directory') choosePreview(entry);
  }

  // Reveal (054): a file chosen in Changes. Folders on the way are read first; they are expanded only when the file is
  // found, so a path outside the root, a missing file or an unreadable folder leaves the tree as it was and shows one
  // message. The request is settled once, with its token, also when this panel unmounts first.
  useEffect(() => {
    if (reveal === null || reveal.scopeKey !== key) return;
    const token = reveal.token;
    let cancelled = false;
    const settle = (): void => onRevealSettled?.(token);
    const fail = (): void => {
      if (!cancelled) setNotice(STRINGS.files.notRevealable);
      settle();
    };
    void (async () => {
      const rel = await window.seh.files.relativeTo(scope, reveal.absolutePath, root).catch(() => null);
      if (cancelled) return settle();
      if (rel === null || rel === '') return fail();
      const segments = rel.split('/');
      const toExpand: string[] = [];
      let folder = '';
      let state = await readFolder('', true);
      for (const segment of segments.slice(0, -1)) {
        if (cancelled || state.kind !== 'loaded') return fail();
        // A constant per step: the state updater runs later and must not see the next step's folder.
        const dir = folder === '' ? segment : `${folder}/${segment}`;
        folder = dir;
        toExpand.push(dir);
        state = await readFolder(dir, true);
      }
      if (cancelled) return settle();
      if (state.kind !== 'loaded') return fail();
      const entry = state.entries.find((e) => e.path === rel);
      if (entry === undefined) return fail();
      setNotice(null);
      setRevealed(normalizeQuery(queryRef.current) === '' ? null : rel);
      setExpanded((set) => new Set([...set, ...toExpand]));
      for (const dir of toExpand) void window.seh.files.watch(scope, dir, root).catch(() => undefined);
      pendingFocus.current = rel;
      selectOnly(rel);
      previewIfFile(entry);
      // A note's reveal opens the note's view (Raw for JSON, as a jump does), so the note can be placed (062 fix).
      if (reveal.ref !== undefined) {
        fileNotes.jumpTokenRef.current += 1;
        fileNotes.setJump({ ref: reveal.ref, token: fileNotes.jumpTokenRef.current });
      }
      settle();
    })();
    return () => {
      cancelled = true;
    };
    // The request is the trigger; the handlers read the current scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal, key]);

  // A search that hides the revealed file is cleared (120), once its answer and listed folders are in.
  useEffect(() => {
    if (revealed === null) return;
    const text = normalizeQuery(query);
    if (text !== '' && !rows.some((r) => r.type === 'entry' && r.entry.path === revealed)) {
      if (failed === null && (found?.query !== text || rows.some((r) => r.type === 'loading'))) return;
      setQuery('');
    } else if (text !== '' && found?.query !== text) {
      return;
    }
    setRevealed(null);
  });

  // Moves focus to the revealed row once it exists (after the remount and the folder reads).
  useEffect(() => {
    const rel = pendingFocus.current;
    if (rel === null || revealed !== null) return;
    const row = treeRef.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(rel)}"]`);
    if (row === null || row === undefined) return;
    pendingFocus.current = null;
    row.focus();
  });

  function selectOnly(path: string) {
    setSelected([path]);
    setAnchor(path);
    setFocusPath(path);
  }

  function onRowClick(e: MouseEvent, row: Extract<TreeRow, { type: 'entry' }>) {
    const path = row.entry.path;
    setNotice(null);
    setFocusPath(path);
    previewIfFile(row.entry);
    if (e.shiftKey && anchor !== null) {
      const from = entryRows.findIndex((r) => r.entry.path === anchor);
      const to = entryRows.findIndex((r) => r.entry.path === path);
      if (from !== -1 && to !== -1) {
        const [a, b] = from < to ? [from, to] : [to, from];
        setSelected(entryRows.slice(a, b + 1).map((r) => r.entry.path));
      }
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      setSelected((list) => (list.includes(path) ? list.filter((p) => p !== path) : [...list, path]));
      setAnchor(path);
      return;
    }
    selectOnly(path);
  }

  function toggleRow(row: Extract<TreeRow, { type: 'entry' }>) {
    if (row.entry.kind !== 'directory') return;
    if (row.expanded) collapse(row.entry.path);
    else expand(row.entry.path);
  }

  // Paths for an insert or a drag: the selection when the focused item is in it, else the focused item alone.
  function targetEntries(): FileEntryDto[] {
    const paths = focusPath !== null && selected.includes(focusPath) ? selected : focusPath !== null ? [focusPath] : [];
    return entryRows.filter((r) => paths.includes(r.entry.path)).map((r) => r.entry);
  }

  function insertFocused() {
    if (!session || onInsert === undefined) return;
    const items = targetEntries();
    if (items.length === 0) return;
    onInsert(items.map((e) => e.absolutePath));
  }

  // "Open in terminal" (046) for the focused row: the row's directory, or a file's parent directory. The target is always
  // the row at focusPath (the clicked row, or the focused row from the keyboard), never the multi-selection, so a
  // selection change in the same gesture does not move the target.
  function openTerminalFocused() {
    const row = entryRows.find((r) => r.entry.path === focusPath);
    if (row === undefined) return;
    onOpenInTerminal(terminalDirectoryOf(row.entry));
  }

  function moveFocus(delta: number | 'first' | 'last') {
    if (entryRows.length === 0) return;
    const index = entryRows.findIndex((r) => r.entry.path === focusPath);
    let next: number;
    if (delta === 'first') next = 0;
    else if (delta === 'last') next = entryRows.length - 1;
    else next = Math.min(entryRows.length - 1, Math.max(0, (index === -1 ? 0 : index) + delta));
    const landed = entryRows[next].entry;
    setFocusPath(landed.path);
    // Arrow keys preview the file; the selection stays as it was, so Enter and drag insert the same paths (031).
    previewIfFile(landed);
  }

  function onTreeKey(e: KeyboardEvent<HTMLDivElement>) {
    const current = entryRows.find((r) => r.entry.path === focusPath) ?? null;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveFocus(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveFocus('first');
    } else if (e.key === 'End') {
      e.preventDefault();
      moveFocus('last');
    } else if (e.key === 'ArrowRight' && current !== null) {
      e.preventDefault();
      if (current.entry.kind !== 'directory') return;
      if (!current.expanded) expand(current.entry.path);
      else {
        const child = entryRows.find((r) => r.parent === current.entry.path);
        if (child) setFocusPath(child.entry.path);
      }
    } else if (e.key === 'ArrowLeft' && current !== null) {
      e.preventDefault();
      if (current.expanded) collapse(current.entry.path);
      else if (current.parent !== null) setFocusPath(current.parent);
    } else if (e.key === 'Enter' && session) {
      e.preventDefault();
      insertFocused();
    } else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      if (current === null) return;
      e.preventDefault();
      const el = treeRef.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(current.entry.path)}"]`);
      if (el) menu.openAtElement(el);
    }
  }

  function onDragStart(e: DragEvent<HTMLDivElement>, row: Extract<TreeRow, { type: 'entry' }>) {
    if (!session) return;
    // The dragged row's selection, not the focused row's: a selected row drags the whole selection.
    const items = selected.includes(row.entry.path)
      ? entryRows.filter((r) => selected.includes(r.entry.path)).map((r) => r.entry)
      : [row.entry];
    e.dataTransfer.setData(FILES_DRAG_TYPE, JSON.stringify(items.map((i) => i.absolutePath)));
    e.dataTransfer.effectAllowed = 'copy';
    // Drag image: the item name, or "N items" for several (031 D15).
    setDragLabel(e.dataTransfer, items.length === 1 ? items[0].name : STRINGS.files.selectedCount(items.length));
  }

  // Reads a file of the session's folder for the stale check (059). Outside the folder, or not text: skipped. A file that
  // is gone: missing. Any other failure is skipped too, so a transient error never marks a reference changed.
  async function loadSource(absolutePath: string): Promise<SourceState> {
    const rel = await window.seh.files.relativeTo(scope, absolutePath, root).catch(() => null);
    if (rel === null) return { kind: 'skip' };
    try {
      const preview = await window.seh.files.readPreview(scope, rel, root);
      return preview.kind === 'text' ? { kind: 'text', lines: preview.text.split('\n') } : { kind: 'skip' };
    } catch (err) {
      return /ENOENT|File not found|FILE_NOT_FOUND/.test(reasonOf(err)) ? { kind: 'missing' } : { kind: 'skip' };
    }
  }

  // Opens the note's file at its place. A file that cannot be read is "File not found" and nothing opens (059).
  async function jumpToRef(ref: NoteRef): Promise<void> {
    if (notes === undefined) return;
    if (isArtifactRef(ref)) {
      onOpenArtifact?.(ref);
      return;
    }
    // A seh note names its file from the session's directory (113): the tree reads it from its own root.
    const rooted = pick === null ? ref.path : await window.seh.files.relativeTo(scope, ref.absolutePath, root).catch(() => null);
    // A path outside the session folder is absolute: POSIX, Windows drive or UNC form.
    if (rooted === null || /^([a-zA-Z]:[\\/]|[\\/])/.test(rooted)) {
      // A file of the session folder that the project's directory does not hold is shown there (124).
      if (await onRevealSession?.(ref.absolutePath, ref)) return;
      fileNotes.setBarWarning({ text: STRINGS.review.jumpOutside, tone: 'warning' });
      return;
    }
    // Taken before the read: a later jump supersedes this one, even when this read finishes last.
    fileNotes.jumpTokenRef.current += 1;
    const token = fileNotes.jumpTokenRef.current;
    try {
      await window.seh.files.readPreview(scope, rooted, root);
    } catch {
      if (token === fileNotes.jumpTokenRef.current) fileNotes.setBarWarning({ text: STRINGS.review.fileNotFound, tone: 'warning' });
      return;
    }
    if (token !== fileNotes.jumpTokenRef.current) return;
    fileNotes.setBarWarning(null);
    const name = rooted.slice(rooted.lastIndexOf('/') + 1);
    choosePreview({ name, path: rooted, absolutePath: ref.absolutePath, kind: 'file', ignored: false });
    fileNotes.setJump({ ref, token });
  }

  const menuItems: MenuItem[] = [
    { key: 'terminal', menuKey: 'T', label: STRINGS.files.openInTerminal, onSelect: openTerminalFocused },
    ...(session ? [{ key: 'insert', menuKey: 'I' as const, label: STRINGS.files.insert, onSelect: insertFocused }] : []),
  ];
  const focusShown = entryRows.some((r) => r.entry.path === focusPath);
  const focusable = (path: string) => (focusShown ? focusPath === path : path === entryRows[0]?.entry.path);

  // ArrowDown in the search field: the first match, not a folder shown only as a parent (120).
  function focusFirstMatch(): void {
    const first = entryRows.find((r) => results === null || results.matched.has(r.entry.path));
    if (first === undefined) return;
    setFocusPath(first.entry.path);
    treeRef.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(first.entry.path)}"]`)?.focus();
  }

  const note = searching
    ? STRINGS.files.searching
    : results === null
      ? ''
      : results.rows.length === 0
        ? STRINGS.files.noMatch
        : found?.result.truncated
          ? STRINGS.files.truncated(FILE_SEARCH_LIMIT)
          : '';

  // The refresh button stands in the search field's row (120).
  const refreshButton = (
    <Button
      type="button"
      iconOnly
      aria-label={STRINGS.files.refresh}
      title={STRINGS.files.refresh}
      className="icon-button compact"
      isDisabled={refreshing}
      aria-busy={refreshing}
      onPress={() => void refresh()}
    >
      <Icon name="refresh" />
    </Button>
  );

  // Without git there is no worktree, only two directories (124).
  const directories = session && plain && (worktree === null || worktree === projectDir);
  const select = directories ? (
    <>
      {pick.own !== undefined && projectDir !== undefined && pick.own !== projectDir ? (
        <DirectorySelect scope={scope} own={pick.own} dir={projectDir} shown={worktree === null && ownShown} onChoose={(own) => onPlace?.(own)} />
      ) : null}
      {vanishedNotice ? <WorktreeGone /> : null}
    </>
  ) : (
    <WorktreeSelect
      scope={asked}
      value={worktree}
      onChange={(path) => onWorktreeChange?.(path)}
      onResolved={(entry, place) => {
        setViewEntry(entry);
        setViewPlace(place);
      }}
      vanishedNotice={vanishedNotice}
      onVanished={() => onWorktreeVanished?.()}
      {...(pick === null ? {} : { files: { own: pick.filesOwn, shown: ownShown, onSession: () => onPlace?.(true) } })}
      signal={signal}
    />
  );
  const foreign =
    worktree !== null && !directories && viewPlace?.other !== false ? (
      <ForeignWorktreeBar branch={viewEntry?.branch ?? worktree} toProject={viewPlace?.toProject ?? null} onBack={() => onWorktreeChange?.(null)} />
    ) : null;

  return (
    <div className="files-panel" ref={panelRef} data-seh-view={view}>
      {pick !== null ? (
        <>
          <div className="files-panel__head seh-head seh-head--bar">
            <div className="seh-head__row">
              <div className="seh-head__selects">
                <ProjectSelect view={view} pick={pick} />
                {session ? select : null}
              </div>
            </div>
            <SehNamedNotice pick={seh} />
            <span role="status" aria-live="polite" className="visually-hidden">
              {said}
            </span>
          </div>
          {session ? foreign : null}
        </>
      ) : session && seh === null ? (
        <>
          {select}
          {foreign}
        </>
      ) : null}
      <FilesSplit
        documentKey={previewEntry?.absolutePath ?? null}
        preview={
          <FilePreviewer
            scope={scope}
            worktree={root}
            entry={previewEntry}
            {...fileNotes.previewProps}
          />
        }
        tree={
          <div className="files-panel__column">
            <ListSearch
              id={`files-search-${scope.kind}-${scope.id}`}
              label={STRINGS.files.search}
              value={query}
              inputRef={searchInput}
              onChange={setQuery}
              onArrowDown={focusFirstMatch}
              onEnter={() => {
                if (searching) void runSearch();
              }}
            >
              {refreshButton}
            </ListSearch>
            <p className="list-note" role="status">
              {note}
            </p>
            <div className="files-panel__tree">
              {notice !== null ? (
                <p role="status" className="files-panel__notice">
                  {notice}
                </p>
              ) : null}
              {rootState?.kind === 'error' ? (
                <div className="files-panel__banner" role="alert">
                  <span>
                    {rootState.reason.startsWith(FOLDER_NOT_FOUND_PREFIX)
                      ? STRINGS.files.notFound(rootState.reason.slice(FOLDER_NOT_FOUND_PREFIX.length))
                      : STRINGS.files.cantRead(rootState.reason)}
                  </span>
                  <Button type="button" className="compact" onPress={() => restoreRef.current()}>
                    {STRINGS.files.tryAgain}
                  </Button>
                </div>
              ) : failed !== null ? (
                <Banner tone="error" role="alert">
                  <span>{STRINGS.files.searchFailed(failed)}</span>{' '}
                  <Button
                    type="button"
                    className="compact"
                    onPress={() => {
                      setFailed(null);
                      setSearching(true);
                      searchInput.current?.focus();
                      void runSearch();
                    }}
                  >
                    {STRINGS.files.retrySearch}
                  </Button>
                </Banner>
              ) : rootState?.kind === 'loading' || rootState === undefined ? (
                <div className="files-panel__skeleton" role="status" aria-label={STRINGS.files.loading}>
                  <span /> <span /> <span />
                </div>
              ) : results !== null && rows.length === 0 ? null : (
                <div
                  ref={treeRef}
                  role="tree"
                  aria-label={STRINGS.files.treeLabel}
                  className="files-tree files-tree--marks"
                  onKeyDown={onTreeKey}
                  aria-multiselectable="true"
                >
                  {rows.map((row) => {
                    if (row.type === 'loading') {
                      return (
                        <div key={row.key} role="presentation" className="files-row files-row--status" style={{ paddingInlineStart: `${row.level * 16}px` }}>
                          {STRINGS.files.loading}
                        </div>
                      );
                    }
                    if (row.type === 'empty') {
                      return (
                        <div key={row.key} role="presentation" className="files-row files-row--status files-row--dim" style={{ paddingInlineStart: `${row.level * 16}px` }}>
                          {STRINGS.files.empty}
                        </div>
                      );
                    }
                    if (row.type === 'error') {
                      return (
                        <div key={row.key} role="presentation" className="files-row files-row--status" style={{ paddingInlineStart: `${row.level * 16}px` }}>
                          <span>{STRINGS.files.cantRead(row.reason)}</span>{' '}
                          <Button type="button" className="compact" onPress={() => void readFolder(row.parent)}>
                            {STRINGS.files.tryAgain}
                          </Button>
                        </div>
                      );
                    }
                    const { entry } = row;
                    const isSelected = selected.includes(entry.path);
                    const isDir = entry.kind === 'directory';
                    const mark = rowMark(changes.marks, entry);
                    return (
                      <div
                        key={row.key}
                        role="treeitem"
                        data-path={entry.path}
                        aria-level={row.level}
                        aria-expanded={isDir ? row.expanded : undefined}
                        aria-selected={isSelected}
                        aria-label={entryAccessibleName(entry, mark)}
                        tabIndex={focusable(entry.path) ? 0 : -1}
                        title={entry.name}
                        draggable={session}
                        onDragStart={(e) => onDragStart(e, row)}
                        onClick={(e) => onRowClick(e, row)}
                        onDoubleClick={() => toggleRow(row)}
                        onFocus={() => setFocusPath(entry.path)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setFocusPath(entry.path);
                          if (!selected.includes(entry.path)) selectOnly(entry.path);
                          menu.openAtPoint(e.clientX, e.clientY, e.currentTarget);
                        }}
                        className={[
                          'files-row',
                          'files-row--tree',
                          isSelected ? 'is-selected' : null,
                          entry.ignored ? 'files-row--ignored' : null,
                        ].filter(Boolean).join(' ')}
                        style={{ '--files-indent': `${row.level * 16}px` } as CSSProperties}
                      >
                        {isDir ? (
                          <span
                            className="files-row__chevron"
                            aria-hidden="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleRow(row);
                            }}
                          >
                            {refreshing && dirs[entry.path]?.kind === 'loading' ? <Icon name="spinner" /> : <Icon name={row.expanded ? 'chevron-down' : 'chevron-right'} />}
                          </span>
                        ) : null}
                        <Icon name={entry.kind === 'directory' ? 'folder' : entry.kind === 'symlink' ? 'link' : 'file'} />
                        <span className="files-row__name">{entry.name}</span>
                        {mark !== null ? (
                          // Not a control: a click on it is a click on the row. Its meaning is in the row's name.
                          <span className={mark.kind === 'file' ? 'chip chip--square files-row__mark' : 'chip files-row__mark'} aria-hidden="true" title={mark.tooltip}>
                            {mark.text}
                          </span>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        }
      />
      <Menu menu={menu} label={STRINGS.files.region(name)} items={menuItems} />
      {fileNotes.footer}
    </div>
  );
}
