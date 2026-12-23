import { describe, expect, it } from 'vitest';
import { parseUnifiedDiff, UNCOMMITTED, type ComparisonDto, type DiffLineDto } from '../../src/shared/changes';
import { refComparison, refInComparison, refLabel as labelOf } from '../../src/shared/reviewNotes';
import {
  addNote,
  applyStale,
  asInputStatus,
  buildInsertText,
  checkStale,
  clearNotes,
  deleteNotes,
  editNote,
  EMPTY_NOTES_STATE,
  insertGate,
  parseStoredNotes,
  fileNoteCount,
  lineMarkers,
  refFromLines,
  replaceRefs,
  removeInserted,
  restoreNotes,
  sanitizeText,
  type NoteRef,
  type ReviewNote,
} from '../../src/shared/reviewNotes';

const ref = (overrides: Partial<NoteRef> = {}): NoteRef => ({
  path: 'src/main/foo.ts',
  absolutePath: '/work/repo/src/main/foo.ts',
  startLine: 42,
  endLine: 43,
  side: 'new',
  quote: [
    { type: 'add', text: 'const x = load();' },
    { type: 'context', text: 'return x;' },
  ],
  codeChanged: false,
  ...overrides,
});

const note = (id: string, text: string, refs: NoteRef[] = [ref()]): ReviewNote => ({ id, text, refs });

describe('diff line numbers from @@ headers', () => {
  // The numbers come from the hunk header, not from counting lines of the view. Start values are not the defaults.
  it('numbers context, removed and added lines on their own side', () => {
    const diff = [
      'diff --git a/x b/x',
      '--- a/x',
      '+++ b/x',
      '@@ -17,3 +29,4 @@ function f() {',
      ' keep',
      '-gone',
      '+new one',
      '+new two',
      ' tail',
    ].join('\n');
    const { lines } = parseUnifiedDiff(diff);
    const numbered = lines.map((l) => [l.type, l.oldLine, l.newLine]);
    expect(numbered).toEqual([
      ['hunk', null, null],
      ['context', 17, 29],
      ['remove', 18, null],
      ['add', null, 30],
      ['add', null, 31],
      ['context', 19, 32],
    ]);
  });

  it('restarts numbering at each hunk header', () => {
    const diff = ['@@ -1,1 +1,1 @@', '-a', '+b', '@@ -50,2 +60,2 @@', ' c', '+d'].join('\n');
    const { lines } = parseUnifiedDiff(diff);
    expect(lines.filter((l) => l.type !== 'hunk').map((l) => [l.oldLine, l.newLine])).toEqual([
      [1, null],
      [null, 1],
      [50, 60],
      [null, 61],
    ]);
  });
});

