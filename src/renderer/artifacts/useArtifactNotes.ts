// The review notes of the Artifacts pane (077): the shared bar's state, insertion through the harness with the 058 gate,
// jump (also from another pane's list) and the stale check against the artifact text in the store. Session mode only.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { sourceLinesOf } from '../../shared/artifactNotes';
import type { ArtifactNodeDto } from '../../shared/artifacts';
import { isArtifactRef, isForeignNote, type NoteRef, type ReviewNote } from '../../shared/reviewNotes';
import { refreshStaleNotes, type SourceState } from '../files/filesStale';
import { NO_REFS } from '../files/previewMarks';
import { insertNotesThroughGate } from '../notes/insertNotes';
import type { ReviewNotesApi } from '../notes/useReviewNotes';
import { STRINGS } from '../projects/strings';

export interface ArtifactNotesInput {
  scope: { kind: 'session' | 'workspace' | 'project'; id: string };
  notes: ReviewNotesApi | undefined;
  // Notes are on only in a session.
  session: boolean;
  supported: boolean;
  inputStatus: string | undefined;
  onInsertText: ((text: string) => void) | undefined;
  nodes: Map<string, ArtifactNodeDto>;
  treeLoaded: boolean;
  previewRef: string | null;
  // Selects the artifact in the tree and shows it in the preview.
  openArtifact(ref: string): void;
  rootRef: RefObject<HTMLElement | null>;
  jumpRequest: { ref: NoteRef; token: number } | null;
  onJumpRequestHandled: (() => void) | undefined;
  onJumpElsewhere: ((ref: NoteRef) => void) | undefined;
}

