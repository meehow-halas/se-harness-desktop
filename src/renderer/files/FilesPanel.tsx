import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { FileEntryDto, ShellScopeDto } from '../../shared/api';
import type { RevealRequest } from '../../shared/revealPath';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Menu, useMenu, type MenuItem } from '../ui/Menu';
import { STRINGS } from '../projects/strings';
import { FilePreviewer } from './FilePreviewer';
import type { ReviewNotesApi } from '../notes/useReviewNotes';
import { ReviewNotesBar } from '../notes/ReviewNotesBar';
import { insertNotesThroughGate } from '../notes/insertNotes';
import { isArtifactRef, isForeignNote, refLabel, type NoteRef, type ReviewNote } from '../../shared/reviewNotes';
import { FilesSplit } from './FilesSplit';
import { refreshStaleNotes, type SourceState } from './filesStale';
import { terminalDirectoryOf } from './terminalTarget';
import { viewScopeKey } from '../worktrees/viewKey';
import { ForeignWorktreeBar, WorktreeSelect } from '../worktrees/WorktreeSelect';
import type { WorktreeEntryDto } from '../../shared/worktrees';
import { filesViewState, setFilesFolders, setFilesPreview } from '../worktrees/viewState';
import {
  FILES_DRAG_TYPE,
  FOLDER_NOT_FOUND_PREFIX,
  entryAccessibleName,
  flattenRows,
  sortEntries,
  type DirState,
  type TreeRow,
} from './filesModel';

// Message without the IPC wrapper Electron adds to a rejected invoke.
function reasonOf(err: unknown): string {
  // Electron prefixes the main error with its class name (`FolderNotFoundError: ...`), so any `...Error: ` is stripped (062).
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '') : String(err);
}