describe('insertion text', () => {
  // The format is the contract with the agent: numbered header with path and range, quote lines, note text.
  it('builds the numbered text with path, range, quote and note', () => {
    const text = buildInsertText([note('a', 'Why no error handling?')]);
    expect(text).toBe('1. src/main/foo.ts:42-43\n> const x = load();\n> return x;\nWhy no error handling?');
  });

  it('uses the single line form and counts notes in order', () => {
    const one = note('a', 'first', [ref({ startLine: 10, endLine: 10, quote: [{ type: 'add', text: 'x' }] })]);
    const two = note('b', 'second', [ref({ path: 'src/other.ts', startLine: 88, endLine: 88, quote: [] })]);
    expect(buildInsertText([one, two])).toBe('1. src/main/foo.ts:10\n> x\nfirst\n\n2. src/other.ts:88\nsecond');
  });

  it('shows the reference only for an empty note', () => {
    expect(buildInsertText([note('a', '')])).toBe('1. src/main/foo.ts:42-43\n> const x = load();\n> return x;');
  });

  it('lists several places in one header and marks removed lines', () => {
    const multi = note(
      'm',
      'Is this really unused?',
      [
        ref({ path: 'src/a.ts', startLine: 10, endLine: 12, quote: [{ type: 'remove', text: 'legacyInit();' }] }),
        ref({ path: 'src/b.ts', startLine: 88, endLine: 88, quote: [{ type: 'add', text: 'legacy();' }] }),
      ],
    );
    expect(buildInsertText([multi])).toBe(
      '1. src/a.ts:10-12, src/b.ts:88 (removed lines)\n> - legacyInit();\n> legacy();\nIs this really unused?',
    );
  });

  it('gives the range and a shortened quote for a long selection', () => {
    const quote = Array.from({ length: 20 }, (_, i) => ({ type: 'add' as const, text: `line ${i + 1}` }));
    const text = buildInsertText([note('long', 'ok', [ref({ startLine: 1, endLine: 20, quote })])]);
    expect(text).toBe(
      [
        '1. src/main/foo.ts:1-20',
        '> line 1',
        '> line 2',
        '> line 3',
        '> line 4',
        '> line 5',
        '> ... (13 more lines)',
        '> line 19',
        '> line 20',
        'ok',
      ].join('\n'),
    );
  });

  it('marks code changed since the comment in the reference', () => {
    const text = buildInsertText([note('c', 'still?', [ref({ codeChanged: true })])]);
    expect(text.split('\n')[0]).toBe('1. src/main/foo.ts:42-43 (code changed since this comment)');
  });

  it('sanitises control characters in quoted code and note text', () => {
    const quoted = note('s', 'bad\u001b[31m text\u0007', [
      ref({ quote: [{ type: 'add', text: 'a\u0000b\u001bc\u007f' }] }),
    ]);
    const text = buildInsertText([quoted]);
    expect(text).toBe('1. src/main/foo.ts:42-43\n> a b c \nbad [31m text');
    expect(sanitizeText('x\r\ny\rz')).toBe('x\ny\nz');
  });

  it('never ends with a newline, so nothing is sent with Enter', () => {
    expect(buildInsertText([note('a', 'text\n\n')]).endsWith('\n')).toBe(false);
  });
});

describe('stale matching', () => {
  const lines = ['one', 'const x = load();', 'return x;', 'two', 'const x = load();', 'return x;', 'three'];

  it('keeps a note on the same place', () => {
    const r = ref({ startLine: 2, endLine: 3 });
    expect(checkStale(r, lines)).toEqual({ kind: 'same' });
  });

  it('moves the line numbers when exactly one other place matches', () => {
    const r = ref({ startLine: 2, endLine: 3 });
    const moved = checkStale(r, ['new top', 'more', 'const x = load();', 'return x;', 'end']);
    expect(moved).toEqual({ kind: 'moved', startLine: 3 });
    expect(applyStale(r, moved)).toMatchObject({ startLine: 3, endLine: 4, codeChanged: false });
  });

  it('marks code changed when several places match', () => {
    const r = ref({ startLine: 20, endLine: 21 });
    expect(checkStale(r, lines)).toEqual({ kind: 'changed' });
    expect(applyStale(r, { kind: 'changed' })).toMatchObject({ codeChanged: true, startLine: 20 });
  });

  it('marks code changed when the text is gone or the file is deleted', () => {
    const r = ref({ startLine: 2, endLine: 3 });
    expect(checkStale(r, ['nothing here'])).toEqual({ kind: 'changed' });
    expect(checkStale(r, null)).toEqual({ kind: 'changed' });
  });

  it('does not check removed lines', () => {
    const r = ref({
      startLine: 2,
      endLine: 2,
      quote: [{ type: 'remove', text: 'deleted long ago' }],
    });
    expect(checkStale(r, ['nothing'])).toEqual({ kind: 'same' });
  });

  it('is re-run after a refresh of the file with notes', () => {
    // One line added above a block that occurs once: the block is found one line lower.
    const unique = ['one', 'unique line a', 'unique line b', 'two'];
    const r = ref({ startLine: 2, endLine: 3, quote: [
      { type: 'add', text: 'unique line a' },
      { type: 'add', text: 'unique line b' },
    ] });
    expect(checkStale(r, unique)).toEqual({ kind: 'same' });
    expect(checkStale(r, ['inserted line', ...unique])).toEqual({ kind: 'moved', startLine: 3 });
  });
});