export function useArtifactNotes(input: ArtifactNotesInput) {
  const { notes, session, supported, inputStatus, onInsertText, nodes, treeLoaded, previewRef, openArtifact, rootRef, jumpRequest, onJumpRequestHandled, onJumpElsewhere } = input;
  const scope = input.scope;
  const [barWarning, setBarWarning] = useState<{ text: string; tone: 'blocked' | 'warning' } | null>(null);
  const [focusReq, setFocusReq] = useState<{ ids: string[]; token: number; edit?: boolean } | null>(null);
  const focusTokenRef = useRef(0);
  const [jump, setJump] = useState<{ ref: NoteRef; token: number } | null>(null);
  const jumpTokenRef = useRef(0);
  const handledJumpRef = useRef(0);
  const [hoverIds, setHoverIds] = useState<string[]>([]);
  const notesOn = session && notes !== undefined;
  const notesRef = useRef<ReviewNote[] | undefined>(undefined);
  notesRef.current = notes?.state.notes;
  const statusRef = useRef(inputStatus);
  statusRef.current = inputStatus;
  const insertingRef = useRef(false);
  const staleQueueRef = useRef<Promise<void>>(Promise.resolve());
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const treeLoadedRef = useRef(treeLoaded);
  treeLoadedRef.current = treeLoaded;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;


  const canInsert = supported;
  const hoverRefs = useMemo<NoteRef[]>(() => {
    if (!notesOn || previewRef === null || hoverIds.length === 0) return NO_REFS;
    return (notes?.state.notes ?? []).filter((n) => hoverIds.includes(n.id)).flatMap((n) => n.refs.filter((r) => r.absolutePath === previewRef));
  }, [notes?.state.notes, hoverIds, previewRef, notesOn]);

  // Opens the note's artifact at its place: the tab selects it and the preview scrolls there. A removed artifact is
  // "Artifact not found" and nothing opens (D5).
  // A jump to an artifact the shown tree lacks waits for this visit's read (137).
  const waiting = useRef<NoteRef | null>(null);
  function jumpToRef(ref: NoteRef): void {
    if (!isArtifactRef(ref)) {
      onJumpElsewhere?.(ref);
      return;
    }
    const target = ref.absolutePath;
    waiting.current = null;
    if (!nodesRef.current.has(target) && !treeLoadedRef.current) {
      waiting.current = ref;
      return;
    }
    if (!nodesRef.current.has(target)) {
      setBarWarning({ text: STRINGS.review.artifactNotFound, tone: 'warning' });
      return;
    }
    setBarWarning(null);
    openArtifact(target);
    jumpTokenRef.current += 1;
    setJump({ ref, token: jumpTokenRef.current });
  }

  // A request from another pane's list waits for the tree (a pane that just opened has none yet).
  useEffect(() => {
    if (jumpRequest === null || jumpRequest.token === handledJumpRef.current || !treeLoaded) return;
    handledJumpRef.current = jumpRequest.token;
    jumpToRef(jumpRequest.ref);
    onJumpRequestHandled?.();
    // jumpToRef reads refs and the latest state of this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpRequest?.token, treeLoaded]);

  useEffect(() => {
    const ref = waiting.current;
    if (!treeLoaded || ref === null) return;
    jumpToRef(ref);
    // Only the first read of the visit releases a waiting jump.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [treeLoaded]);

  function onJumpNote(note: ReviewNote): void {
    jumpToRef(note.refs[0]);
  }

  function focusNotes(ids: string[], edit = false): void {
    if (ids.length === 0) return;
    focusTokenRef.current += 1;
    setFocusReq(edit ? { ids: [ids[0]], token: focusTokenRef.current, edit: true } : { ids, token: focusTokenRef.current });
  }

  function focusFirstNoteOfShown(): void {
    const first = notes?.state.notes.find((n) => n.refs.some((r) => r.absolutePath === previewRef));
    if (first !== undefined) focusNotes([first.id]);
  }

  function returnToMarker(id: string | null): void {
    if (id === null) return;
    const markers = Array.from(rootRef.current?.querySelectorAll<HTMLElement>('.files-preview__marker') ?? []);
    markers.find((el) => (el.dataset.noteIds ?? '').split(' ').includes(id))?.focus();
  }

  // What a reference is checked against: the artifact's text in the store. Not an artifact, or a transient failure: skipped.
  // An artifact that is gone: missing, so its text counts as changed.
  async function loadSource(absolutePath: string): Promise<SourceState> {
    if (!absolutePath.startsWith('artifact:/')) return { kind: 'skip' };
    if (treeLoadedRef.current && !nodesRef.current.has(absolutePath)) return { kind: 'missing' };
    try {
      const data = await window.seh.artifacts.read(scopeRef.current, absolutePath);
      return { kind: 'text', lines: sourceLinesOf(data.content) };
    } catch {
      return treeLoadedRef.current && !nodesRef.current.has(absolutePath) ? { kind: 'missing' } : { kind: 'skip' };
    }
  }

  function queueStale(task: () => Promise<void>): Promise<void> {
    const next = staleQueueRef.current.then(task);
    staleQueueRef.current = next.catch(() => undefined);
    return next;
  }

  function storeChanged(list: ReviewNote[], fresh: ReviewNote[]): void {
    fresh.forEach((note, i) => {
      if (note !== list[i]) notes?.replaceRefs(note.id, note.refs);
    });
  }

  // The stale check, then the gate on the notes and the status as they are after it (D4). `extra` is a note added a moment
  // ago that the render has not delivered yet.
  async function insertNotes(ids: string[] | null, extra?: ReviewNote): Promise<void> {
    if (notes === undefined || onInsertText === undefined || insertingRef.current) return;
    if (!canInsert) {
      setBarWarning({ text: STRINGS.review.insertNeedsReferences, tone: 'blocked' });
      return;
    }
    insertingRef.current = true;
    try {
      await queueStale(async () => {
        const base = notesRef.current ?? [];
        const current = extra !== undefined && !base.some((n) => n.id === extra.id) ? [...base, extra] : base;
        const list = ids === null ? current : current.filter((n) => ids.includes(n.id));
        const fresh = await refreshStaleNotes(list, loadSource, isForeignNote);
        storeChanged(list, fresh);
        const now = notes.state.notes;
        const live = fresh.flatMap((n) => {
          const cur = now.find((c) => c.id === n.id) ?? (n.id === extra?.id ? extra : undefined);
          return cur === undefined ? [] : [{ ...cur, refs: n.refs }];
        });
        setBarWarning(insertNotesThroughGate(live, statusRef.current, onInsertText, notes.markInserted).warning);
      });
    } finally {
      insertingRef.current = false;
    }
  }

  // After the shown text is read: the session's notes on artifacts are checked against the store.
  function checkShown(): void {
    if (!notesOn) return;
    void queueStale(async () => {
      const list = (notesRef.current ?? []).filter((n) => n.refs.some(isArtifactRef));
      if (list.length === 0) return;
      storeChanged(list, await refreshStaleNotes(list, loadSource, isForeignNote));
    }).catch(() => undefined);
  }

  return {
    notesOn,
    canInsert,
    barWarning,
    setBarWarning,
    focusReq,
    jump,
    setJump,
    hoverRefs,
    setHoverIds,
    focusNotes,
    focusFirstNoteOfShown,
    returnToMarker,
    onJumpNote,
    insertNotes,
    checkShown,
  };
}