// The Files tree (031). Read-only: it lists folders when they are expanded and never writes. Every row's item menu
// (046) starts with "Open in terminal". `mode` 'session' adds "Insert path into session" (Enter, item menu, drag to the
// harness); 'scope' (workspace, project) has none of those.
// One instance per view key (062): a new scope is a new mount, so no state of the previous scope is ever shown or saved.
export function FilesPanel(props: Parameters<typeof FilesPanelBody>[0]) {
  return <FilesPanelBody key={viewScopeKey(props.scope, props.worktree ?? null)} {...props} />;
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
}: {
  scope: ShellScopeDto;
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
}) {
  const key = viewScopeKey(scope, worktree);
  const [dirs, setDirs] = useState<Record<string, DirState | undefined>>({});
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
  // The latest notes for callbacks that run after an await.
  const notesRef = useRef<ReviewNote[] | undefined>(undefined);
  notesRef.current = notes?.state.notes;
  // The live input status, the in-flight insertion and the stale-check queue (059).
  const statusRef = useRef(inputStatus);
  statusRef.current = inputStatus;
  const insertingRef = useRef(false);
  const staleQueueRef = useRef<Promise<void>>(Promise.resolve());
  // The message for a reveal that could not show its file (054). Cleared by the next selection of a file.
  const [notice, setNotice] = useState<string | null>(null);
  // The file a reveal selected; focus moves to its row once the row is rendered.
  const pendingFocus = useRef<string | null>(null);
  // The expanded set for the watcher and the change listener, which run outside the render.
  const expandedRef = useRef(expanded);
  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);
  const menu = useMenu();
  const session = mode === 'session';

  useEffect(() => {
    setFilesFolders(key, [...expanded]);
  }, [key, expanded]);

  // The one place the previewed file changes: it is also remembered for this view (062).
  function choosePreview(entry: FileEntryDto | null): void {
    setPreviewEntry(entry);
    setFilesPreview(key, entry);
  }

  // Reads one folder. Returns its read state, so a caller can act on the result (refresh, restore).
  const readFolder = useCallback(
    async (path: string): Promise<DirState> => {
      setDirs((d) => ({ ...d, [path]: { kind: 'loading' } }));
      let next: DirState;
      try {
        next = { kind: 'loaded', entries: sortEntries(await window.seh.files.list(scope, path, worktree)) };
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
    void readFolder('').then((state) => {
      if (cancelled || state.kind !== 'loaded') return;
      void window.seh.files.watch(scope, '', worktree).catch(() => undefined);
      for (const path of remembered.folders) {
        void readFolder(path).then((restored) => {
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
            void window.seh.files.watch(scope, path, worktree).catch(() => undefined);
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
        else void readFolder(parent).then(check);
      }
    });
    // A change in a watched folder re-reads that folder (031: appears without a manual refresh).
    const stop = window.seh.files.onChanged((event) => {
      if (event.scopeKey !== key) return;
      if (event.path === '' || expandedRef.current.has(event.path)) void readFolder(event.path);
    });
    return () => {
      cancelled = true;
      stop();
      // Hiding the pane or leaving the view releases every watch (031 architecture).
      for (const path of ['', ...expandedRef.current]) void window.seh.files.unwatch(scope, path, worktree).catch(() => undefined);
    };
    // The scope is the key: a new scope gets a new panel from the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const rows = flattenRows(dirs, expanded);
  const entryRows = rows.filter((r): r is Extract<TreeRow, { type: 'entry' }> => r.type === 'entry');
  const rootState = dirs[''];

  function expand(path: string) {
    setExpanded((set) => new Set(set).add(path));
    void readFolder(path).then((state) => {
      if (state.kind === 'loaded') void window.seh.files.watch(scope, path, worktree).catch(() => undefined);
    });
  }

  function collapse(path: string) {
    setExpanded((set) => {
      const copy = new Set(set);
      copy.delete(path);
      return copy;
    });
    void window.seh.files.unwatch(scope, path, worktree).catch(() => undefined);
  }

  // Refresh re-reads the root and every expanded folder; a selected item that no longer exists is dropped.
  async function refresh() {
    setRefreshing(true);
    const paths = ['', ...expanded];
    const results = await Promise.all(paths.map((p) => readFolder(p)));
    const existing = new Set<string>();
    const unreadable = new Set<string>();
    results.forEach((state, i) => {
      if (state.kind === 'loaded') for (const e of state.entries) existing.add(e.path);
      if (state.kind === 'error') unreadable.add(paths[i]);
    });
    // An item under a folder that could not be read is kept: the read failed, the item was not removed.
    setSelected((list) =>
      list.filter((p) => existing.has(p) || unreadable.has(p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')),
    );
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
      const rel = await window.seh.files.relativeTo(scope, reveal.absolutePath, worktree).catch(() => null);
      if (cancelled) return settle();
      if (rel === null || rel === '') return fail();
      const segments = rel.split('/');
      const toExpand: string[] = [];
      let folder = '';
      let state = await readFolder('');
      for (const segment of segments.slice(0, -1)) {
        if (cancelled || state.kind !== 'loaded') return fail();
        // A constant per step: the state updater runs later and must not see the next step's folder.
        const dir = folder === '' ? segment : `${folder}/${segment}`;
        folder = dir;
        toExpand.push(dir);
        state = await readFolder(dir);
      }
      if (cancelled) return settle();
      if (state.kind !== 'loaded') return fail();
      const entry = state.entries.find((e) => e.path === rel);
      if (entry === undefined) return fail();
      setNotice(null);
      setExpanded((set) => new Set([...set, ...toExpand]));
      for (const dir of toExpand) void window.seh.files.watch(scope, dir, worktree).catch(() => undefined);
      pendingFocus.current = rel;
      selectOnly(rel);
      previewIfFile(entry);
      // A note's reveal opens the note's view (Raw for JSON, as a jump does), so the note can be placed (062 fix).
      if (reveal.ref !== undefined) {
        jumpTokenRef.current += 1;
        setJump({ ref: reveal.ref, token: jumpTokenRef.current });
      }
      settle();
    })();
    return () => {
      cancelled = true;
    };
    // The request is the trigger; the handlers read the current scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal, key]);

  // Moves focus to the revealed row once it exists (after the remount and the folder reads).
  useEffect(() => {
    const rel = pendingFocus.current;
    if (rel === null) return;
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
    const ghost = document.createElement('div');
    ghost.className = 'files-drag-image';
    ghost.textContent = items.length === 1 ? items[0].name : STRINGS.files.selectedCount(items.length);
    document.body.appendChild(ghost);
    e.dataTransfer.setDragImage(ghost, 8, 8);
    requestAnimationFrame(() => ghost.remove());
  }

  // The session's review notes in Files (059): the shared bar, insertion through the harness with the same gate as Changes.
  const [barWarning, setBarWarning] = useState<{ text: string; tone: 'blocked' | 'warning' } | null>(null);
  const [focusReq, setFocusReq] = useState<{ ids: string[]; token: number; edit?: boolean } | null>(null);
  const focusTokenRef = useRef(0);
  // A jump from the shared list (059): the file opens, then the previewer places the note.
  const [jump, setJump] = useState<{ ref: NoteRef; token: number } | null>(null);
  // A note with several places: its reference opens this menu (059).
  const [jumpRefs, setJumpRefs] = useState<NoteRef[]>([]);
  // The note hovered in the list or on a marker: its lines are tinted in the preview (059).
  const [hoverIds, setHoverIds] = useState<string[]>([]);
  const hoverRefs = useMemo<NoteRef[]>(
    () => (session && notes !== undefined && previewEntry !== null ? hoverRefsFor(notes.state.notes, hoverIds, previewEntry.absolutePath) : NO_REFS),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notes?.state.notes, hoverIds, previewEntry?.absolutePath, session],
  );
  const jumpMenu = useMenu();
  const jumpTokenRef = useRef(0);

  // Opens the note's file at its place. A file that cannot be read is "File not found" and nothing opens (059).
  async function jumpToRef(ref: NoteRef): Promise<void> {
    if (notes === undefined) return;
    if (isArtifactRef(ref)) {
      onOpenArtifact?.(ref);
      return;
    }
    // A path outside the session folder is absolute: POSIX, Windows drive or UNC form.
    if (/^([a-zA-Z]:[\\/]|[\\/])/.test(ref.path)) {
      setBarWarning({ text: STRINGS.review.jumpOutside, tone: 'warning' });
      return;
    }
    // Taken before the read: a later jump supersedes this one, even when this read finishes last.
    jumpTokenRef.current += 1;
    const token = jumpTokenRef.current;
    try {
      await window.seh.files.readPreview(scope, ref.path, worktree);
    } catch {
      if (token === jumpTokenRef.current) setBarWarning({ text: STRINGS.review.fileNotFound, tone: 'warning' });
      return;
    }
    if (token !== jumpTokenRef.current) return;
    setBarWarning(null);
    const name = ref.path.slice(ref.path.lastIndexOf('/') + 1);
    choosePreview({ name, path: ref.path, absolutePath: ref.absolutePath, kind: 'file', ignored: false });
    setJump({ ref, token });
  }

  // A note's reference was pressed: one place jumps; several open the menu of places (as in Changes).
  function onJumpNote(note: ReviewNote, anchor: HTMLElement | null): void {
    if (note.refs.length === 1) {
      void jumpToRef(note.refs[0]);
      return;
    }
    setJumpRefs(note.refs);
    if (anchor !== null) jumpMenu.toggleFrom(anchor);
  }

  // Escape in the list returns focus to the preview marker of that note, when one is shown (059).
  function returnToMarker(id: string | null): void {
    if (id === null) return;
    const markers = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('.files-preview__marker') ?? []);
    const marker = markers.find((el) => (el.dataset.noteIds ?? '').split(' ').includes(id));
    marker?.focus();
  }

  // A marker in the preview: the list expands and focuses those notes (059).
  function focusNotes(ids: string[]): void {
    if (ids.length === 0) return;
    focusTokenRef.current += 1;
    setFocusReq({ ids, token: focusTokenRef.current });
  }

  // A marker's Edit: the list expands and the first note opens for editing (060).
  function editNotes(ids: string[]): void {
    if (ids.length === 0) return;
    focusTokenRef.current += 1;
    setFocusReq({ ids: [ids[0]], token: focusTokenRef.current, edit: true });
  }

  // A marker's Delete: the notes it stands for are removed, as in the footer (060).
  function deleteNotes(ids: string[]): void {
    setBarWarning(null);
    notes?.remove(ids);
  }

  // Reads a file of the session's folder for the stale check (059). Outside the folder, or not text: skipped. A file that
  // is gone: missing. Any other failure is skipped too, so a transient error never marks a reference changed.
  async function loadSource(absolutePath: string): Promise<SourceState> {
    const rel = await window.seh.files.relativeTo(scope, absolutePath, worktree).catch(() => null);
    if (rel === null) return { kind: 'skip' };
    try {
      const preview = await window.seh.files.readPreview(scope, rel, worktree);
      return preview.kind === 'text' ? { kind: 'text', lines: preview.text.split('\n') } : { kind: 'skip' };
    } catch (err) {
      return /ENOENT|File not found|FILE_NOT_FOUND/.test(reasonOf(err)) ? { kind: 'missing' } : { kind: 'skip' };
    }
  }

  // Stale checks run one after another: a later result never lands before an earlier one (059).
  function queueStale(task: () => Promise<void>): Promise<void> {
    const next = staleQueueRef.current.then(task);
    staleQueueRef.current = next.catch(() => undefined);
    return next;
  }

  // Writes the references that changed, against the notes as they are now.
  function storeChanged(list: ReviewNote[], fresh: ReviewNote[]): void {
    if (notes === undefined) return;
    fresh.forEach((note, i) => {
      if (note !== list[i]) notes.replaceRefs(note.id, note.refs);
    });
  }

  // Stale check just before insertion, then the gate on the notes and status as they are after the check (059). A second
  // press while one insertion is in flight does nothing.
  async function insertNotes(ids: string[] | null): Promise<void> {
    if (notes === undefined || onInsertText === undefined || insertingRef.current) return;
    insertingRef.current = true;
    try {
      await queueStale(async () => {
        const current = notesRef.current ?? [];
        const list = ids === null ? current : current.filter((n) => ids.includes(n.id));
        const fresh = await refreshStaleNotes(list, loadSource, isForeignNote);
        storeChanged(list, fresh);
        // The notes as they are after the check: a note deleted meanwhile is not inserted; an edited one inserts its
        // current text, with the references the check just gave it.
        const now = notesRef.current ?? [];
        const live = fresh.flatMap((n) => {
          const cur = now.find((c) => c.id === n.id);
          return cur === undefined ? [] : [{ ...cur, refs: n.refs }];
        });
        setBarWarning(insertNotesThroughGate(live, statusRef.current, onInsertText, notes.markInserted).warning);
      });
    } finally {
      insertingRef.current = false;
    }
  }

  // After the shown file is read: the session's notes on that file are checked against its current text (059).
  function checkShownFile(absolutePath: string): void {
    if (notes === undefined) return;
    void queueStale(async () => {
      const current = notesRef.current ?? [];
      const list = current.filter((n) => n.refs.some((r) => r.absolutePath === absolutePath));
      if (list.length === 0) return;
      storeChanged(list, await refreshStaleNotes(list, loadSource, isForeignNote));
    }).catch(() => undefined);
  }

  // The header count button: expands the list and focuses the shown file's first note.
  function focusFirstNoteOfShownFile(): void {
    const shown = previewEntry?.absolutePath;
    if (notes === undefined || shown === undefined) return;
    const first = notes.state.notes.find((n) => n.refs.some((r) => r.absolutePath === shown));
    if (first === undefined) return;
    focusTokenRef.current += 1;
    setFocusReq({ ids: [first.id], token: focusTokenRef.current });
  }

  const menuItems: MenuItem[] = [
    { key: 'terminal', menuKey: 'T', label: STRINGS.files.openInTerminal, onSelect: openTerminalFocused },
    ...(session ? [{ key: 'insert', menuKey: 'I' as const, label: STRINGS.files.insert, onSelect: insertFocused }] : []),
  ];
  const focusable = (path: string) => focusPath === path || (focusPath === null && path === entryRows[0]?.entry.path);

  // The refresh button sits in the toolbar row, at the right edge, as in the Worktrees tab (061).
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

  return (
    <div className="files-panel" ref={panelRef}>
      {session ? (
        <>
          <WorktreeSelect
            scope={scope}
            value={worktree}
            onChange={(path) => onWorktreeChange?.(path)}
            onResolved={setViewEntry}
            vanishedNotice={vanishedNotice}
            onVanished={() => onWorktreeVanished?.()}
            trailing={refreshButton}
          />
          {worktree !== null ? (
            <ForeignWorktreeBar branch={viewEntry?.branch ?? worktree} onBack={() => onWorktreeChange?.(null)} />
          ) : null}
        </>
      ) : (
        <div className="files-panel__head">{refreshButton}</div>
      )}
      <FilesSplit
        preview={
          <FilePreviewer
            scope={scope}
            worktree={worktree}
            entry={previewEntry}
            notes={session ? notes : undefined}
            inputStatus={inputStatus}
            onInsertText={session ? onInsertText : undefined}
            onNotesCount={session ? focusFirstNoteOfShownFile : undefined}
            jump={session ? jump : null}
            onLoaded={session && notes !== undefined ? checkShownFile : undefined}
            onMarkerPress={session ? focusNotes : undefined}
            onMarkerEdit={session ? editNotes : undefined}
            onMarkerDelete={session ? deleteNotes : undefined}
            hover={hoverRefs}
            onMarkerHover={session ? (ids) => setHoverIds(ids ?? []) : undefined}
          />
        }
        tree={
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
            <Button type="button" className="compact" onPress={() => void readFolder('')}>
              {STRINGS.files.tryAgain}
            </Button>
          </div>
        ) : rootState?.kind === 'loading' || rootState === undefined ? (
          <div className="files-panel__skeleton" role="status" aria-label={STRINGS.files.loading}>
            <span /> <span /> <span />
          </div>
        ) : (
          <div
            ref={treeRef}
            role="tree"
            aria-label={STRINGS.files.treeLabel}
            className="files-tree"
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
              return (
                <div
                  key={row.key}
                  role="treeitem"
                  data-path={entry.path}
                  aria-level={row.level}
                  aria-expanded={isDir ? row.expanded : undefined}
                  aria-selected={isSelected}
                  aria-label={entryAccessibleName(entry)}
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
                    isSelected ? 'is-selected' : null,
                    entry.ignored ? 'files-row--ignored' : null,
                  ].filter(Boolean).join(' ')}
                  style={{ paddingInlineStart: `${row.level * 16}px` }}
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
                </div>
              );
            })}
          </div>
        )}
          </div>
        }
      />
      <Menu menu={menu} label={STRINGS.files.region(name)} items={menuItems} />
      {session && notes !== undefined ? (
        <ReviewNotesBar
          notes={notes.state.notes}
          removed={notes.state.removed === null ? null : { kind: notes.state.removed.kind, count: notes.state.removed.entries.length }}
          warning={barWarning}
          focusRequest={focusReq}
          onInsert={insertNotes}
          onEdit={notes.edit}
          onDelete={(ids) => {
            setBarWarning(null);
            notes.remove(ids);
          }}
          onClear={() => {
            setBarWarning(null);
            notes.clear();
          }}
          onRestore={notes.restore}
          onEditorOpen={() => notes?.setComposer(null)}
          onJump={onJumpNote}
          onEscape={returnToMarker}
          onHoverNote={(id) => setHoverIds(id === null ? [] : [id])}
        />
      ) : null}
      {session && notes !== undefined ? (
        <Menu menu={jumpMenu} label={STRINGS.review.jumpMenu} items={jumpRefs.map((r, i) => ({ key: String(i), label: refLabel(r), onSelect: () => void jumpToRef(r) }))} />
      ) : null}
    </div>
  );
}

// A stable empty list for the preview's hover prop (a new array each render would loop its layout effect).
const NO_REFS: NoteRef[] = [];

// The references of the hovered notes that point at the shown file (059 hover highlight).
function hoverRefsFor(notes: ReviewNote[], ids: string[], absolutePath: string): NoteRef[] {
  return notes.filter((n) => ids.includes(n.id)).flatMap((n) => n.refs.filter((r) => r.absolutePath === absolutePath));
}
