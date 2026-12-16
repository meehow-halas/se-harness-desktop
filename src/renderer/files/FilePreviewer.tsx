import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { FileEntryDto, FilePreviewDto, ShellScopeDto } from '../../shared/api';
import { matchShortcut, platformOf } from '../../shared/shortcuts';
import { fileNoteCount, refLabel, type NoteRef, type ReviewNote } from '../../shared/reviewNotes';
import { insertNotesThroughGate } from '../notes/insertNotes';
import { mayOpenComposer } from '../notes/editorGuard';
import { markGroups } from './fileMarks';
import { csvRowsRef, fileRef, markdownBlockRef, sourceLinesRef } from '../../shared/filesReviewNotes';
import { isMacPlatform } from '../terminal/chords';
import { Button } from '../ui/Button';
import { DataTable } from '../ui/DataTable';
import { Icon, type IconName } from '../ui/Icon';
import { STRINGS } from '../projects/strings';
import { NoteComposer } from '../notes/NoteComposer';
import { useNoteChipMenu } from '../notes/noteChipMenu';
import type { ReviewNotesApi } from '../notes/useReviewNotes';
import { csvTableModel } from './csvTable';
import { highlightCode } from './codeHighlight';
import { renderMarkdown } from './markdownPreview';
import { prettyJson } from './jsonView';
import { textPreviewKindFor } from './previewKind';
import { viewScopeKey } from '../worktrees/viewKey';

// A stable empty list: a new array each render would re-run the layout effects that depend on it.
const NO_REFS: NoteRef[] = [];

// The Files previewer (032). Read-only: one file at a time, loaded through files.readPreview. Stale results are dropped
// by request id; a change on disk re-reads the shown file silently, keeping the view and the scroll position.
// Review notes (059): in the session Files preview, Cmd/Ctrl+L on a shown file opens the note field for the selection
// (or the whole file). The list and the open field are owned above the side pane (useReviewNotes).

const LOADING_DELAY_MS = 150;

type Content =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; data: FilePreviewDto };

type MarkdownView = 'source' | 'formatted';
type JsonView = 'pretty' | 'raw';
type CsvView = 'table' | 'raw';

function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parentOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

