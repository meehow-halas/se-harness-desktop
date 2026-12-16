// The review notes of one session (058): loaded from and saved to the ui_state store, one key per session. The list
// lives above the side-pane panels, so it survives a pane change. The last removal (for Restore) is kept in memory only.
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  addNote,
  clearNotes,
  deleteNotes,
  editNote,
  EMPTY_NOTES_STATE,
  parseStoredNotes,
  removeInserted,
  replaceRefs,
  restoreNotes,
  type NoteRef,
  type NotesState,
  type ReviewNote,
  reviewNotesKey,
} from '../../shared/reviewNotes';

type Loaded = { status: 'loading' } | { status: 'ready' } | { status: 'failed' };
type NotesAction =
  | { type: 'load'; notes: ReviewNote[] }
  | { type: 'add'; note: ReviewNote }
  | { type: 'edit'; id: string; text: string }
  | { type: 'delete'; ids: string[] }
  | { type: 'clear' }
  | { type: 'inserted'; ids: string[] }
  | { type: 'restore' }
  | { type: 'refs'; id: string; refs: NoteRef[] };

function reduce(state: NotesState, action: NotesAction): NotesState {
  switch (action.type) {
    case 'load':
      return { notes: action.notes, removed: null };
    case 'add':
      return addNote(state, action.note);
    case 'edit':
      return editNote(state, action.id, action.text);
    case 'delete':
      return deleteNotes(state, action.ids);
    case 'clear':
      return clearNotes(state);
    case 'inserted':
      return removeInserted(state, action.ids);
    case 'restore':
      return restoreNotes(state);
    case 'refs':
      return replaceRefs(state, action.id, action.refs);
  }
}

// The open note composer of a session: what it is about and where it sits. Held with the notes, so a pane switch
// brings the open field back. `returnFocus` is a DOM element: it may be detached by the time the field returns.
export interface ComposerState {
  refs: NoteRef[];
  position: { left: number; top: number };
  returnFocus: HTMLElement | null;
  // Index of the file header that held the selection (focus goes there after Enter); -1 when unknown.
  headerIndex: number;
  // The diff line the popover hangs from (its path and line index in the diff); null for a whole-file note.
  anchor: { path: string; index: number } | null;
}

export interface ReviewNotesApi {
  state: NotesState;
  add(note: ReviewNote): void;
  edit(id: string, text: string): void;
  remove(ids: string[]): void;
  clear(): void;
  markInserted(ids: string[]): void;
  restore(): void;
  replaceRefs(id: string, refs: NoteRef[]): void;
  // The unfinished text of the note composer, kept per session in memory (not stored): it survives a switch of pane or session.
  draft: string;
  setDraft(text: string): void;
  composer: ComposerState | null;
  setComposer(next: ComposerState | null): void;
}

// `onSaveError` is called when the store refuses a save; the notes stay in memory.
// A null session (no session open) holds no notes and saves nothing.
export function useReviewNotes(sessionId: string | null, onSaveError: () => void): ReviewNotesApi {
  const [state, dispatch] = useReducer(reduce, EMPTY_NOTES_STATE);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [composers, setComposers] = useState<Record<string, ComposerState | null>>({});
  const loadedRef = useRef<Loaded>({ status: 'loading' });
  const [, forceLoaded] = useReducer((n: number) => n + 1, 0);
  const saveErrorRef = useRef(onSaveError);
  saveErrorRef.current = onSaveError;
  const sessionRef = useRef(sessionId);
  sessionRef.current = sessionId;
  const stateRef = useRef(state);
  stateRef.current = state;

  // Load this session's notes. Until the load answers, nothing is saved (a save would overwrite stored notes).
  useEffect(() => {
    let cancelled = false;
    // The previous session's list must not leak into this session's pending adds.
    stateRef.current = EMPTY_NOTES_STATE;
    dispatch({ type: 'load', notes: [] });
    if (sessionId === null) {
      loadedRef.current = { status: 'ready' };
      return;
    }
    loadedRef.current = { status: 'loading' };
    window.seh.uiState.get(reviewNotesKey(sessionId)).then(
      (value) => {
        if (cancelled) return;
        // Adds made while the load was pending are kept: stored notes first, then the new ones not stored yet.
        const stored = parseStoredNotes(value);
        const pending = stateRef.current.notes.filter((n) => !stored.some((s) => s.id === n.id));
        const notes = [...stored, ...pending];
        loadedRef.current = { status: 'ready' };
        stateRef.current = { notes, removed: null };
        dispatch({ type: 'load', notes });
        if (pending.length > 0) save(stateRef.current);
        forceLoaded();
      },
      () => {
        if (cancelled) return;
        // A failed read keeps saves blocked: the next save would overwrite the stored notes with an empty list.
        loadedRef.current = { status: 'failed' };
        saveErrorRef.current();
        forceLoaded();
      },
    );
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  // Save after every change of the list (not the removal snapshot, which is memory only).
  const save = useCallback((next: NotesState) => {
    if (loadedRef.current.status !== 'ready' || sessionRef.current === null) return;
    const key = reviewNotesKey(sessionRef.current);
    // JSON round trip: the stored value is plain data, the same shape parseStoredNotes reads back.
    const value = JSON.parse(JSON.stringify(next.notes));
    window.seh.uiState.set(key, value).catch(() => saveErrorRef.current());
  }, []);

  const apply = useCallback(
    (action: NotesAction) => {
      const prev = stateRef.current;
      const next = reduce(prev, action);
      if (next === prev) return;
      stateRef.current = next;
      dispatch(action);
      if (next.notes !== prev.notes) save(next);
    },
    [save],
  );

  return {
    state,
    add: (note) => apply({ type: 'add', note }),
    edit: (id, text) => apply({ type: 'edit', id, text }),
    remove: (ids) => apply({ type: 'delete', ids }),
    clear: () => apply({ type: 'clear' }),
    markInserted: (ids) => apply({ type: 'inserted', ids }),
    restore: () => apply({ type: 'restore' }),
    replaceRefs: (id, refs) => apply({ type: 'refs', id, refs }),
    draft: sessionId === null ? '' : (drafts[sessionId] ?? ''),
    setDraft: (text) => {
      if (sessionRef.current === null) return;
      const key = sessionRef.current;
      setDrafts((prev) => ({ ...prev, [key]: text }));
    },
    composer: sessionId === null ? null : (composers[sessionId] ?? null),
    setComposer: (next) => {
      if (sessionRef.current === null) return;
      const key = sessionRef.current;
      setComposers((prev) => ({ ...prev, [key]: next }));
    },
  };
}
