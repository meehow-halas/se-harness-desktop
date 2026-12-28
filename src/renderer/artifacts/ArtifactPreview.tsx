import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { inFindField } from '../find/FindBar';
import { artifactBlockRef, artifactLinesRef, artifactWholeRef } from '../../shared/artifactNotes';
import { matchShortcut, platformOf } from '../../shared/shortcuts';
import { fileNoteCount, refLabel, type NoteRef, type ReviewNote } from '../../shared/reviewNotes';
import { isMacPlatform } from '../terminal/chords';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { STRINGS } from '../projects/strings';
import { NoteComposer } from '../notes/NoteComposer';
import { mayOpenComposer } from '../notes/editorGuard';
import type { ReviewNotesApi } from '../notes/useReviewNotes';
import { countLines, jumpBox, MarkLayer, measureMarks, NO_REFS, offsetWithin, selectedBlocks, type Box, type Mark } from '../files/previewMarks';
import { renderMarkdown } from '../files/markdownPreview';
import { highlightMarkdownSource } from '../files/markdownSource';

// The artifact preview with review notes (077). The two views of the Files previewer, Formatted Markdown and Source, with
// the same DOM contract (data-view, data-src-start, the line gutter), so the Files marks and jump geometry apply. The
// shown text is held while a selection or the note field exists; "Changed, refresh" then shows (D4).

type View = 'formatted' | 'source';

export interface ArtifactPreviewProps {
  // `artifact:/<path>`, also the notes' key.
  artifactRef: string;
  // The latest text in the store.
  content: string;
  // The session's review notes; absent outside a session: no note action.
  notes?: ReviewNotesApi;
  // False where the harness has no references: notes can be added, not inserted (D7).
  canInsert: boolean;
  // Adds the note just made to the list and inserts it with the others (the owner runs the stale check and the gate).
  onInsertWith?(note: ReviewNote): void;
  onNotesCount?(): void;
  jump?: { ref: NoteRef; token: number } | null;
  // The shown text changed: notes on this artifact are checked against the store.
  onShown?(): void;
  // The jump was placed (or could not be): the owner forgets it, so reopening the artifact does not jump again.
  onJumpSettled?(): void;
  hover?: NoteRef[];
  onMarkerHover?(ids: string[] | null): void;
  onMarkerPress?(ids: string[]): void;
  onMarkerEdit?(ids: string[]): void;
  onMarkerDelete?(ids: string[]): void;
}

