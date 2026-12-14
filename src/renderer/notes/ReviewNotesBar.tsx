// The review notes bar (058): one line at the bottom of the Changes pane, "n notes · Insert · Clear", expanding upwards
// into a grid of notes. Rows are edited, deleted, inserted and jumped to here; the insertion and the jump themselves are
// the parent's job.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { buildInsertText, refLabel, type ReviewNote } from '../../shared/reviewNotes';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { NoteTextArea } from '../ui/Forms';
import { Icon } from '../ui/Icon';

export type RemovedKind = 'inserted' | 'cleared' | 'deleted';

export interface ReviewNotesBarProps {
  notes: ReviewNote[];
  // The last removal (for the message and Restore), or null.
  removed: { kind: RemovedKind; count: number } | null;
  // A blocked insertion, a warning or "File not found", shown in place of the removal message.
  warning: { text: string; tone: 'blocked' | 'warning' } | null;
  // A marker in the diff asks for these notes: the list expands, and the notes are focused (several: selected).
  focusRequest?: { ids: string[]; token: number } | null;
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
  // The pointer entered (id) or left (null) a row: the parent highlights the note's lines.
  onHoverNote?(id: string | null): void;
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
  const { notes, removed, warning, focusRequest, onInsert, onEdit, onDelete, onClear, onRestore, onJump, onExpand, onHoverNote, onEscape } = props;
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const rowRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const regionId = useId();
  const listId = `${regionId}-list`;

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
    onExpand?.();
    setSelected(focusRequest.ids.length > 1 ? new Set(focusRequest.ids) : new Set());
    setFocusedId(first);
    requestAnimationFrame(() => rowRefs.current.get(first)?.focus());
    // Runs once per request: the token changes with each marker press.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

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

  function startEdit(note: ReviewNote) {
    setEditingId(note.id);
    setDraft(note.text);
  }

  function endEdit(save: boolean) {
    const id = editingId;
    if (id === null) return;
    if (save) onEdit(id, draft);
    setEditingId(null);
    requestAnimationFrame(() => rowRefs.current.get(id)?.focus());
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
      startEdit(note);
    }
  }

  return (
    <section className="review-bar" aria-label={STRINGS.review.region} id={regionId}>
      {expanded && notes.length > 0 ? (
        <div id={listId} className="review-bar__list" role="grid" aria-multiselectable="true" aria-label={STRINGS.review.gridLabel} onKeyDown={onGridKey}>
          {notes.map((note, index) => {
            const ref = rowReference(note);
            const isEditing = editingId === note.id;
            const isSelected = selected.has(note.id);
            const codeChanged = note.refs.some((r) => r.codeChanged);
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
                className={`review-bar__row${isSelected ? ' review-bar__row--selected' : ''}`}
                onFocus={() => setFocusedId(note.id)}
                onMouseEnter={() => onHoverNote?.(note.id)}
                onMouseLeave={() => onHoverNote?.(null)}
                onClick={(e) => toggleSelect(note.id, e)}
                onDoubleClick={() => startEdit(note)}
                onKeyDown={(e) => onRowKey(e, note)}
              >
                <span role="gridcell" className="review-bar__num">{index + 1}</span>
                <span role="gridcell" className="review-bar__ref">
                  {onJump === undefined ? (
                    // No jump in this pane: the reference is text, not a control that does nothing.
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
                  {isEditing ? (
                    <NoteTextArea
                      label={STRINGS.review.inlineLabel(index + 1)}
                      className="review-bar__edit"
                      value={draft}
                      rows={2}
                      autoFocus
                      onChange={setDraft}
                      onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing) return;
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          endEdit(true);
                        } else if (e.key === 'Escape') {
                          // Stops here: the grid's Escape (return to the marker) must not run for an edit.
                          e.preventDefault();
                          e.stopPropagation();
                          endEdit(false);
                        }
                      }}
                      onBlur={() => endEdit(true)}
                    />
                  ) : (
                    <span title={note.text}>{note.text.split('\n')[0]}</span>
                  )}
                  {codeChanged ? (
                    <span className="review-bar__changed">
                      <Icon name="warning" /> {STRINGS.review.codeChanged}
                    </span>
                  ) : null}
                </span>
                <span role="gridcell" className="review-bar__cell-trash">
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
            if (!expanded) onExpand?.();
            setExpanded((v) => !v);
          }}
        >
          <Icon name={expanded ? 'chevron-down' : 'chevron-right'} />
        </Button>
        <span className="review-bar__count">{notes.length > 0 ? STRINGS.review.count(notes.length) : ''}</span>
        {notes.length > 0 ? (
          <Button id={`${regionId}-insert`} compact onPress={() => onInsert(hasSelection ? selectedIds : null)}>
            {hasSelection ? STRINGS.review.insertSelected(selectedIds.length) : STRINGS.review.insert}
          </Button>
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
    </section>
  );
}

// Text for the harness, from the notes to insert.
export function insertTextFor(notes: ReviewNote[], ids: string[] | null): { text: string; ids: string[] } {
  const chosen = ids === null ? notes : notes.filter((n) => ids.includes(n.id));
  return { text: buildInsertText(chosen), ids: chosen.map((n) => n.id) };
}
