// The review notes bar (058): one line at the bottom of the Changes pane, "n notes · Insert · Clear", expanding upwards
// into a grid of notes. Rows are edited, deleted, inserted and jumped to here; the insertion and the jump themselves are
// the parent's job.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import { buildInsertText, isArtifactRef, isForeignNote, refLabel, type ReviewNote } from '../../shared/reviewNotes';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { useFooterExpanded } from './footerExpanded';
import { NoteEditor } from './NoteEditor';
import { setEditorGuard } from './editorGuard';

export type RemovedKind = 'inserted' | 'cleared' | 'deleted';

export interface ReviewNotesBarProps {
  notes: ReviewNote[];
  // The last removal (for the message and Restore), or null.
  removed: { kind: RemovedKind; count: number } | null;
  // A blocked insertion, a warning or "File not found", shown in place of the removal message.
  warning: { text: string; tone: 'blocked' | 'warning' } | null;
  // A marker in the diff asks for these notes: the list expands, and the notes are focused (several: selected).
  // edit: the first note opens for editing (a chip's Edit), instead of only being focused.
  focusRequest?: { ids: string[]; token: number; edit?: boolean } | null;
  onInsert(ids: string[] | null): void;
  onEdit(id: string, text: string): void;
  onDelete(ids: string[]): void;
  onClear(): void;
  onRestore(): void;
  // The reference of a note was pressed; anchor is its button, for the menu of several places.
  // Absent where jump is not available (Files, until 059 phase 3 adds it): the reference is shown as text.
  onJump?(note: ReviewNote, anchor: HTMLElement | null): void;
  // The list was expanded (the parent checks stale notes then).
  onExpand?(): void;
  // Escape in the list, with no row being edited: the focused note (a marker in the preview gets focus back).
  onEscape?(id: string | null): void;
  // The note editor opened: the parent closes the note composer (one of the two at a time, 060 D7).
  onEditorOpen?(): void;
  // The pointer entered (id) or left (null) a row: the parent highlights the note's lines.
  onHoverNote?(id: string | null): void;
  // Insert stays focusable but does nothing, and the reason is its tooltip and description (077 D7).
  insertDisabledReason?: string;
}

// The reference text shown in a row: the first place, "+n" for more (the full list is in the tooltip and the name).
export function rowReference(note: ReviewNote): { short: string; full: string } {
  const labels = note.refs.map(refLabel);
  const first = labels[0] ?? '';
  const short = labels.length > 1 ? `${first} +${labels.length - 1}` : first;
  return { short, full: labels.join(', ') };
}

export function removedMessage(removed: { kind: RemovedKind; count: number }): string {
  if (removed.kind === 'inserted') return STRINGS.review.inserted(removed.count);
  if (removed.kind === 'cleared') return STRINGS.review.cleared(removed.count);
  return STRINGS.review.deleted(removed.count);
}

