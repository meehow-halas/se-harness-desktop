// Review notes (058): notes on selected code in the Changes pane, collected per session and inserted into the harness
// input as numbered text. Pure functions only: the text builder, the sanitiser, stale matching, the insertion gate, the
// list state and its persistence. The renderer wires them to the UI; tests cover them directly.

import { baseInUse, branchName, type ComparisonDto, type DiffLineDto } from './changes';

export type QuoteType = 'add' | 'remove' | 'context';

export interface QuoteLine {
  type: QuoteType;
  text: string;
}

// The ui_state key of one session's review notes (058). Main deletes it with the session.
export const REVIEW_NOTES_KEY_PREFIX = 'review-notes:';

export function reviewNotesKey(sessionId: string): string {
  return `${REVIEW_NOTES_KEY_PREFIX}${sessionId}`;
}

// One place a note is about. `path` is already converted to the display form (relative to the session's folder when the
// file is inside it, else absolute). A whole-file reference has no range.
// How a reference reads (the view it came from). 'lines': diff or source lines (058 and Files source / raw / code);
// 'markdown': a formatted Markdown block range; 'csv': table rows by the `#` column; 'json' and 'file': no range.
// Absent in stored values from before 059 means 'lines'.
export type RefKind = 'lines' | 'markdown' | 'csv' | 'json' | 'file';

export interface NoteRef {
  path: string;
  absolutePath: string;
  // 1-based inclusive range; null for a whole-file reference. For 'csv' the range is in row numbers.
  startLine: number | null;
  endLine: number | null;
  // Which numbering the range uses: removed-only selections use the old file.
  side: 'new' | 'old';
  quote: QuoteLine[];
  // Set when stale matching found the code changed (or the file is gone).
  codeChanged: boolean;
  kind?: RefKind;
  // The comparison the line numbers belong to (104), when they are not the working tree's or HEAD's. Absent otherwise,
  // and in notes stored before 104.
  compare?: RefComparison;
}

// Old-side lines of All changes (the full ref name of the base), or any line of a commit.
export type RefComparison = { base: string } | { commit: string; short: string };

// The comparison a reference made in this view has to remember; undefined when its line numbers are the working tree's
// or HEAD's.
export function refComparison(comparison: ComparisonDto, defaultBase: string | null, side: NoteRef['side']): RefComparison | undefined {
  if (comparison.view === 'commit' && comparison.commit !== null) return { commit: comparison.commit.id, short: comparison.commit.short };
  const base = baseInUse(comparison, defaultBase);
  return comparison.view === 'all' && side === 'old' && base !== null ? { base } : undefined;
}

// Whether the reference's line numbers are those of the diffs in this view.
export function refInComparison(ref: NoteRef, comparison: ComparisonDto, defaultBase: string | null): boolean {
  const here = refComparison(comparison, defaultBase, ref.side);
  const own = ref.compare;
  if (own === undefined) return comparison.view === 'uncommitted' || (comparison.view === 'all' && ref.side === 'new');
  if (here === undefined) return false;
  if ('commit' in own) return 'commit' in here && own.commit === here.commit;
  return 'base' in here && own.base === here.base;
}

function comparisonSuffix(compare: RefComparison | undefined): string {
  if (compare === undefined) return '';
  return 'commit' in compare ? ` (commit ${compare.short})` : ` (vs ${branchName(compare.base)})`;
}

export interface ReviewNote {
  id: string;
  // The note text; empty allowed (the note then inserts the reference only).
  text: string;
  refs: NoteRef[];
  // The worktree the note was made in (its path); null is the session's own folder. Absent in notes stored before 061
  // means null. The references are checked and opened in that worktree only.
  worktree?: string | null;
  // The seh project it was made in (113): shown only while that project is. Absent outside a seh directory and for
  // artifact notes, which every project shows.
  project?: string;
}

// A note made in a worktree other than the session's folder, where the agent works (061): its reference is shown and
// marked, but not opened or checked against files here. The shown worktree does not matter.
export function isForeignNote(note: ReviewNote): boolean {
  return typeof note.worktree === 'string';
}

export const MAX_QUOTE_LINES = 10;
const QUOTE_HEAD_LINES = 5;
const QUOTE_TAIL_LINES = 2;

// Control characters that must not reach the agent's input (ESC sequences, NUL, bell, carriage returns). Tabs and
// newlines are kept by the note text; quoted code is single-line, so newlines never occur there.
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