describe('insertion gate by status', () => {
  it('inserts for idle, working, unknown, off and error', () => {
    for (const status of ['idle', 'working', 'unknown', 'off', 'error'] as const) {
      expect(insertGate(status, { ompInputEmpty: false })).toEqual({ allowed: true, warning: 'none' });
    }
  });

  it('blocks needs_input and says the agent must answer first', () => {
    expect(insertGate('needs_input', { ompInputEmpty: false })).toEqual({ allowed: false, reason: 'needs-answer' });
  });

  it('inserts for omp needs_input when its input line is empty', () => {
    expect(insertGate('needs_input', { ompInputEmpty: true })).toEqual({ allowed: true, warning: 'none' });
  });

  it('blocks starting, exited, killed and lost as not ready', () => {
    for (const status of ['starting', 'exited', 'killed', 'lost'] as const) {
      expect(insertGate(status, { ompInputEmpty: true })).toEqual({ allowed: false, reason: 'not-ready' });
    }
  });

  it('reads an unknown status string as unknown, so insertion is not blocked by a typo', () => {
    expect(asInputStatus('needs_input')).toBe('needs_input');
    expect(asInputStatus('killed')).toBe('killed');
    expect(asInputStatus('something new')).toBe('unknown');
    expect(asInputStatus(undefined)).toBe('unknown');
  });

  it('inserts with a warning for maybe_needs_input', () => {
    expect(insertGate('maybe_needs_input', { ompInputEmpty: false })).toEqual({
      allowed: true,
      warning: 'maybe-waiting',
    });
  });
});

describe('notes list state', () => {
  const a = note('a', 'A');
  const b = note('b', 'B');
  const c = note('c', 'C');

  it('deletes and restores at the original positions', () => {
    let s = [a, b, c].reduce((st, n) => addNote(st, n), EMPTY_NOTES_STATE);
    s = deleteNotes(s, ['a', 'c']);
    expect(s.notes.map((n) => n.id)).toEqual(['b']);
    s = restoreNotes(s);
    expect(s.notes.map((n) => n.id)).toEqual(['a', 'b', 'c']);
  });

  it('clears everything and restores it', () => {
    let s = addNote(addNote(EMPTY_NOTES_STATE, a), b);
    s = clearNotes(s);
    expect(s.notes).toEqual([]);
    expect(s.removed?.kind).toBe('cleared');
    s = restoreNotes(s);
    expect(s.notes.map((n) => n.id)).toEqual(['a', 'b']);
  });

  it('removes only the inserted subset and keeps the rest', () => {
    const s = removeInserted([a, b, c].reduce(addNote, EMPTY_NOTES_STATE), ['b']);
    expect(s.notes.map((n) => n.id)).toEqual(['a', 'c']);
    expect(s.removed?.kind).toBe('inserted');
  });

  it('keeps the list when a new note is added after a removal', () => {
    const s = addNote(deleteNotes(addNote(EMPTY_NOTES_STATE, a), ['a']), b);
    expect(s.removed).toBeNull();
    expect(s.notes.map((n) => n.id)).toEqual(['b']);
  });

  it('edits the text of one note', () => {
    const s = editNote(addNote(EMPTY_NOTES_STATE, a), 'a', 'changed');
    expect(s.notes[0].text).toBe('changed');
  });
});

describe('persistence of notes', () => {
  it('round-trips the stored shape', () => {
    const notes = [note('a', 'A', [ref({ codeChanged: true })])];
    expect(parseStoredNotes(JSON.parse(JSON.stringify(notes)))).toEqual(notes);
  });

  it('drops invalid entries instead of failing', () => {
    const stored: unknown = [
      { id: 'ok', text: 'x', refs: [ref()] },
      { id: 'bad-side', text: 'x', refs: [{ ...ref(), side: 'sideways' }] },
      { id: 'no-refs', text: 'x', refs: [] },
      'junk',
    ];
    expect(parseStoredNotes(stored).map((n) => n.id)).toEqual(['ok']);
    expect(parseStoredNotes({ not: 'an array' })).toEqual([]);
  });
});