export function ReviewNotesBar(props: ReviewNotesBarProps) {
  const { notes, removed, warning, focusRequest, onInsert, onEdit, onDelete, onClear, onRestore, onJump, onExpand, onHoverNote, onEscape, onEditorOpen, insertDisabledReason } = props;
  const [expanded, setExpanded] = useFooterExpanded();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  // The note editor (060 D1-D10): the note being edited, its text, the element that opened it, and a notice.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [editNotice, setEditNotice] = useState(false);
  const [editorStyle, setEditorStyle] = useState<CSSProperties | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const regionId = useId();
  const listId = `${regionId}-list`;
  const editorId = `${regionId}-editor`;

  // Selection only holds notes that are still in the list.
  useEffect(() => {
    setSelected((prev) => {
      const present = new Set(notes.map((n) => n.id));
      const kept = new Set([...prev].filter((id) => present.has(id)));
      return kept.size === prev.size ? prev : kept;
    });
  }, [notes]);

  // A marker in the diff: expand, select the notes it groups, focus the first of them.
  const token = focusRequest?.token;
  useEffect(() => {
    if (focusRequest === undefined || focusRequest === null || focusRequest.ids.length === 0) return;
    const [first] = focusRequest.ids;
    setExpanded(true);
    setSelected(focusRequest.ids.length > 1 ? new Set(focusRequest.ids) : new Set());
    setFocusedId(first);
    if (focusRequest.edit === true) {
      // The row opens its field; a focus call here would take the focus from the field. The chip returns the focus on close.
      const note = notes.find((n) => n.id === first);
      const chip = sectionRef.current?.parentElement?.querySelector<HTMLElement>(`[data-note-ids~="${first}"]`) ?? null;
      if (note !== undefined) openEditor(note, chip);
    } else {
      requestAnimationFrame(() => rowRefs.current.get(first)?.focus());
    }
    // Runs once per request: the token changes with each marker press.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // The composer asks before it opens (Cmd+L, a selection): an unchanged edit closes, a changed one keeps the focus (060 D7).
  useEffect(() => {
    setEditorGuard(() => {
      const note = editingId === null ? undefined : notes.find((n) => n.id === editingId);
      if (note === undefined) return true;
      if (draft === note.text) {
        closeEditor(false);
        return true;
      }
      setEditNotice(true);
      sectionRef.current?.querySelector<HTMLTextAreaElement>('.review-editor textarea')?.focus();
      return false;
    });
    return () => setEditorGuard(null);
    // closeEditor reads the current edit state; the guard is rebuilt with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId, draft, notes]);

  // An edit whose note is gone (inserted, cleared, deleted, restored away) closes without saving (060 D8).
  useEffect(() => {
    if (editingId !== null && !notes.some((n) => n.id === editingId)) {
      setEditingId(null);
      setEditNotice(false);
      openerRef.current = null;
      requestAnimationFrame(() => sectionRef.current?.querySelector<HTMLElement>('.review-bar__line button')?.focus());
    }
  }, [notes, editingId]);

  // The editor sits above the footer's top edge (position fixed, 060 D4): clamped to the pane horizontally, and its
  // height is limited to the space above the footer. Placed again on resize, on footer or pane size change, on expand.
  useLayoutEffect(() => {
    if (editingId === null) {
      setEditorStyle(null);
      return;
    }
    const place = () => {
      const section = sectionRef.current;
      if (section === null) return;
      const footer = section.getBoundingClientRect();
      const pane = section.parentElement?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight, width: window.innerWidth };
      const width = Math.max(0, Math.min(480, pane.width - 16));
      const left = Math.min(Math.max(footer.left, pane.left + 8), Math.max(pane.left + 8, pane.right - 8 - width));
      setEditorStyle({
        position: 'fixed',
        left,
        width,
        bottom: window.innerHeight - footer.top + 8,
        maxHeight: Math.max(0, footer.top - 16),
        overflow: 'auto',
      });
    };
    place();
    window.addEventListener('resize', place);
    // A scrolling ancestor moves the footer too: capture scroll events from every scroller.
    window.addEventListener('scroll', place, true);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    if (observer !== null && sectionRef.current !== null) {
      observer.observe(sectionRef.current);
      if (sectionRef.current.parentElement !== null) observer.observe(sectionRef.current.parentElement);
    }
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      observer?.disconnect();
    };
  }, [editingId, expanded, notes.length]);

  // The list is shown (a press, a marker, or the stored state on mount): the parent checks stale notes then.
  useEffect(() => {
    if (expanded) onExpand?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);

  const editingIndex = editingId === null ? -1 : notes.findIndex((n) => n.id === editingId);
  const visible = notes.length > 0 || removed !== null;
  const selectedIds = useMemo(() => notes.filter((n) => selected.has(n.id)).map((n) => n.id), [notes, selected]);
  const hasSelection = selectedIds.length > 0;
  const message = warning !== null ? warning.text : removed !== null ? removedMessage(removed) : null;

  if (!visible) return null;

  function toggleSelect(id: string, e: MouseEvent) {
    if (!(e.metaKey || e.ctrlKey || e.shiftKey)) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Opens the editor for a note. An open edit with changed text is not replaced: it keeps the focus and a notice shows.
  function openEditor(note: ReviewNote, opener: HTMLElement | null) {
    const current = editingId === null ? undefined : notes.find((n) => n.id === editingId);
    // The note already open: keep its text (a second double-click or Edit must not discard what was typed).
    if (current !== undefined && current.id === note.id) {
      openerRef.current = opener ?? openerRef.current;
      return;
    }
    if (current !== undefined && draft !== current.text) {
      setEditNotice(true);
      return;
    }
    setEditNotice(false);
    openerRef.current = opener;
    setEditingId(note.id);
    setDraft(note.text);
    onEditorOpen?.();
  }

  // Closes the editor; saves only when asked (Save). Focus goes back to the opener, else the footer toggle.
  function closeEditor(save: boolean) {
    const id = editingId;
    if (id === null) return;
    const text = draft.trim() === '' ? null : draft;
    if (save && text !== null) onEdit(id, draft);
    setEditingId(null);
    setEditNotice(false);
    const opener = openerRef.current;
    openerRef.current = null;
    requestAnimationFrame(() => {
      if (opener !== null && opener.isConnected) opener.focus();
      else sectionRef.current?.querySelector<HTMLElement>('.review-bar__line button')?.focus();
    });
  }

  // Delete removes the focused row, or the selected rows when there is a selection; focus goes to the next row.
  function deleteFromList() {
    const ids = hasSelection ? selectedIds : focusedId !== null ? [focusedId] : [];
    if (ids.length === 0) return;
    const index = notes.findIndex((n) => n.id === ids[0]);
    const remaining = notes.filter((n) => !ids.includes(n.id));
    onDelete(ids);
    setSelected(new Set());
    const next = remaining[Math.min(index, remaining.length - 1)];
    if (next === undefined) {
      setFocusedId(null);
      requestAnimationFrame(() => document.getElementById(`${regionId}-insert`)?.focus());
    } else {
      setFocusedId(next.id);
      requestAnimationFrame(() => rowRefs.current.get(next.id)?.focus());
    }
  }

  function moveRow(delta: number) {
    if (notes.length === 0) return;
    const current = notes.findIndex((n) => n.id === focusedId);
    const index = Math.min(Math.max(current + delta, 0), notes.length - 1);
    const id = notes[index].id;
    setFocusedId(id);
    rowRefs.current.get(id)?.focus();
  }

  function onGridKey(e: KeyboardEvent<HTMLDivElement>) {
    if (editingId !== null) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveRow(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveRow(-1);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteFromList();
    } else if (e.key === 'Escape' && onEscape !== undefined) {
      e.preventDefault();
      // The note of the row the key came from (focus state may lag a programmatic focus).
      const rowId = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-note-id]')?.dataset.noteId : undefined;
      onEscape(rowId ?? focusedId);
    }
  }

  function onRowKey(e: KeyboardEvent<HTMLDivElement>, note: ReviewNote) {
    if (e.key === 'Enter' && e.target === e.currentTarget) {
      e.preventDefault();
      openEditor(note, e.currentTarget);
    }
  }

  return (
    <section className="review-bar" aria-label={STRINGS.review.region} id={regionId} ref={sectionRef}>
      {expanded && notes.length > 0 ? (
        <div id={listId} className="review-bar__list" role="grid" aria-multiselectable="true" aria-label={STRINGS.review.gridLabel} onKeyDown={onGridKey}>
          {notes.map((note, index) => {
            const ref = rowReference(note);
            const isEditing = editingId === note.id;
            const isSelected = selected.has(note.id);
            const codeChanged = note.refs.some((r) => r.codeChanged);
            const changedLabel = note.refs.some((r) => r.codeChanged && isArtifactRef(r)) ? STRINGS.review.artifactChanged : STRINGS.review.codeChanged;
            const foreign = isForeignNote(note);
            return (
              <div
                key={note.id}
                role="row"
                data-note-id={note.id}
                aria-selected={isSelected}
                tabIndex={note.id === (focusedId ?? notes[0].id) ? 0 : -1}
                ref={(el) => {
                  rowRefs.current.set(note.id, el);
                }}
                className={`review-bar__row${isSelected ? ' review-bar__row--selected' : ''}${isEditing ? ' review-bar__row--editing' : ''}${foreign ? ' review-bar__row--foreign' : ''}`}
                onFocus={() => setFocusedId(note.id)}
                onMouseEnter={() => onHoverNote?.(note.id)}
                onMouseLeave={() => onHoverNote?.(null)}
                onClick={(e) => toggleSelect(note.id, e)}
                onDoubleClick={(e) => openEditor(note, e.currentTarget)}
                onKeyDown={(e) => onRowKey(e, note)}
              >
                <span role="gridcell" className="review-bar__num">{index + 1}</span>
                <span role="gridcell" className="review-bar__ref">
                  {onJump === undefined || foreign ? (
                    // No jump in this pane, or the note is from another worktree: the reference is text, not a control that does nothing.
                    <span title={ref.full}>{ref.short}</span>
                  ) : (
                    <Button
                      compact
                      className="ghost review-bar__ref-button"
                      aria-label={ref.short === ref.full ? ref.full : `${ref.short} (${ref.full})`}
                      title={ref.full}
                      onPress={(e) => onJump(note, e.target instanceof HTMLElement ? e.target : null)}
                    >
                      {ref.short}
                    </Button>
                  )}
                </span>
                <span role="gridcell" className="review-bar__text">
                  <span title={note.text}>{note.text.split('\n')[0]}</span>
                  {foreign ? (
                    <span className="review-bar__foreign" role="img" aria-label={STRINGS.worktreeView.noteForeign} title={STRINGS.worktreeView.noteForeignJump}>
                      <Icon name="git-branch" />
                    </span>
                  ) : null}
                  {codeChanged ? (
                    <span className="review-bar__changed" role="img" aria-label={changedLabel} title={changedLabel}>
                      <Icon name="warning" />
                    </span>
                  ) : null}
                </span>
                <span role="gridcell" className="review-bar__cell-trash">
                  <Button
                    iconOnly
                    className="ghost compact"
                    aria-label={STRINGS.review.editOne(index + 1)}
                    aria-haspopup="dialog"
                    aria-expanded={isEditing}
                    aria-controls={isEditing ? editorId : undefined}
                    title={STRINGS.review.editNote}
                    onPress={(e) => {
                      setFocusedId(note.id);
                      openEditor(note, e.target instanceof HTMLElement ? e.target : null);
                    }}
                  >
                    <Icon name="edit" />
                  </Button>
                  <Button
                    iconOnly
                    className="ghost compact"
                    aria-label={STRINGS.review.deleteOne(index + 1)}
                    title={STRINGS.review.deleteNote}
                    onPress={() => {
                      setFocusedId(note.id);
                      onDelete([note.id]);
                    }}
                  >
                    <Icon name="trash" />
                  </Button>
                </span>
              </div>
            );
          })}
        </div>
      ) : null}
      <div className="review-bar__line">
        <Button
          iconOnly
          className="ghost compact"
          aria-label={expanded ? STRINGS.review.collapse : STRINGS.review.expand}
          aria-expanded={expanded}
          aria-controls={expanded && notes.length > 0 ? listId : undefined}
          onPress={() => {
            setExpanded(!expanded);
          }}
        >
          <Icon name={expanded ? 'chevron-down' : 'chevron-right'} />
        </Button>
        <span className="review-bar__count">{notes.length > 0 ? STRINGS.review.count(notes.length) : ''}</span>
        {notes.length > 0 ? (
          <Button
            id={`${regionId}-insert`}
            compact
            title={insertDisabledReason}
            aria-describedby={insertDisabledReason === undefined ? undefined : `${regionId}-insert-reason`}
            aria-disabled={insertDisabledReason === undefined ? undefined : true}
            onPress={() => {
              if (insertDisabledReason === undefined) onInsert(hasSelection ? selectedIds : null);
            }}
          >
            {hasSelection ? STRINGS.review.insertSelected(selectedIds.length) : STRINGS.review.insert}
          </Button>
        ) : null}
        {notes.length > 0 && insertDisabledReason !== undefined ? (
          <span id={`${regionId}-insert-reason`} className="visually-hidden">
            {insertDisabledReason}
          </span>
        ) : null}
        {notes.length > 0 ? (
          <Button compact className="ghost" onPress={onClear}>
            {STRINGS.review.clear}
          </Button>
        ) : null}
        {hasSelection ? (
          <Button compact className="ghost" onPress={() => onDelete(selectedIds)}>
            {STRINGS.review.deleteSelected(selectedIds.length)}
          </Button>
        ) : null}
        {removed !== null ? (
          <Button compact className="ghost" onPress={onRestore}>
            {STRINGS.review.restore}
          </Button>
        ) : null}
        <span role="status" aria-live="polite" className={`review-bar__message${warning?.tone === 'blocked' ? ' review-bar__message--blocked' : ''}`}>
          {message ?? ''}
        </span>
      </div>
      {editingId !== null && editorStyle !== null && editingIndex >= 0 ? (
        <NoteEditor
          id={editorId}
          number={editingIndex + 1}
          references={(notes[editingIndex]?.refs ?? []).map(refLabel)}
          value={draft}
          style={editorStyle}
          onChange={setDraft}
          onSave={() => closeEditor(true)}
          onCancel={() => closeEditor(false)}
        />
      ) : null}
      {editNotice ? (
        <p role="status" className="review-bar__message">
          {STRINGS.review.editorBusy}
        </p>
      ) : null}
    </section>
  );
}

// Text for the harness, from the notes to insert.
export function insertTextFor(notes: ReviewNote[], ids: string[] | null): { text: string; ids: string[] } {
  const chosen = ids === null ? notes : notes.filter((n) => ids.includes(n.id));
  return { text: buildInsertText(chosen), ids: chosen.map((n) => n.id) };
}