export function ArtifactPreview(props: ArtifactPreviewProps) {
  const { artifactRef, content, notes, canInsert, onInsertWith, onNotesCount, jump = null, onShown, onJumpSettled, hover = NO_REFS, onMarkerHover, onMarkerPress, onMarkerEdit, onMarkerDelete } = props;
  const [shown, setShown] = useState(content);
  const [held, setHeld] = useState(false);
  const [view, setView] = useState<View>('formatted');
  const [marks, setMarks] = useState<Mark[]>([]);
  const [highlight, setHighlight] = useState<Box | null>(null);
  const [hoverBoxes, setHoverBoxes] = useState<Box[]>([]);
  const [pendingJump, setPendingJump] = useState<{ ref: NoteRef; token: number } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const composerAnchorRef = useRef<Range | null>(null);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const contentRef = useRef(content);
  contentRef.current = content;
  const canInsertRef = useRef(canInsert);
  canInsertRef.current = canInsert;
  const insertWithRef = useRef(onInsertWith);
  insertWithRef.current = onInsertWith;
  const composerOpen = notes?.composer !== null && notes?.composer !== undefined;
  const allNotes = notes?.state.notes;
  const rootOf = (): HTMLElement | null => hostRef.current?.querySelector<HTMLElement>('.files-preview') ?? null;
  const regionOf = (): HTMLElement | null => hostRef.current?.querySelector<HTMLElement>('.files-preview__content') ?? null;

  // True while the text must not refresh: a note field is open, or a selection lies in the preview region.
  function isFrozen(): boolean {
    if (notesRef.current?.composer) return true;
    const region = regionOf();
    const sel = window.getSelection();
    return region !== null && sel !== null && sel.rangeCount > 0 && !sel.isCollapsed && region.contains(sel.anchorNode);
  }

  // A newer text in the store replaces the shown one unless the preview is frozen (D4).
  useEffect(() => {
    if (content === shownRef.current) {
      setHeld(false);
      return;
    }
    if (isFrozen()) setHeld(true);
    else {
      setShown(content);
      setHeld(false);
    }
    // isFrozen reads refs and the DOM.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, composerOpen]);
  useEffect(() => {
    const unfreezeCheck = () => {
      if (inFindField() || contentRef.current === shownRef.current || isFrozen()) return;
      setShown(contentRef.current);
      setHeld(false);
    };
    document.addEventListener('selectionchange', unfreezeCheck);
    return () => document.removeEventListener('selectionchange', unfreezeCheck);
    // isFrozen reads refs and the DOM.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    onShown?.();
    // Once per shown text, not per callback identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  // Marks and hover boxes are measured from the rendered view after each change that moves them.
  useLayoutEffect(() => {
    const root = rootOf();
    setMarks(root === null ? [] : measureMarks(root, allNotes ?? [], artifactRef));
    setHoverBoxes(root === null ? [] : hover.map((r) => jumpBox(root, r)).filter((b): b is Box => b !== null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, view, allNotes, hover, artifactRef]);
  useEffect(() => {
    const remeasure = () => {
      const root = rootOf();
      if (root !== null) setMarks(measureMarks(root, notesRef.current?.state.notes ?? [], artifactRef));
    };
    window.addEventListener('resize', remeasure);
    const region = regionOf();
    const observer = region !== null && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(remeasure) : null;
    if (region !== null) observer?.observe(region);
    return () => {
      window.removeEventListener('resize', remeasure);
      observer?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, view, artifactRef]);

  // A jump (D5): the view of the note (formatted for a block, source for lines), then scroll, highlight, focus the region.
  useLayoutEffect(() => {
    if (jump === null || jump.ref.absolutePath !== artifactRef) return;
    setPendingJump({ ref: jump.ref, token: jump.token });
    if (jump.ref.kind === 'markdown') setView('formatted');
    else if (jump.ref.kind === 'lines') setView('source');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump?.token]);
  useLayoutEffect(() => {
    if (pendingJump === null) return;
    const root = rootOf();
    const region = regionOf();
    if (root === null || region === null) return;
    const wanted = pendingJump.ref.kind === 'markdown' ? 'markdown-formatted' : pendingJump.ref.kind === 'lines' ? 'markdown-source' : 'any';
    if (wanted !== 'any' && root.dataset.view !== wanted) return;
    // A changed or whole-artifact note places nowhere: the artifact opens and the region has focus.
    const target = pendingJump.ref.codeChanged ? null : jumpBox(root, pendingJump.ref);
    if (target !== null) {
      region.scrollTop = Math.max(target.top - 24, 0);
      setHighlight(target);
    }
    region.focus();
    setPendingJump(null);
    onJumpSettled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingJump, shown, view]);
  useEffect(() => {
    if (highlight === null) return;
    const timer = window.setTimeout(() => setHighlight(null), 2000);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  // Cmd/Ctrl+L: acts only when focus or a selection is inside this preview. A selection that is not entirely inside the
  // region does nothing and says nothing (D1).
  useEffect(() => {
    const onWindowKey = (e: globalThis.KeyboardEvent) => {
      if (matchShortcut(e, platformOf(isMacPlatform()))?.action !== 'addReviewNote') return;
      const current = notesRef.current;
      const root = rootOf();
      const region = regionOf();
      if (current === undefined || current.composer !== null || root === null || region === null) return;
      const active = document.activeElement;
      const elsewhereEditable = active !== null && !root.contains(active) && (active.matches('input, textarea, [contenteditable="true"]') || active.closest('.xterm') !== null);
      if (elsewhereEditable) return;
      const sel = window.getSelection();
      const hasSelection = sel !== null && sel.rangeCount > 0 && !sel.isCollapsed;
      if (hasSelection && !(region.contains(sel.anchorNode) && region.contains(sel.focusNode))) return;
      if (!hasSelection && !root.contains(active)) return;
      e.preventDefault();
      openNote(root, region, hasSelection ? sel : null);
    };
    window.addEventListener('keydown', onWindowKey);
    return () => window.removeEventListener('keydown', onWindowKey);
    // openNote reads refs and the DOM.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openNote(root: HTMLElement, region: HTMLElement, sel: Selection | null): void {
    const current = notesRef.current;
    if (current === undefined) return;
    composerAnchorRef.current = sel !== null ? sel.getRangeAt(0).cloneRange() : null;
    const ref = (sel !== null ? selectionRef(root, sel.getRangeAt(0)) : null) ?? artifactWholeRef(artifactRef);
    const position = positionFor(region);
    if (!mayOpenComposer()) return;
    setNotice(null);
    current.setComposer({ refs: [ref], position, returnFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null, headerIndex: -1, anchor: null });
  }

  // The reference of the selection in the shown view, or null when it holds no block or line (whole artifact).
  function selectionRef(root: HTMLElement, range: Range): NoteRef | null {
    const text = shownRef.current;
    try {
      if (root.dataset.view === 'markdown-formatted') {
        const blocks = selectedBlocks(root, range);
        return blocks.length === 0 ? null : artifactBlockRef({ ref: artifactRef, content: text, blocks });
      }
      const pre = root.querySelector<HTMLElement>('.files-preview__text');
      if (pre === null || !pre.contains(range.startContainer) || !pre.contains(range.endContainer)) return null;
      const all = pre.textContent ?? '';
      const startOff = offsetWithin(pre, range.startContainer, range.startOffset);
      const endOff = offsetWithin(pre, range.endContainer, range.endOffset);
      if (endOff <= startOff) return null;
      const startLine = countLines(all.slice(0, startOff)) + 1;
      // A selection that ends right after a line break ends on that line, not the next one.
      const endLine = countLines(all.slice(0, endOff)) + (all[endOff - 1] === '\n' ? 0 : 1);
      return artifactLinesRef({ ref: artifactRef, content: text, startLine, endLine: Math.max(startLine, endLine) });
    } catch {
      return null;
    }
  }

  // Where the field sits, in viewport pixels: below the start of the selection, above it with no room, else the pane's edge.
  function positionFor(region: HTMLElement): { left: number; top: number } {
    const sel = window.getSelection();
    const live = sel !== null && sel.rangeCount > 0 && !sel.isCollapsed ? sel.getRangeAt(0) : null;
    const range = composerAnchorRef.current ?? live;
    let rect = region.getBoundingClientRect();
    if (range !== null) {
      const start = range.cloneRange();
      start.collapse(true);
      rect = start.getBoundingClientRect();
    }
    const height = 160;
    const width = 320;
    const gap = 8;
    const left = Math.min(Math.max(rect.left, 0), Math.max(window.innerWidth - width, 0));
    const below = rect.bottom + gap;
    const above = rect.top - height - gap;
    const top = below + height <= window.innerHeight ? below : above >= 0 ? above : Math.max(window.innerHeight - height - gap, 0);
    return { left, top };
  }

  // The open field follows the selection on scroll and resize.
  useEffect(() => {
    if (!composerOpen) return;
    const follow = () => {
      const current = notesRef.current;
      const c = current?.composer;
      const region = regionOf();
      if (current === undefined || c === null || c === undefined || region === null) return;
      const next = positionFor(region);
      if (next.left !== c.position.left || next.top !== c.position.top) current.setComposer({ ...c, position: next });
    };
    window.addEventListener('scroll', follow, { capture: true, passive: true });
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow, { capture: true });
      window.removeEventListener('resize', follow);
    };
    // positionFor reads only the DOM and window.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composerOpen]);

  function focusRegion(): void {
    requestAnimationFrame(() => regionOf()?.focus());
  }

  function addNote(insert: boolean): void {
    const current = notesRef.current;
    const composer = current?.composer;
    if (current === undefined || composer === null || composer === undefined) return;
    const note: ReviewNote = { id: crypto.randomUUID(), text: current.draft, refs: composer.refs };
    current.add(note);
    current.setDraft('');
    current.setComposer(null);
    composerAnchorRef.current = null;
    setNotice(null);
    if (!insert) {
      focusRegion();
      return;
    }
    if (!canInsertRef.current || insertWithRef.current === undefined) {
      setNotice(STRINGS.review.insertNeedsReferences);
      focusRegion();
      return;
    }
    insertWithRef.current(note);
  }

  function cancelNote(): void {
    composerAnchorRef.current = null;
    notesRef.current?.setComposer(null);
    notesRef.current?.setDraft('');
    focusRegion();
  }

  // "Changed, refresh": the new text, the selection cleared; the open field keeps its text and its reference (D4).
  function refresh(): void {
    window.getSelection()?.removeAllRanges();
    setShown(contentRef.current);
    setHeld(false);
  }

  function switchTo(next: View): void {
    window.getSelection()?.removeAllRanges();
    setView(next);
  }

  const html = useMemo(() => (view === 'formatted' ? renderMarkdown(shown) : highlightMarkdownSource(shown)), [shown, view]);
  const lines = shown === '' ? 0 : shown.split('\n').length;
  const numbers = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
  const noteCount = allNotes === undefined ? 0 : fileNoteCount(allNotes, artifactRef).count;
  const overlay = (
    <MarkLayer
      marks={marks}
      highlight={highlight}
      hoverBoxes={hoverBoxes}
      onPress={(ids) => onMarkerPress?.(ids)}
      onHover={(ids) => onMarkerHover?.(ids)}
      onEdit={onMarkerEdit}
      onDelete={onMarkerDelete}
      markerName={STRINGS.review.artifactMarkerLabel}
    />
  );
  const switchButton = (label: string, icon: 'view-source' | 'view-formatted', pressed: boolean, onPress: () => void) => (
    <Button type="button" iconOnly className="files-preview__switch-btn" aria-label={label} aria-pressed={pressed} title={label} onPress={onPress}>
      <Icon name={icon} />
    </Button>
  );

  return (
    <div ref={hostRef} style={{ display: 'contents' }}>
      <div className="files-preview" data-view={view === 'formatted' ? 'markdown-formatted' : 'markdown-source'}>
        <div className="files-preview__header">
          <span className="files-preview__name" title={artifactRef}>{artifactRef}</span>
          {onNotesCount !== undefined && noteCount > 0 ? (
            <Button type="button" compact className="files-preview__notes-count" onPress={onNotesCount}>
              {STRINGS.review.fileNotes(noteCount)}
            </Button>
          ) : null}
          {held ? (
            <span role="status" className="files-preview__changed">
              <Button type="button" compact onPress={refresh}>
                {STRINGS.review.changedRefresh}
              </Button>
            </span>
          ) : null}
          <div className="files-preview__switch" role="group">
            {switchButton(STRINGS.files.viewSource, 'view-source', view === 'source', () => switchTo('source'))}
            {switchButton(STRINGS.files.viewFormatted, 'view-formatted', view === 'formatted', () => switchTo('formatted'))}
          </div>
        </div>
        {view === 'formatted' ? (
          <div className="files-preview__content files-preview__markdown" tabIndex={0} role="region" aria-label={STRINGS.artifacts.previewLabel}>
            <div className="files-preview__markdown-body" data-find-text="" dangerouslySetInnerHTML={{ __html: html }} />
            {overlay}
          </div>
        ) : (
          <div className="files-preview__content files-preview__code" tabIndex={0} role="region" aria-label={STRINGS.artifacts.previewLabel}>
            <div className="files-preview__gutter" aria-hidden="true">{numbers}</div>
            <pre className="files-preview__text" data-find-text="" dangerouslySetInnerHTML={{ __html: html }} />
            {overlay}
          </div>
        )}
      </div>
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
      {notice !== null ? <p role="status" className="files-preview__strip">{notice}</p> : null}
    </div>
  );
}