describe('reference of a selection', () => {
  // Line numbers come from the diff: a mixed selection uses the new numbering, a removed-only one the old numbering.
  it('uses the new numbering when the selection has new lines, and skips the removed ones', () => {
    const lines: DiffLineDto[] = [
      { type: 'remove', text: 'old call();', oldLine: 18, newLine: null },
      { type: 'add', text: 'new call();', oldLine: null, newLine: 30 },
      { type: 'context', text: 'done();', oldLine: 19, newLine: 31 },
    ];
    const r = refFromLines('src/a.ts', '/r/src/a.ts', lines);
    expect(r).toMatchObject({ startLine: 30, endLine: 31, side: 'new' });
    expect(r.quote.map((q) => q.type)).toEqual(['remove', 'add', 'context']);
  });

  it('uses the old numbering when only removed lines are selected', () => {
    const lines: DiffLineDto[] = [
      { type: 'remove', text: 'gone one();', oldLine: 40, newLine: null },
      { type: 'remove', text: 'gone two();', oldLine: 41, newLine: null },
    ];
    expect(refFromLines('src/b.ts', '/r/src/b.ts', lines)).toMatchObject({ startLine: 40, endLine: 41, side: 'old' });
  });

  it('is a whole-file reference when the selection has no code lines', () => {
    const lines: DiffLineDto[] = [{ type: 'hunk', text: '@@ -1 +1 @@', oldLine: null, newLine: null }];
    expect(refFromLines('src/c.ts', '/r/src/c.ts', lines)).toMatchObject({ startLine: null, endLine: null, quote: [] });
  });
});

describe('markers on commented lines', () => {
  const lines: DiffLineDto[] = [
    { type: 'context', text: 'a', oldLine: 10, newLine: 10 },
    { type: 'add', text: 'b', oldLine: null, newLine: 11 },
    { type: 'add', text: 'c', oldLine: null, newLine: 12 },
    { type: 'context', text: 'd', oldLine: 11, newLine: 13 },
    { type: 'remove', text: 'gone', oldLine: 12, newLine: null },
  ];
  const at = (startLine: number, endLine: number, side: 'new' | 'old' = 'new', codeChanged = false): NoteRef => ({
    path: 'src/m.ts',
    absolutePath: '/r/src/m.ts',
    startLine,
    endLine,
    side,
    quote: [],
    codeChanged,
  });

  it('puts the marker on the first commented line and the strip on the whole range', () => {
    const notes = [note('n1', 'x', [at(11, 13)])];
    const plan = lineMarkers(lines, notes, '/r/src/m.ts');
    expect(plan.markers).toEqual([{ index: 1, noteIds: ['n1'] }]);
    expect([...plan.strip].sort()).toEqual([1, 2, 3]);
  });

  it('groups several notes on one line under one marker', () => {
    const notes = [note('a', '', [at(12, 12)]), note('b', '', [at(12, 12)])];
    const plan = lineMarkers(lines, notes, '/r/src/m.ts');
    expect(plan.markers).toEqual([{ index: 2, noteIds: ['a', 'b'] }]);
  });

  it('gives no line marker to a code-changed note or to a whole-file note, but counts the file', () => {
    const notes = [note('c', '', [at(11, 11, 'new', true)]), note('w', '', [{ ...at(0, 0), startLine: null, endLine: null }])];
    expect(lineMarkers(lines, notes, '/r/src/m.ts').markers).toEqual([]);
    expect(fileNoteCount(notes, '/r/src/m.ts')).toEqual({ count: 2, codeChanged: true });
  });

  it('uses the old numbering for a removed-only reference', () => {
    const notes = [note('r', '', [at(12, 12, 'old')])];
    const plan = lineMarkers(lines, notes, '/r/src/m.ts');
    expect(plan.markers).toEqual([{ index: 4, noteIds: ['r'] }]);
  });

  it('replaces the references of one note and keeps the others', () => {
    const state = [note('a', 'A', [at(1, 1)]), note('b', 'B', [at(2, 2)])].reduce(addNote, EMPTY_NOTES_STATE);
    const next = replaceRefs(state, 'a', [at(5, 5)]);
    expect(next.notes.map((n) => [n.id, n.refs[0].startLine])).toEqual([
      ['a', 5],
      ['b', 2],
    ]);
  });
});

