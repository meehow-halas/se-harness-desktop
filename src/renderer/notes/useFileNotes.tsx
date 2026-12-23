import { useMemo, useRef, useState, type RefObject } from 'react';
import { isForeignNote, refLabel, type NoteRef, type ReviewNote } from '../../shared/reviewNotes';
import { refreshStaleNotes, type SourceState } from '../files/filesStale';
import { STRINGS } from '../projects/strings';
import { Menu, useMenu } from '../ui/Menu';
import { insertNotesThroughGate } from './insertNotes';
import { ReviewNotesBar } from './ReviewNotesBar';
import type { ReviewNotesApi } from './useReviewNotes';

// The session's review notes under a file preview (059), shared by the Files and Tasks panes: the footer bar, insertion
// with its stale check, the preview markers and the jump to a note's place. The pane says how a place is opened.

// A stable empty list for the preview's hover prop (a new array each render would loop its layout effect).
const NO_REFS: NoteRef[] = [];

// The references of the hovered notes that point at the shown file (059 hover highlight).
function hoverRefsFor(notes: ReviewNote[], ids: string[], absolutePath: string): NoteRef[] {
  return notes.filter((n) => ids.includes(n.id)).flatMap((n) => n.refs.filter((r) => r.absolutePath === absolutePath));
}

export function useFileNotes({
  session,
  notes,
  inputStatus,
  onInsertText,
  shownPath,
  panelRef,
  loadSource,
  jumpTo,
}: {
  session: boolean;
  notes?: ReviewNotesApi;
  inputStatus?: string;
  onInsertText?(text: string): void;
  // The absolute path of the file in the preview.
  shownPath: string | null;
  panelRef: RefObject<HTMLDivElement | null>;
  // Reads a file a note points at, for the stale check.
  loadSource(absolutePath: string): Promise<SourceState>;
  // Opens the note's file at its place.
  jumpTo(ref: NoteRef): void;
}) {
  // The latest notes for callbacks that run after an await.
  const notesRef = useRef<ReviewNote[] | undefined>(undefined);
  notesRef.current = notes?.state.notes;
  // The live input status, the in-flight insertion and the stale-check queue (059).
  const statusRef = useRef(inputStatus);
  statusRef.current = inputStatus;
  const insertingRef = useRef(false);
  const staleQueueRef = useRef<Promise<void>>(Promise.resolve());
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
    () => (session && notes !== undefined && shownPath !== null ? hoverRefsFor(notes.state.notes, hoverIds, shownPath) : NO_REFS),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notes?.state.notes, hoverIds, shownPath, session],
  );
  const jumpMenu = useMenu();
  const jumpTokenRef = useRef(0);

  // A note's reference was pressed: one place jumps; several open the menu of places (as in Changes).
  function onJumpNote(note: ReviewNote, anchor: HTMLElement | null): void {
    if (note.refs.length === 1) {
      jumpTo(note.refs[0]);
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
    if (notes === undefined || shownPath === null) return;
    const first = notes.state.notes.find((n) => n.refs.some((r) => r.absolutePath === shownPath));
    if (first === undefined) return;
    focusTokenRef.current += 1;
    setFocusReq({ ids: [first.id], token: focusTokenRef.current });
  }

  // The review props of the previewer (session only).
  const previewProps = {
    notes: session ? notes : undefined,
    inputStatus,
    onInsertText: session ? onInsertText : undefined,
    onNotesCount: session ? focusFirstNoteOfShownFile : undefined,
    jump: session ? jump : null,
    onLoaded: session && notes !== undefined ? checkShownFile : undefined,
    onMarkerPress: session ? focusNotes : undefined,
    onMarkerEdit: session ? editNotes : undefined,
    onMarkerDelete: session ? deleteNotes : undefined,
    hover: hoverRefs,
    onMarkerHover: session ? (ids: string[] | null) => setHoverIds(ids ?? []) : undefined,
  };

  const footer =
    session && notes !== undefined ? (
      <>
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
        <Menu menu={jumpMenu} label={STRINGS.review.jumpMenu} items={jumpRefs.map((r, i) => ({ key: String(i), label: refLabel(r), onSelect: () => jumpTo(r) }))} />
      </>
    ) : null;

  return { previewProps, footer, setBarWarning, setJump, jumpTokenRef };
}