export function sanitizeLine(text: string): string {
  return text.replace(/\r/g, '').replace(CONTROL_CHARS, ' ');
}

export function sanitizeText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, ' ');
}

// A reference to an artifact (077): its path is the `artifact:/<path>` reference, which is also its key.
export const ARTIFACT_REF_PREFIX = 'artifact:/';

export function isArtifactRef(ref: Pick<NoteRef, 'absolutePath'>): boolean {
  return ref.absolutePath.startsWith(ARTIFACT_REF_PREFIX);
}

// "path:12-18", "path:12" for one line, "path" for a whole file, with the code-changed suffix when set.
export function refLabel(ref: NoteRef): string {
  const suffix = ref.codeChanged ? ' (code changed since this comment)' : '';
  const kind = ref.kind ?? 'lines';
  if (kind === 'json' || kind === 'file' || ref.startLine === null || ref.endLine === null) {
    return `${ref.path}${suffix}`;
  }
  if (kind === 'csv') {
    const rows = ref.startLine === ref.endLine ? `row ${ref.startLine}` : `rows ${ref.startLine}-${ref.endLine}`;
    return `${ref.path} ${rows}${suffix}`;
  }
  const range = ref.startLine === ref.endLine ? `:${ref.startLine}` : `:${ref.startLine}-${ref.endLine}`;
  const block = kind === 'markdown' ? ' (block)' : '';
  return `${ref.path}${range}${block}${comparisonSuffix(ref.compare)}${suffix}`;
}

// Quote lines as sent: "> " + code, removed lines as "> - " + code. Long selections keep the head and the tail.
export function quoteBlock(quote: QuoteLine[]): string[] {
  const rendered = quote.map((line) => `> ${line.type === 'remove' ? '- ' : ''}${sanitizeLine(line.text)}`);
  if (rendered.length <= MAX_QUOTE_LINES) return rendered;
  const omitted = rendered.length - QUOTE_HEAD_LINES - QUOTE_TAIL_LINES;
  return [
    ...rendered.slice(0, QUOTE_HEAD_LINES),
    `> ... (${omitted} more lines)`,
    ...rendered.slice(rendered.length - QUOTE_TAIL_LINES),
  ];
}

// The text of one note: "n. refs", quote, note text. Several references show their quotes one after another.
export function noteBlock(note: ReviewNote, number: number): string {
  const refs = note.refs.map(refLabel).join(', ');
  const removed = note.refs.some((ref) => ref.quote.some((line) => line.type === 'remove'));
  const header = `${number}. ${refs}${removed ? ' (removed lines)' : ''}`;
  // A note made in a chosen worktree names it: the agent works in the session's folder, so the file may be elsewhere (061).
  const worktree = typeof note.worktree === 'string' ? [`Worktree: ${sanitizeLine(note.worktree)}`] : [];
  const quote = note.refs.flatMap((ref) => quoteBlock(ref.quote));
  const text = sanitizeText(note.text).replace(/\s+$/, '');
  return [header, ...worktree, ...quote, ...(text === '' ? [] : [text])].join('\n');
}

// The text inserted into the harness for the given notes, numbered in the order given. No trailing newline: the
// insertion never sends Enter.
export function buildInsertText(notes: ReviewNote[]): string {
  return notes.map((note, i) => noteBlock(note, i + 1)).join('\n\n');
}

// --- Stale matching -------------------------------------------------------------------------------------------------

export type StaleResult =
  | { kind: 'same' }
  | { kind: 'moved'; startLine: number }
  | { kind: 'changed' };

// The lines of the quote that exist in the current file (added and context lines, in order). Removed lines are not
// checked.
export function currentSideLines(quote: QuoteLine[]): string[] {
  return quote.filter((line) => line.type !== 'remove').map((line) => line.text);
}

// Finds the remembered code in the current file lines (exact text, 0-based start indices). Same place: nothing to do.
// Exactly one other place: the new start line is returned. Not found or several places: changed.
export function checkStale(ref: NoteRef, fileLines: string[] | null): StaleResult {
  // Line references are matched by their text; Markdown, CSV, JSON and file references of files are not (059 gap). An
  // artifact reference of either view is matched by its quote, which holds the source lines of its range (077).
  const kind = ref.kind ?? 'lines';
  if (kind !== 'lines' && !(kind === 'markdown' && isArtifactRef(ref))) return { kind: 'same' };
  // The lines of another comparison are not the file's (104).
  if (ref.side !== 'new' || ref.startLine === null || ref.compare !== undefined) return { kind: 'same' };
  const expected = currentSideLines(ref.quote);
  if (expected.length === 0) return { kind: 'same' };
  if (fileLines === null) return { kind: 'changed' };
  const matches: number[] = [];
  for (let i = 0; i + expected.length <= fileLines.length; i += 1) {
    if (expected.every((line, k) => fileLines[i + k] === line)) matches.push(i);
  }
  const expectedStart = ref.startLine - 1;
  if (matches.includes(expectedStart)) return { kind: 'same' };
  if (matches.length === 1) return { kind: 'moved', startLine: matches[0] + 1 };
  return { kind: 'changed' };
}