describe('references of another comparison (104)', () => {
  const TRUNK = 'refs/remotes/origin/trunk';
  const all = (base: string | null = null): ComparisonDto => ({ view: 'all', base, commit: null });
  const commit = (id: string): ComparisonDto => ({ view: 'commit', base: null, commit: { id, short: id.slice(0, 7), subject: 's' } });
  const A = 'a'.repeat(40);

  it('only old lines of All changes and lines of a commit remember their comparison', () => {
    expect(refComparison(UNCOMMITTED, TRUNK, 'old')).toBeUndefined();
    expect(refComparison(all(), TRUNK, 'new')).toBeUndefined();
    expect(refComparison(all(), TRUNK, 'old')).toEqual({ base: TRUNK });
    expect(refComparison(all('refs/heads/stack'), TRUNK, 'old')).toEqual({ base: 'refs/heads/stack' });
    expect(refComparison(commit(A), TRUNK, 'new')).toEqual({ commit: A, short: 'aaaaaaa' });
  });

  it('names it before the code-changed mark', () => {
    expect(labelOf(ref({ startLine: 3, endLine: 4, compare: { base: 'refs/heads/feature/x' } }))).toBe(`${ref().path}:3-4 (vs feature/x)`);
    expect(labelOf(ref({ startLine: 3, endLine: 3, compare: { commit: A, short: 'aaaaaaa' }, codeChanged: true }))).toBe(`${ref().path}:3 (commit aaaaaaa) (code changed since this comment)`);
  });

  it('belongs to its own comparison; a plain one to the working tree and HEAD', () => {
    const views = [UNCOMMITTED, all(), all('refs/heads/stack'), commit(A), commit('b'.repeat(40))];
    const seen = (r: NoteRef): boolean[] => views.map((view) => refInComparison(r, view, TRUNK));
    expect(seen(ref({ side: 'new' }))).toEqual([true, true, true, false, false]);
    expect(seen(ref({ side: 'old' }))).toEqual([true, false, false, false, false]);
    expect(seen(ref({ side: 'old', compare: { base: TRUNK } }))).toEqual([false, true, false, false, false]);
    expect(seen(ref({ side: 'new', compare: { commit: A, short: 'aaaaaaa' } }))).toEqual([false, false, false, true, false]);
  });

  it('is not checked against the file on disk', () => {
    const quoted = ref({ startLine: 1, endLine: 1, quote: [{ type: 'add', text: 'x' }] });
    expect(checkStale(quoted, ['y'])).toEqual({ kind: 'changed' });
    expect(checkStale({ ...quoted, compare: { commit: A, short: 'aaaaaaa' } }, ['y'])).toEqual({ kind: 'same' });
    expect(checkStale({ ...quoted, compare: { commit: A, short: 'aaaaaaa' } }, null)).toEqual({ kind: 'same' });
  });

  it('survives the store; an unknown value is left out', () => {
    const notes = [note('n', 't', [ref({ compare: { base: TRUNK } }), ref({ compare: { commit: A, short: 'aaaaaaa' } })])];
    expect(parseStoredNotes(JSON.parse(JSON.stringify(notes)))).toEqual(notes);
    const [odd] = parseStoredNotes([{ id: 'o', text: '', refs: [{ ...ref(), compare: { other: 1 } }] }]);
    expect(odd.refs[0].compare).toBeUndefined();
  });
});