export function FilePreviewer({
  scope,
  worktree = null,
  entry,
  notes,
  inputStatus,
  onInsertText,
  onNotesCount,
  jump = null,
  onLoaded,
  hover = NO_REFS,
  onMarkerHover,
  onMarkerPress,
  onMarkerEdit,
  onMarkerDelete,
}: {
  scope: ShellScopeDto;
  // The chosen worktree's path (061); null is the scope's root.
  worktree?: string | null;
  entry: FileEntryDto | null;
  // The session's review notes (059). Absent in workspace and project Files: no note action there.
  notes?: ReviewNotesApi;
  inputStatus?: string;
  onInsertText?(text: string): void;
  // The header count was pressed: the list expands and focuses the shown file's first note.
  onNotesCount?(): void;
  // A jump from the shared list (059): the file opens at the note's place.
  jump?: { ref: NoteRef; token: number } | null;
  // The shown file was read (its text is current): notes on it are checked.
  onLoaded?(absolutePath: string): void;
  // References of the note hovered in the list (or a marker): their places are tinted (059).
  hover?: NoteRef[];
  // A marker was hovered (ids) or left (null).
  onMarkerHover?(ids: string[] | null): void;
  // A marker was pressed: the list expands and focuses its notes.
  onMarkerPress?(ids: string[]): void;
  // A marker's context menu: Edit opens the first note for editing, Delete removes the notes it stands for.
  onMarkerEdit?(ids: string[]): void;
  onMarkerDelete?(ids: string[]): void;
}) {
  // A change on disk while a selection or the note field exists is held: "Changed, refresh" shows instead (059).
  // The file path whose change was held (null: none). Only a held change of the shown file is shown (059).
  const [changedPath, setChangedPath] = useState<string | null>(null);
  const changed = changedPath !== null && changedPath === entry?.path;
  const [content, setContent] = useState<Content>({ state: 'idle' });
  // The shown file was read: the session's notes on it are checked against it (059, stale check after refresh).
  useEffect(() => {
    if (content.state === 'ready' && entry !== null) onLoaded?.(entry.absolutePath);
    // Runs once per loaded content, not on every callback identity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content]);
  const [showLoading, setShowLoading] = useState(false);
  const [markdownView, setMarkdownView] = useState<MarkdownView>('formatted');
  const [jsonView, setJsonView] = useState<JsonView>('pretty');
  const [csvView, setCsvView] = useState<CsvView>('table');
  const [noteNotice, setNoteNotice] = useState<string | null>(null);
  const requestRef = useRef(0);
  const loadingTimerRef = useRef<number | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const scopeKey = viewScopeKey(scope, worktree);
  const entryPath = entry?.path ?? null;

  // Loads the shown file. `silent` keeps the current content on screen (a refresh after a change on disk).
  const clearLoadingTimer = () => {
    if (loadingTimerRef.current !== null) window.clearTimeout(loadingTimerRef.current);
    loadingTimerRef.current = null;
  };

  const load = async (path: string, silent: boolean) => {
    const id = requestRef.current + 1;
    requestRef.current = id;
    clearLoadingTimer();
    if (!silent) {
      setShowLoading(false);
      setContent({ state: 'loading' });
      // Each request arms its own delay: the loading text appears only if this request is still pending after 150 ms.
      loadingTimerRef.current = window.setTimeout(() => {
        if (requestRef.current === id) setShowLoading(true);
      }, LOADING_DELAY_MS);
    }
    try {
      const data = await window.seh.files.readPreview(scope, path, worktree);
      if (requestRef.current !== id) return;
      clearLoadingTimer();
      setContent({ state: 'ready', data });
    } catch (err) {
      if (requestRef.current !== id) return;
      clearLoadingTimer();
      // A file that is gone (opened, or removed while shown): "File not found", and the notes on it stay (059).
      setContent({ state: 'error', message: /^(?:\w+: )?(?:File not found|ENOENT)/.test(reasonOf(err)) ? STRINGS.review.fileNotFound : reasonOf(err) });
    }
  };

  useEffect(() => {
    if (entryPath === null) {
      requestRef.current += 1;
      setContent({ state: 'idle' });
      return;
    }
    void load(entryPath, false);
    // `load` reads the latest scope through the closure of this effect's render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, entryPath]);

  // Stop a pending loading timer when the previewer unmounts.
  useEffect(() => () => clearLoadingTimer(), []);

  // A change in the shown file's folder re-reads the file in place (032 D5), unless the preview is frozen (059).
  useEffect(() => {
    if (entryPath === null) return;
    const folder = parentOf(entryPath);
    return window.seh.files.onChanged((event) => {
      if (event.scopeKey !== scopeKey || event.path !== folder) return;
      if (isFrozen()) setChangedPath(entryPath);
      else void load(entryPath, true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, entryPath]);

  // Frozen while a note field is open or a selection is in the preview (059). Unfreezing with a held change refreshes it.
  const composerOpen = notes?.composer !== null && notes?.composer !== undefined;
  // The held path, read synchronously: two selection events before a render cannot read the file twice.
  const heldRef = useRef<string | null>(null);
  heldRef.current = changedPath;
  useEffect(() => {
    const unfreezeCheck = () => {
      const held = heldRef.current;
      if (held === null || held !== entryRef.current?.path || isFrozen()) return;
      heldRef.current = null;
      setChangedPath(null);
      void load(held, true);
    };
    document.addEventListener('selectionchange', unfreezeCheck);
    unfreezeCheck();
    return () => document.removeEventListener('selectionchange', unfreezeCheck);
    // isFrozen and load read refs and the latest state of this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composerOpen, changedPath]);
  // A held change belongs to its file: switching the shown file drops it.
  useEffect(() => {
    setChangedPath(null);
  }, [scopeKey, entryPath]);

  // Marks and jump (059). Marks are measured from the rendered view after each change that moves them.
  const [marks, setMarks] = useState<Mark[]>([]);
  const [highlight, setHighlight] = useState<Box | null>(null);
  const [hoverBoxes, setHoverBoxes] = useState<Box[]>([]);
  useLayoutEffect(() => {
    const root = hostRef.current?.querySelector<HTMLElement>('.files-preview');
    if (root === null || root === undefined || hover.length === 0) {
      setHoverBoxes([]);
      return;
    }
    setHoverBoxes(hover.map((r) => jumpBox(root, r)).filter((b): b is Box => b !== null));
    // Measured with the marks: the same views, the same geometry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hover, content, markdownView, jsonView, csvView]);
  const [pendingJump, setPendingJump] = useState<{ ref: NoteRef; token: number } | null>(null);
  useLayoutEffect(() => {
    const root = hostRef.current?.querySelector<HTMLElement>('.files-preview');
    setMarks(root && entry ? measureMarks(root, notes?.state.notes ?? [], entry.absolutePath) : []);
    // Measured after each render that changes what is shown or marked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, markdownView, jsonView, csvView, notes?.state.notes, entryPath]);
  // A resize moves the text (Markdown reflows, CSV columns change width): the marks are measured again.
  useEffect(() => {
    const remeasure = () => {
      const root = hostRef.current?.querySelector<HTMLElement>('.files-preview');
      const current = notesRef.current;
      const shown = entryRef.current;
      if (root === null || root === undefined || shown === null || current === undefined) return;
      setMarks(measureMarks(root, current.state.notes, shown.absolutePath));
    };
    window.addEventListener('resize', remeasure);
    const contentEl = hostRef.current?.querySelector<HTMLElement>('.files-preview__content');
    const observer = contentEl && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(remeasure) : null;
    if (contentEl && observer) observer.observe(contentEl);
    return () => {
      window.removeEventListener('resize', remeasure);
      observer?.disconnect();
    };
    // Observes the content element present after each measured render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, markdownView, jsonView, csvView, entryPath]);
  // A jump: switch to a view that can place the note, then wait for it, scroll there, highlight it and focus the preview.
  useLayoutEffect(() => {
    if (jump === null || entry === null || jump.ref.absolutePath !== entry.absolutePath) return;
    setPendingJump({ ref: jump.ref, token: jump.token });
    const kind = jump.ref.kind ?? 'lines';
    const kindOfShown = textPreviewKindFor(entry.name);
    if (kind === 'markdown') setMarkdownView('formatted');
    else if (kind === 'json') setJsonView('raw');
    else if (kind === 'csv') setCsvView('table');
    else if (kind === 'lines' && kindOfShown === 'markdown') setMarkdownView('source');
    else if (kind === 'lines' && kindOfShown === 'json') setJsonView('raw');
    else if (kind === 'lines' && kindOfShown === 'csv') setCsvView('raw');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.token]);
  useLayoutEffect(() => {
    if (pendingJump === null || entry === null) return;
    // A jump belongs to its file: opening another file while it waits drops it.
    if (pendingJump.ref.absolutePath !== entry.absolutePath) {
      setPendingJump(null);
      return;
    }
    const root = hostRef.current?.querySelector<HTMLElement>('.files-preview');
    const contentEl = root?.querySelector<HTMLElement>('.files-preview__content');
    if (root === null || root === undefined || contentEl === null || contentEl === undefined) return;
    const view = root.dataset.view ?? '';
    if (view === 'loading' || view === 'idle') return;
    // A view with no place to show the note (error, too large or binary, image) ends the jump here.
    if (view === 'error' || view === 'none' || view === 'image') {
      setPendingJump(null);
      return;
    }
    const want = viewForRef(pendingJump.ref, textPreviewKindFor(entry.name));
    if (want !== 'any' && view !== want) return;
    const target = jumpBox(root, pendingJump.ref);
    if (target !== null) {
      contentEl.scrollTop = Math.max(target.top - 24, 0);
      setHighlight(target);
    }
    contentEl.focus();
    setPendingJump(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingJump, content, markdownView, jsonView, csvView]);
  // The highlight lasts two seconds (059): outline plus tint, not colour alone.
  useEffect(() => {
    if (highlight === null) return;
    const timer = window.setTimeout(() => setHighlight(null), 2000);
    return () => window.clearTimeout(timer);
  }, [highlight]);
  const overlay = (
    <MarkLayer
      marks={marks}
      highlight={highlight}
      hoverBoxes={hoverBoxes}
      onPress={(ids) => onMarkerPress?.(ids)}
      onHover={(ids) => onMarkerHover?.(ids)}
      onEdit={onMarkerEdit}
      onDelete={onMarkerDelete}
    />
  );

  // True while the preview must not refresh: a note field is open, or a selection lies in the preview.
  function isFrozen(): boolean {
    if (notesRef.current?.composer) return true;
    const root = hostRef.current?.querySelector<HTMLElement>('.files-preview');
    const sel = window.getSelection();
    return root !== null && root !== undefined && sel !== null && sel.rangeCount > 0 && !sel.isCollapsed && root.contains(sel.anchorNode);
  }

  // A view switch clears the selection only; the note field, its text and its remembered code stay (059).
  function switchView<T>(set: (value: T) => void): (value: T) => void {
    return (value: T) => {
      window.getSelection()?.removeAllRanges();
      set(value);
    };
  }

  // Cmd/Ctrl+L (059): a window listener, acting only when focus or the selection is inside this preview, once per press.
  // Another editable field or the terminal with focus keeps the chord.
  const composerAnchorRef = useRef<Range | null>(null);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const entryRef = useRef(entry);
  entryRef.current = entry;
  useEffect(() => {
    const onWindowKey = (e: globalThis.KeyboardEvent) => {
      if (matchShortcut(e, platformOf(isMacPlatform()))?.action !== 'addReviewNote') return;
      const host = hostRef.current;
      const current = notesRef.current;
      if (host === null || current === undefined || current.composer !== null) return;
      const root = host.querySelector<HTMLElement>('.files-preview');
      const shown = entryRef.current;
      if (root === null || shown === null) return;
      const active = document.activeElement;
      const elsewhereEditable = active !== null && !root.contains(active) && (active.matches('input, textarea, [contenteditable="true"]') || active.closest('.xterm') !== null);
      if (elsewhereEditable) return;
      const sel = window.getSelection();
      const selectedHere = sel !== null && sel.rangeCount > 0 && root.contains(sel.anchorNode);
      if (!root.contains(active) && !selectedHere) return;
      // Nothing stable to reference while loading, on a read error, or with no open file: the chord does nothing.
      const view = root.dataset.view ?? '';
      if (view === '' || view === 'loading' || view === 'error') return;
      e.preventDefault();
      void openNote(root, shown, view, sel);
    };
    window.addEventListener('keydown', onWindowKey);
    return () => window.removeEventListener('keydown', onWindowKey);
    // openNote reads only refs and the DOM; the listener follows the mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Builds the reference of the selection in the view shown, opens the note field at it. No selection: the whole file.
  async function openNote(root: HTMLElement, shown: FileEntryDto, view: string, sel: Selection | null): Promise<void> {
    const current = notesRef.current;
    if (current === undefined) return;
    // Pretty JSON has no source lines: no note there, and no whole-file note either (061 decision).
    if (view === 'json-pretty') {
      setNoteNotice(STRINGS.files.jsonNoteInRaw);
      return;
    }
    // 060: the field stays at the selection's start after the focus moves into it (it collapses the selection).
    composerAnchorRef.current = sel !== null && sel.rangeCount > 0 && !sel.isCollapsed ? sel.getRangeAt(0).cloneRange() : null;
    const absolute = shown.absolutePath;
    const built = selectionRef(root, view, shown, sel);
    const ref = built ?? fileRef({ path: shown.path, absolutePath: absolute });
    const display = await displayPath(absolute);
    const named: NoteRef = { ...ref, path: display };
    const position = positionFor(root);
    if (!mayOpenComposer()) return;
    setNoteNotice(null);
    current.setComposer({ refs: [named], position, returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null, headerIndex: -1, anchor: null });
  }

  async function displayPath(absolute: string): Promise<string> {
    const rel = await window.seh.files.relativeTo(scopeRef.current, absolute, worktree).catch(() => null);
    return rel ?? absolute;
  }

  // The reference of the selection inside the shown view, or null when there is no selection in the content (whole file).
  function selectionRef(root: HTMLElement, view: string, shown: FileEntryDto, sel: Selection | null): NoteRef | null {
    if (sel === null || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    const absolute = shown.absolutePath;
    const path = shown.path;
    try {
      if (view === 'markdown-formatted') {
        const hits = Array.from(root.querySelectorAll<HTMLElement>('[data-src-start]')).filter((el) => range.intersectsNode(el));
        // A block that wraps a selected block is left out unless the selection covers its own text (a list item with
        // text before a nested list keeps that text's line). A list or quote has no own text and is left out.
        // Whitespace between items is not the block's text: only a text node with words counts.
        const ownTextSelected = (el: HTMLElement): boolean =>
          Array.from(el.childNodes).some(
            (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '' && range.intersectsNode(node),
          );
        const blocks = hits
          .filter((el) => !hits.some((other) => other !== el && el.contains(other)) || ownTextSelected(el))
          .map((el): [number, number] => [Number(el.dataset.srcStart) - 1, Number(el.dataset.srcEnd)]);
        if (blocks.length === 0) return null;
        return markdownBlockRef({ path, absolutePath: absolute, blocks, text: sel.toString() });
      }
      if (view === 'csv-table') {
        const rows = Array.from(root.querySelectorAll<HTMLTableRowElement>('tbody tr'))
          .filter((tr) => range.intersectsNode(tr))
          .map((tr) => {
            const cells = Array.from(tr.querySelectorAll('td')).map((td) => td.textContent ?? '');
            return { number: Number(cells[0]), text: cells.slice(1).join(', ') };
          });
        if (rows.length === 0) return null;
        return csvRowsRef({ path, absolutePath: absolute, rows });
      }
      // Pretty has no source lines, so a note on JSON is made in Raw only (061 decision).
      if (view === 'json-pretty') return null;
      if (view === 'source' || view === 'text' || view === 'code' || view === 'json-raw' || view === 'markdown-source' || view === 'csv-raw') {
        const pre = root.querySelector<HTMLElement>('.files-preview__text');
        if (pre === null || !pre.contains(range.startContainer) || !pre.contains(range.endContainer)) return null;
        const text = pre.textContent ?? '';
        const startOff = offsetWithin(pre, range.startContainer, range.startOffset);
        const endOff = offsetWithin(pre, range.endContainer, range.endOffset);
        if (endOff <= startOff) return null;
        const startLine = countLines(text.slice(0, startOff)) + 1;
        // A selection that ends right after a line break ends on that line, not the next one.
        const endLine = countLines(text.slice(0, endOff)) + (text[endOff - 1] === '\n' ? 0 : 1);
        return sourceLinesRef({ path, absolutePath: absolute, startLine, endLine: Math.max(startLine, endLine), text: text.slice(startOff, endOff) });
      }
    } catch {
      // A reference that cannot be built from this selection falls back to the whole file.
      return null;
    }
    return null;
  }

  // Where the note field sits, in viewport pixels (it is fixed-positioned): below the selection's end, above it when
  // there is no room below, and kept inside the viewport horizontally. With no selection, at the preview's top edge.
  function startRectOf(range: Range): DOMRect {
    const start = range.cloneRange();
    start.collapse(true);
    return start.getBoundingClientRect();
  }

  // 060: a selection is anchored at its start (a collapsed range there), not at its end. The range kept when the field
  // opened is used: the focus in the field collapses the live selection.
  function positionFor(root: HTMLElement): { left: number; top: number } {
    const sel = window.getSelection();
    const live = sel !== null && sel.rangeCount > 0 && !sel.isCollapsed ? sel.getRangeAt(0) : null;
    const range = composerAnchorRef.current ?? live;
    const rect = range !== null ? startRectOf(range) : root.getBoundingClientRect();
    const height = 160;
    const width = 320;
    const gap = 8;
    const left = Math.min(Math.max(rect.left, 0), Math.max(window.innerWidth - width, 0));
    // Below the selection when there is room; else above it; else at the bottom edge of the pane (059: 8 px gap).
    const below = rect.bottom + gap;
    const above = rect.top - height - gap;
    const top = below + height <= window.innerHeight ? below : above >= 0 ? above : Math.max(window.innerHeight - height - gap, 0);
    return { left, top };
  }

  // The open note field follows the selection on scroll and resize (059, as 058).
  useEffect(() => {
    if (!composerOpen) return;
    const follow = () => {
      const current = notesRef.current;
      const c = current?.composer;
      const root = hostRef.current?.querySelector<HTMLElement>('.files-preview');
      if (current === undefined || c === null || c === undefined || root === null || root === undefined) return;
      const next = positionFor(root);
      if (next.left !== c.position.left || next.top !== c.position.top) current.setComposer({ ...c, position: next });
    };
    window.addEventListener('scroll', follow, { capture: true, passive: true });
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow, { capture: true });
      window.removeEventListener('resize', follow);
    };
    // positionFor reads only the DOM and window; the listeners follow the open state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composerOpen]);

  function addNote(insert: boolean): void {
    const current = notesRef.current;
    const composer = current?.composer;
    if (current === undefined || composer === null || composer === undefined) return;
    const note: ReviewNote = { id: crypto.randomUUID(), text: current.draft, refs: composer.refs, worktree };
    const list = [...current.state.notes, note];
    current.add(note);
    current.setDraft('');
    current.setComposer(null);
    composerAnchorRef.current = null;
    setNoteNotice(null);
    if (!insert || onInsertText === undefined) return;
    const result = insertNotesThroughGate(list, inputStatus, onInsertText, current.markInserted);
    setNoteNotice(result.warning?.text ?? null);
  }

  function cancelNote(): void {
    composerAnchorRef.current = null;
    notesRef.current?.setComposer(null);
    notesRef.current?.setDraft('');
  }

  // Render: the content of the shown file, then the note field when one is open.
  return (
    <div ref={hostRef} style={{ display: 'contents' }}>
      <PreviewContent
        entry={entry}
        content={content}
        showLoading={showLoading}
        markdownView={markdownView}
        setMarkdownView={switchView(setMarkdownView)}
        jsonView={jsonView}
        setJsonView={switchView(setJsonView)}
        csvView={csvView}
        setCsvView={switchView(setCsvView)}
        overlay={overlay}
        noteCount={notes !== undefined && entry !== null ? fileNoteCount(notes.state.notes, entry.absolutePath).count : 0}
        onNotesCount={onNotesCount}
        changed={changed}
        onRefresh={() => {
          heldRef.current = null;
          setChangedPath(null);
          if (entryPath !== null) void load(entryPath, true);
        }}
      />
      {notes?.composer ? (
        <NoteComposer
          placement="fixed"
          references={notes.composer.refs.map(refLabel)}
          position={notes.composer.position}
          value={notes.draft}
          shortcutHint={STRINGS.review.hint}
          onChange={(text) => notes.setDraft(text)}
          onAdd={addNote}
          onCancel={cancelNote}
        />
      ) : null}
      {noteNotice !== null ? <p role="status" className="files-preview__strip">{noteNotice}</p> : null}
    </div>
  );
}

function offsetWithin(container: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(container);
  range.setEnd(node, offset);
  return range.toString().length;
}

function countLines(text: string): number {
  let n = 0;
  for (const ch of text) if (ch === '\n') n += 1;
  return n;
}

function PreviewContent({
  entry,
  content,
  showLoading,
  markdownView,
  setMarkdownView,
  jsonView,
  setJsonView,
  csvView,
  setCsvView,
  noteCount,
  onNotesCount,
  changed,
  onRefresh,
  overlay,
}: {
  entry: FileEntryDto | null;
  content: Content;
  showLoading: boolean;
  markdownView: MarkdownView;
  setMarkdownView(view: MarkdownView): void;
  jsonView: JsonView;
  setJsonView(view: JsonView): void;
  csvView: CsvView;
  setCsvView(view: CsvView): void;
  noteCount: number;
  onNotesCount?(): void;
  changed: boolean;
  onRefresh(): void;
  overlay: ReactNode;
}) {
  if (entry === null || content.state === 'idle') {
    return (
      <div className="files-preview files-preview--empty" data-view="idle">
        <p className="files-preview__centered">{STRINGS.files.previewEmpty}</p>
      </div>
    );
  }

  const name = entry.name;
  const kindOfText = textPreviewKindFor(name);
  // The header: the path, the review-note count (a button when there are notes, 059), the held-change refresh, the switches.
  const header = (switches: ReactNode) => (
    <div className="files-preview__header">
      <span className="files-preview__name" title={entry.absolutePath}>{entry.path}</span>
      {onNotesCount !== undefined && noteCount > 0 ? (
        <Button type="button" compact className="files-preview__notes-count" onPress={onNotesCount}>
          {STRINGS.review.count(noteCount)}
        </Button>
      ) : null}
      {changed ? (
        <span role="status" className="files-preview__changed">
          <Button type="button" compact onPress={onRefresh}>
            {STRINGS.review.changedRefresh}
          </Button>
        </span>
      ) : null}
      <div className="files-preview__switch" role="group">{switches}</div>
    </div>
  );
  // An icon-only view switch (032 D2): the accessible name and the tooltip carry the text.
  const switchButton = (label: string, icon: IconName, pressed: boolean, disabled: boolean, onPress: () => void) => (
    <Button
      type="button"
      iconOnly
      className="files-preview__switch-btn"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      isDisabled={disabled}
      onPress={onPress}
    >
      <Icon name={icon} />
    </Button>
  );

  if (content.state === 'loading') {
    return (
      <div className="files-preview" data-view="loading">
        {header(null)}
        <div className="files-preview__content" aria-busy="true" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(name)}>
          {showLoading ? <span className="files-preview__centered">{STRINGS.files.previewLoading}</span> : null}
        </div>
      </div>
    );
  }

  if (content.state === 'error') {
    return (
      <div className="files-preview" data-view="error">
        {header(null)}
        <div className="files-preview__content" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(name)}>
          <p role="alert" className="files-preview__centered">{content.message}</p>
        </div>
      </div>
    );
  }

  const data = content.data;
  if (data.kind === 'image') {
    return (
      <div className="files-preview" data-view="image">
        {header(null)}
        <div className="files-preview__content files-preview__image-area" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(name)}>
          <img className="files-preview__image" src={data.dataUrl} alt={name} />
        </div>
      </div>
    );
  }

  if (data.kind === 'none') {
    return (
      <div className="files-preview" data-view="none">
        {header(null)}
        <div className="files-preview__content files-preview__centered-block" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(name)}>
          <dl className="files-preview__meta">
            <dt>{STRINGS.files.metaName}</dt>
            <dd>{name}</dd>
            <dt>{STRINGS.files.metaSize}</dt>
            <dd>{formatBytes(data.size)}</dd>
            <dt>{STRINGS.files.metaModified}</dt>
            <dd>{new Date(data.mtimeMs).toLocaleString()}</dd>
          </dl>
          <p>{STRINGS.files.noPreview}</p>
          {data.reason === 'too-large' ? <p>{STRINGS.files.tooLarge(formatBytes(data.limit))}</p> : null}
        </div>
      </div>
    );
  }

  // Text content (kind 'text'): the view depends on the file name.
  const text = data.text;

  if (kindOfText === 'markdown') {
    return (
      <div className="files-preview" data-view={markdownView === 'formatted' ? 'markdown-formatted' : 'markdown-source'}>
        {header(
          <>
            {switchButton(STRINGS.files.viewSource, 'view-source', markdownView === 'source', false, () => setMarkdownView('source'))}
            {switchButton(STRINGS.files.viewFormatted, 'view-formatted', markdownView === 'formatted', false, () => setMarkdownView('formatted'))}
          </>,
        )}
        {markdownView === 'formatted' ? (
          <div className="files-preview__content files-preview__markdown" tabIndex={0}><div className="files-preview__markdown-body" dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />{overlay}</div>
        ) : (
          <TextLines text={text} tabLabel={name} overlay={overlay} />
        )}
      </div>
    );
  }

  if (kindOfText === 'json') {
    const pretty = prettyJson(text);
    const shownView: JsonView = pretty.ok ? jsonView : 'raw';
    return (
      <div className="files-preview" data-view={shownView === 'pretty' && pretty.ok ? 'json-pretty' : 'json-raw'}>
        {header(
          <>
            {switchButton(STRINGS.files.viewPretty, 'view-pretty', shownView === 'pretty', !pretty.ok, () => setJsonView('pretty'))}
            {switchButton(STRINGS.files.viewRaw, 'view-raw', shownView === 'raw', false, () => setJsonView('raw'))}
          </>,
        )}
        {!pretty.ok ? (
          <div className="files-preview__strip" role="status">{STRINGS.files.invalidJson(pretty.message)}</div>
        ) : null}
        {/* Pretty is coloured; Raw is the stored text as plain monospace (user decision, Q10). */}
        {shownView === 'pretty' && pretty.ok ? <CodeLines text={pretty.pretty} fileName={name} overlay={overlay} /> : <TextLines text={text} tabLabel={name} overlay={overlay} />}
      </div>
    );
  }

  if (kindOfText === 'csv') {
    const model = csvTableModel(text);
    return (
      <div className="files-preview" data-view={csvView === 'table' ? 'csv-table' : 'csv-raw'}>
        {header(
          <>
            {switchButton(STRINGS.files.viewTable, 'view-table', csvView === 'table', false, () => setCsvView('table'))}
            {switchButton(STRINGS.files.viewRaw, 'view-raw', csvView === 'raw', false, () => setCsvView('raw'))}
          </>,
        )}
        {csvView === 'table' ? (
          <div className="files-preview__content" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(name)}>
            {overlay}{model.capped ? <div className="files-preview__strip" role="status">{STRINGS.files.csvCap(model.rows.length)}</div> : null}
            <DataTable
              className="files-preview__table"
              headers={['#', ...model.header, STRINGS.files.checkColumn]}
              rows={model.rows.map((row) => ({
                key: row.number,
                className: row.fieldCountDiffers ? 'files-preview__row--mismatch' : undefined,
                cells: [
                  row.number,
                  ...row.cells,
                  row.fieldCountDiffers ? (
                    <span className="files-preview__mismatch">
                      <Icon name="alert-circle" /> {STRINGS.files.fieldCountDiffers}
                    </span>
                  ) : null,
                ],
              }))}
            />
          </div>
        ) : (
          <TextLines text={text} tabLabel={name} overlay={overlay} />
        )}
      </div>
    );
  }

  if (kindOfText === 'code') {
    return (
      <div className="files-preview" data-view="code">
        {header(null)}
        <CodeLines text={text} fileName={name} overlay={overlay} />
      </div>
    );
  }

  return (
    <div className="files-preview" data-view="text">
      {header(null)}
      <TextLines text={text} tabLabel={name} overlay={overlay} />
    </div>
  );
}

// Plain text in a monospace view with a non-selectable line-number gutter. The content scrolls, it does not wrap (D6).
function TextLines({ text, tabLabel, overlay }: { text: string; tabLabel: string; overlay?: ReactNode }) {
  const count = text === '' ? 0 : text.split('\n').length;
  const numbers = Array.from({ length: count }, (_, i) => i + 1).join('\n');
  return (
    <div className="files-preview__content files-preview__code" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(tabLabel)}>
      <div className="files-preview__gutter" aria-hidden="true">{numbers}</div>
      <pre className="files-preview__text">{text}</pre>
      {overlay}
    </div>
  );
}

// Source code with token colours from highlightCode. The highlighter escapes its input.
function CodeLines({ text, fileName, overlay }: { text: string; fileName: string; overlay?: ReactNode }) {
  const count = text === '' ? 0 : text.split('\n').length;
  const numbers = Array.from({ length: count }, (_, i) => i + 1).join('\n');
  return (
    <div className="files-preview__content files-preview__code" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(fileName)}>
      <div className="files-preview__gutter" aria-hidden="true">{numbers}</div>
      <pre className="files-preview__text" dangerouslySetInnerHTML={{ __html: highlightCode(text, fileName) }} />
      {overlay}
    </div>
  );
}

// --- Marks and jump geometry (059) -----------------------------------------------------------------------------------

interface Box {
  top: number;
  height: number;
}

type Mark =
  | { kind: 'marker'; top: number; nums: number[]; ids: string[]; label: string }
  | { kind: 'strip'; top: number; height: number };

const LINE_VIEWS = new Set(['text', 'code', 'json-raw', 'markdown-source', 'csv-raw']);

// The positions in the rendered view, relative to the scrolling content (its scroll offset included).
function geometryOf(root: HTMLElement) {
  const content = root.querySelector<HTMLElement>('.files-preview__content');
  if (content === null) return null;
  const base = content.getBoundingClientRect();
  const boxOf = (el: Element): Box => {
    const r = el.getBoundingClientRect();
    return { top: r.top - base.top + content.scrollTop, height: r.height };
  };
  const pre = root.querySelector<HTMLElement>('.files-preview__text');
  let lh = pre === null ? NaN : parseFloat(getComputedStyle(pre).lineHeight);
  if (!Number.isFinite(lh)) lh = 18;
  // The text starts below the pre's 8 px padding; one line is lh high.
  const firstLine = pre === null ? 0 : boxOf(pre).top + 8;
  const rows = (start: number, end: number): HTMLElement[] =>
    Array.from(root.querySelectorAll<HTMLElement>('tbody tr')).filter((tr) => {
      const n = Number(tr.querySelector('td')?.textContent);
      return n >= start && n <= end;
    });
  return {
    lineBox: (start: number, end: number): Box => ({ top: firstLine + (start - 1) * lh, height: (end - start + 1) * lh }),
    blockEl: (start: number): HTMLElement | null => root.querySelector<HTMLElement>(`[data-src-start="${start}"]`),
    rowBox: (start: number, end: number): Box | null => {
      const found = rows(start, end);
      if (found.length === 0) return null;
      const first = boxOf(found[0]);
      const last = boxOf(found[found.length - 1]);
      return { top: first.top, height: last.top + last.height - first.top };
    },
    boxOf,
  };
}

// The marks of the shown view: a marker at the first place of each group of notes, a strip along each line range.
function measureMarks(root: HTMLElement, notes: ReviewNote[], absolutePath: string): Mark[] {
  const geo = geometryOf(root);
  if (geo === null) return [];
  const view = root.dataset.view ?? '';
  const out: Mark[] = [];
  if (LINE_VIEWS.has(view)) {
    for (const group of markGroups(notes, absolutePath, ['lines'])) {
      const ranges = group.ranges.map((r) => geo.lineBox(r.start, r.end));
      for (const box of ranges) out.push({ kind: 'strip', top: box.top, height: box.height });
      out.push({ kind: 'marker', top: geo.lineBox(group.key, group.key).top, nums: group.nums, ids: group.ids, label: group.text.slice(0, 60) });
    }
  } else if (view === 'markdown-formatted') {
    for (const group of markGroups(notes, absolutePath, ['markdown'])) {
      const el = geo.blockEl(group.key);
      if (el === null) continue;
      out.push({ kind: 'marker', top: geo.boxOf(el).top, nums: group.nums, ids: group.ids, label: group.text.slice(0, 60) });
    }
  } else if (view === 'csv-table') {
    for (const group of markGroups(notes, absolutePath, ['csv'])) {
      const first = geo.rowBox(group.key, group.key);
      if (first === null) continue;
      for (const r of group.ranges) {
        const box = geo.rowBox(r.start, r.end);
        if (box !== null) out.push({ kind: 'strip', top: box.top, height: box.height });
      }
      out.push({ kind: 'marker', top: first.top, nums: group.nums, ids: group.ids, label: group.text.slice(0, 60) });
    }
  }
  return out;
}

// The lines of the raw JSON text that hold a note's quote (made in Pretty, which has no source lines): the first quoted
// line is found by its trimmed text, and the quote's line count is taken from there. Null when it is not found.
function jsonQuoteLines(root: HTMLElement, ref: NoteRef): { start: number; end: number } | null {
  const lines = (root.querySelector('.files-preview__text')?.textContent ?? '').split('\n');
  const first = ref.quote[0]?.text.trim() ?? '';
  if (first === '') return null;
  const index = lines.findIndex((line) => line.trim() === first);
  if (index < 0) return null;
  return { start: index + 1, end: Math.min(lines.length, index + ref.quote.length) };
}

// Where a jump lands in the rendered view, or null (a whole-file or unknown place).
function jumpBox(root: HTMLElement, ref: NoteRef): Box | null {
  const geo = geometryOf(root);
  if (geo === null) return null;
  if (ref.kind === 'json') {
    const range = root.dataset.view === 'json-raw' ? jsonQuoteLines(root, ref) : null;
    return range === null ? null : geo.lineBox(range.start, range.end);
  }
  if (ref.startLine === null || ref.endLine === null) return null;
  const view = root.dataset.view ?? '';
  if (LINE_VIEWS.has(view) && (ref.kind ?? 'lines') === 'lines') return geo.lineBox(ref.startLine, ref.endLine);
  if (view === 'markdown-formatted' && ref.kind === 'markdown') {
    const el = geo.blockEl(ref.startLine);
    return el === null ? null : geo.boxOf(el);
  }
  if (view === 'csv-table' && ref.kind === 'csv') return geo.rowBox(ref.startLine, ref.endLine);
  return null;
}

// The view a reference needs in order to be placed; 'any' when every view (or none) can show it.
function viewForRef(ref: NoteRef, kindOfShown: string): string {
  const kind = ref.kind ?? 'lines';
  if (kind === 'markdown') return 'markdown-formatted';
  if (kind === 'json') return 'json-raw';
  if (kind === 'csv') return 'csv-table';
  if (kind === 'lines' && kindOfShown === 'markdown') return 'markdown-source';
  if (kind === 'lines' && kindOfShown === 'json') return 'json-raw';
  if (kind === 'lines' && kindOfShown === 'csv') return 'csv-raw';
  return 'any';
}

// The marks and the jump highlight, drawn in the scrolling content so they scroll with the text.
function MarkLayer({
  marks,
  highlight,
  hoverBoxes,
  onPress,
  onHover,
  onEdit,
  onDelete,
}: {
  marks: Mark[];
  highlight: Box | null;
  hoverBoxes: Box[];
  onPress(ids: string[]): void;
  onHover(ids: string[] | null): void;
  onEdit?(ids: string[]): void;
  onDelete?(ids: string[]): void;
}) {
  const chipMenu = useNoteChipMenu(onEdit ?? (() => undefined), onDelete ?? (() => undefined));
  return (
    <>
      {marks.map((m, i) =>
        m.kind === 'strip' ? (
          <span key={`strip-${i}`} className="files-preview__strip-bar" aria-hidden="true" style={{ top: m.top, height: m.height }} />
        ) : (
          <button
            key={`marker-${i}`}
            type="button"
            className="files-preview__marker review-chip"
            aria-label={STRINGS.review.markerLabel(m.nums, m.label)}
            data-note-ids={m.ids.join(' ')}
            style={{ top: m.top }}
            onClick={() => onPress(m.ids)}
            onMouseEnter={() => onHover(m.ids)}
            onMouseLeave={() => onHover(null)}
            onContextMenu={
              onEdit === undefined
                ? undefined
                : (e) => {
                    e.preventDefault();
                    chipMenu.openAt(m.ids, e.clientX, e.clientY, e.currentTarget);
                  }
            }
          >
            {m.nums.join(',')}
          </button>
        ),
      )}
      {chipMenu.element}
      {hoverBoxes.map((b, i) => (
        <span key={`hover-${i}`} className="files-preview__hover" aria-hidden="true" style={{ top: b.top, height: b.height }} />
      ))}
      {highlight !== null ? <span className="files-preview__jump" aria-hidden="true" style={{ top: highlight.top, height: highlight.height }} /> : null}
    </>
  );
}