// Applies a stale result to a reference: line numbers follow a moved match; a changed reference keeps its range and
// gets the code-changed mark.
export function applyStale(ref: NoteRef, result: StaleResult): NoteRef {
  if (result.kind === 'same') return ref;
  if (result.kind === 'changed') return { ...ref, codeChanged: true };
  const length = ref.endLine !== null && ref.startLine !== null ? ref.endLine - ref.startLine : 0;
  return { ...ref, startLine: result.startLine, endLine: result.startLine + length, codeChanged: false };
}

// --- Insertion gate ---------------------------------------------------------------------------------------------------

// Session statuses (src/main/status/adapters.ts SESSION_STATUSES, plus the aggregate's maybe_needs_input and the
// session lifecycle exited / killed / lost, src/shared/api.ts SessionStatusDto).
export type InputStatus =
  | 'starting'
  | 'working'
  | 'needs_input'
  | 'maybe_needs_input'
  | 'idle'
  | 'error'
  | 'unknown'
  | 'off'
  | 'exited'
  | 'killed'
  | 'lost';

const INPUT_STATUSES: readonly InputStatus[] = [
  'starting',
  'working',
  'needs_input',
  'maybe_needs_input',
  'idle',
  'error',
  'unknown',
  'off',
  'exited',
  'killed',
  'lost',
];

// A status string from the renderer's live map. Anything unknown counts as 'unknown' (insertion allowed, as for an
// unknown status in the table).
export function asInputStatus(value: string | undefined): InputStatus {
  const found = INPUT_STATUSES.find((s) => s === value);
  return found ?? 'unknown';
}

export type InsertGate =
  | { allowed: true; warning: 'none' | 'maybe-waiting' }
  | { allowed: false; reason: 'needs-answer' | 'not-ready' };

// `omp` with needs_input and an empty input line inserts anyway: its status never returns to working after an approval.
export function insertGate(status: InputStatus, options: { ompInputEmpty: boolean }): InsertGate {
  switch (status) {
    case 'idle':
    case 'working':
    case 'unknown':
    case 'off':
    case 'error':
      return { allowed: true, warning: 'none' };
    case 'maybe_needs_input':
      return { allowed: true, warning: 'maybe-waiting' };
    case 'needs_input':
      return options.ompInputEmpty ? { allowed: true, warning: 'none' } : { allowed: false, reason: 'needs-answer' };
    case 'starting':
    case 'exited':
    case 'killed':
    case 'lost':
      return { allowed: false, reason: 'not-ready' };
  }
}

// --- List state -------------------------------------------------------------------------------------------------------

// The removed notes of the last operation (delete, clear, insert), kept in memory only, with their positions.
export interface RemovedNotes {
  kind: 'inserted' | 'cleared' | 'deleted';
  entries: Array<{ note: ReviewNote; index: number }>;
}

export interface NotesState {
  notes: ReviewNote[];
  removed: RemovedNotes | null;
}

export const EMPTY_NOTES_STATE: NotesState = { notes: [], removed: null };

export function addNote(state: NotesState, note: ReviewNote): NotesState {
  return { notes: [...state.notes, note], removed: null };
}

export function editNote(state: NotesState, id: string, text: string): NotesState {
  return { notes: state.notes.map((n) => (n.id === id ? { ...n, text } : n)), removed: state.removed };
}

// Takes the notes with these ids out of the list, remembering them (with their positions) for Restore.
function takeNotes(state: NotesState, ids: string[], kind: RemovedNotes['kind']): NotesState {
  const entries = state.notes
    .map((note, index) => ({ note, index }))
    .filter((entry) => ids.includes(entry.note.id));
  if (entries.length === 0) return state;
  return {
    notes: state.notes.filter((n) => !ids.includes(n.id)),
    removed: { kind, entries },
  };
}

export function deleteNotes(state: NotesState, ids: string[]): NotesState {
  return takeNotes(state, ids, 'deleted');
}

export function clearNotes(state: NotesState): NotesState {
  if (state.notes.length === 0) return state;
  return {
    notes: [],
    removed: { kind: 'cleared', entries: state.notes.map((note, index) => ({ note, index })) },
  };
}

// Removes the notes that were inserted (all of them, or the selected subset); the rest stay.
export function removeInserted(state: NotesState, ids: string[]): NotesState {
  return takeNotes(state, ids, 'inserted');
}

// Puts the last removed notes back at their positions. Only the list comes back, not the harness input.
export function restoreNotes(state: NotesState): NotesState {
  if (state.removed === null) return state;
  const notes = [...state.notes];
  const entries = [...state.removed.entries].sort((a, b) => a.index - b.index);
  for (const entry of entries) {
    notes.splice(Math.min(entry.index, notes.length), 0, entry.note);
  }
  return { notes, removed: null };
}

// --- Persistence (ui_state value) -------------------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseQuote(value: unknown): QuoteLine[] | null {
  if (!Array.isArray(value)) return null;
  const quote: QuoteLine[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const { type, text } = item;
    if ((type !== 'add' && type !== 'remove' && type !== 'context') || typeof text !== 'string') return null;
    quote.push({ type, text });
  }
  return quote;
}

function isNoteRef(ref: NoteRef | null): ref is NoteRef {
  return ref !== null;
}

const REF_KINDS: readonly RefKind[] = ['lines', 'markdown', 'csv', 'json', 'file'];

function isRefKind(value: unknown): value is RefKind {
  return REF_KINDS.some((k) => k === value);
}

function parseRefComparison(value: unknown): RefComparison | undefined {
  if (!isRecord(value)) return undefined;
  if (typeof value.commit === 'string' && typeof value.short === 'string') return { commit: value.commit, short: value.short };
  return typeof value.base === 'string' ? { base: value.base } : undefined;
}

function parseRef(value: unknown): NoteRef | null {
  if (!isRecord(value)) return null;
  const { path, absolutePath, startLine, endLine, side, quote, codeChanged, kind, compare } = value;
  if (typeof path !== 'string' || typeof absolutePath !== 'string') return null;
  if (startLine !== null && typeof startLine !== 'number') return null;
  if (endLine !== null && typeof endLine !== 'number') return null;
  if (side !== 'new' && side !== 'old') return null;
  if (typeof codeChanged !== 'boolean') return null;
  // A value from before the kind existed has none: it is a line reference (checked by `?? 'lines'`), and it stays so.
  // A kind this version does not know (a later version wrote it) keeps the note as a whole-file reference: no range.
  const parsedKind: RefKind | undefined = kind === undefined ? undefined : isRefKind(kind) ? kind : 'file';
  const parsedQuote = parseQuote(quote);
  if (parsedQuote === null) return null;
  const parsedCompare = parseRefComparison(compare);
  return {
    path,
    absolutePath,
    startLine,
    endLine,
    side,
    quote: parsedQuote,
    codeChanged,
    ...(parsedKind === undefined ? {} : { kind: parsedKind }),
    ...(parsedCompare === undefined ? {} : { compare: parsedCompare }),
  };
}

// Reads the stored notes. Anything that does not match the shape is dropped; a broken value yields an empty list.
export function parseStoredNotes(value: unknown): ReviewNote[] {
  if (!Array.isArray(value)) return [];
  const notes: ReviewNote[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const { id, text, refs, worktree, project } = item;
    if (typeof id !== 'string' || typeof text !== 'string' || !Array.isArray(refs)) continue;
    const parsedRefs = refs.map(parseRef).filter(isNoteRef);
    if (parsedRefs.length === 0 || parsedRefs.length !== refs.length) continue;
    const note: ReviewNote = { id, text, refs: parsedRefs };
    if (typeof worktree === 'string' || worktree === null) note.worktree = worktree;
    if (typeof project === 'string') note.project = project;
    notes.push(note);
  }
  return notes;
}

// The references of a selection in one file: the lines from first to last selected, hunk and meta lines left out.
// The range uses the new numbering, or the old one when only removed lines are selected (058 line numbers).
export function refFromLines(path: string, absolutePath: string, lines: DiffLineDto[]): NoteRef {
  const code = lines.filter((l) => l.type === 'add' || l.type === 'remove' || l.type === 'context');
  const quote: QuoteLine[] = code.map((l) => ({ type: l.type === 'add' ? 'add' : l.type === 'remove' ? 'remove' : 'context', text: l.text }));
  const news = code.filter((l) => l.type !== 'remove' && l.newLine !== null);
  if (news.length > 0) {
    return { path, absolutePath, startLine: news[0].newLine, endLine: news[news.length - 1].newLine, side: 'new', quote, codeChanged: false, kind: 'lines' };
  }
  const olds = code.filter((l) => l.oldLine !== null);
  if (olds.length === 0) return { path, absolutePath, startLine: null, endLine: null, side: 'new', quote, codeChanged: false, kind: 'lines' };
  return { path, absolutePath, startLine: olds[0].oldLine, endLine: olds[olds.length - 1].oldLine, side: 'old', quote, codeChanged: false, kind: 'lines' };
}

// --- Markers and file counts (058) ------------------------------------------------------------------------------------

// Replaces the references of one note (stale matching, 058). The text and the order of the notes stay.
export function replaceRefs(state: NotesState, id: string, refs: NoteRef[]): NotesState {
  if (!state.notes.some((n) => n.id === id)) return state;
  return { notes: state.notes.map((n) => (n.id === id ? { ...n, refs } : n)), removed: state.removed };
}

export interface LineMarkers {
  // The first commented line of each group of notes on one line, with the notes that start there.
  markers: Array<{ index: number; noteIds: string[] }>;
  // Diff line indexes inside a commented range (the narrow strip). Markers and the strip are outside the quote.
  strip: Set<number>;
}

// Where the markers of one file sit in its diff lines. A reference uses the numbering of its side. A code-changed
// note has no line marker; a whole-file reference has none either (only the file count, see fileNoteCount).
// `inView`: whether a reference's line numbers are those of these lines (104).
export function lineMarkers(lines: DiffLineDto[], notes: ReviewNote[], absolutePath: string, inView: (ref: NoteRef) => boolean = () => true): LineMarkers {
  const byIndex = new Map<number, string[]>();
  const strip = new Set<number>();
  for (const note of notes) {
    for (const ref of note.refs) {
      if (ref.absolutePath !== absolutePath || ref.startLine === null || ref.endLine === null || ref.codeChanged || !inView(ref)) continue;
      // Only line references have a line marker; Markdown blocks, CSV rows and the other views are counted, not marked.
      if ((ref.kind ?? 'lines') !== 'lines') continue;
      const key = ref.side === 'new' ? 'newLine' : 'oldLine';
      const inRange: number[] = [];
      lines.forEach((line, index) => {
        const value = line[key];
        if (value !== null && ref.startLine !== null && ref.endLine !== null && value >= ref.startLine && value <= ref.endLine) {
          inRange.push(index);
        }
      });
      if (inRange.length === 0) continue;
      for (const index of inRange) strip.add(index);
      const first = inRange[0];
      const ids = byIndex.get(first) ?? [];
      if (!ids.includes(note.id)) byIndex.set(first, [...ids, note.id]);
    }
  }
  const markers = [...byIndex.entries()].sort((a, b) => a[0] - b[0]).map(([index, noteIds]) => ({ index, noteIds }));
  return { markers, strip };
}

// How many notes have a reference in this file, and whether one of them is code changed (the header count, 058).
export function fileNoteCount(notes: ReviewNote[], absolutePath: string): { count: number; codeChanged: boolean } {
  let count = 0;
  let codeChanged = false;
  for (const note of notes) {
    const refs = note.refs.filter((ref) => ref.absolutePath === absolutePath);
    if (refs.length === 0) continue;
    count += 1;
    if (refs.some((ref) => ref.codeChanged)) codeChanged = true;
  }
  return { count, codeChanged };
}

// The seh project whose directory holds the file (the deepest one); null: it lies in none.
export function projectOfPath(absolutePath: string, dirs: Record<string, string>): string | null {
  let best: { name: string; length: number } | null = null;
  for (const [name, dir] of Object.entries(dirs)) {
    if (absolutePath.startsWith(`${dir}/`) && (best === null || dir.length > best.length)) best = { name, length: dir.length };
  }
  return best?.name ?? null;
}

// Whether a view of `project` shows the note (113). `null`: the view has no seh project and shows every note.
export function noteInProject(note: ReviewNote, project: string | null): boolean {
  return project === null || note.project === undefined || note.project === project || note.refs.every(isArtifactRef);
}
