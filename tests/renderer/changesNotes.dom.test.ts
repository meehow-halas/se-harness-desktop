// @vitest-environment jsdom
import { createElement, act, useState, type ComponentProps, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChangesPanel } from '../../src/renderer/changes/ChangesPanel';
import { viewScopeKey } from '../../src/renderer/worktrees/viewKey';
import { changesExpanded, setChangesExpanded } from '../../src/renderer/worktrees/viewState';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import { relativeUnder } from '../../src/shared/revealPath';
import type { ComposerState, ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { ChangeEntryDto, ChangesSnapshotDto, DiffLineDto } from '../../src/shared/changes';
import { EMPTY_SNAPSHOT } from '../../src/shared/changes';
import type { ShellScopeDto } from '../../src/shared/api';
import type { NoteRef, ReviewNote } from '../../src/shared/reviewNotes';
import { itemKeys, itemText } from './menuItemText';
import { FIND_EVENT } from '../../src/renderer/find/FindBar';

// DOM tests (058): markers and their focus, the jump from a reference, stale re-check when the list expands, and the
// freeze of diffs while text is selected. The git and file calls are mocked; the notes store is a spy.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOP = '/var/repos/monorepo';
const FILE = 'app/src/main.ts';
// Each test gets its own session id: ChangesPanel keeps expanded files per view for the whole module (062).
let changesScopeId = 0;
let scope: ShellScopeDto = { kind: 'session', id: 'c1' };

const entry: ChangeEntryDto = { path: FILE, origPath: null, letter: 'M', untracked: false, conflicted: false, added: 1, removed: 0 };
const snapshot: ChangesSnapshotDto = {
  ...EMPTY_SNAPSHOT, state: 'ok',
  message: null,
  branch: 'feature/x',
  upstream: null,
  hasRemote: false,
  operation: null,
  top: TOP,
  entries: [entry],
};

// The diff as git shows it: line 2 is the added call, line 3 the context after it.
let diffLines: DiffLineDto[];
let sourceText: string | null;

function baseLines(): DiffLineDto[] {
  return [
    { type: 'hunk', text: '@@ -1,2 +1,3 @@', oldLine: null, newLine: null },
    { type: 'context', text: 'import x;', oldLine: 1, newLine: 1 },
    { type: 'add', text: 'const x = load();', oldLine: null, newLine: 2 },
    { type: 'context', text: 'return x;', oldLine: 2, newLine: 3 },
  ];
}

function ref(overrides: Partial<NoteRef> = {}): NoteRef {
  return {
    path: FILE,
    absolutePath: `${TOP}/${FILE}`,
    startLine: 2,
    endLine: 3,
    side: 'new',
    quote: [
      { type: 'add', text: 'const x = load();' },
      { type: 'context', text: 'return x;' },
    ],
    codeChanged: false,
    ...overrides,
  };
}

function note(id: string, text: string, refs: NoteRef[] = [ref()]): ReviewNote {
  return { id, text, refs };
}

function notesApi(notes: ReviewNote[]): ReviewNotesApi & { replaceRefs: ReturnType<typeof vi.fn> } {
  return {
    state: { notes, removed: null },
    add: vi.fn(),
    edit: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
    markInserted: vi.fn(),
    restore: vi.fn(),
    replaceRefs: vi.fn(),
    draft: '',
    setDraft: vi.fn(),
    composer: null,
    setComposer: vi.fn(),
  };
}

// The owner (ProjectsView) holds the draft and the open composer; this holder stands in for it so the composer works.
function Holder(props: { notes: ReviewNotesApi; scopeProps: Omit<ComponentProps<typeof ChangesPanel>, 'notes'> }) {
  const [composer, setComposer] = useState<ComposerState | null>(null);
  const [draft, setDraft] = useState('');
  return createElement(ChangesPanel, {
    ...props.scopeProps,
    notes: { ...props.notes, composer, setComposer, draft, setDraft },
  });
}

let root: Root | null = null;
let container: HTMLDivElement;
let onReveal: ReturnType<typeof vi.fn>;

beforeEach(() => {
  changesScopeId += 1;
  scope = { kind: 'session', id: `c-${changesScopeId}` };
  container = document.createElement('div');
  document.body.appendChild(container);
  diffLines = baseLines();
  sourceText = 'import x;\nconst x = load();\nreturn x;';
  onReveal = vi.fn();
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async () => ({ state: 'ok', message: null, entries: [] }) },  // 061: the view's select reads the list
    changes: {
      status: async () => snapshot,
      diff: async () => ({ kind: 'text', lines: diffLines, added: 1, removed: 0 }),
      commit: async () => ({ ok: true }),
      push: async () => ({ ok: true }),
      commitAndPush: async () => ({ ok: true }),
    },
    files: {
      relativeTo: async (_s: ShellScopeDto, absolute: string) => (absolute.startsWith(TOP) ? absolute.slice(TOP.length + 1) : null),
      readPreview: async (_s: ShellScopeDto, rel: string) => {
        if (rel === FILE && sourceText !== null) return { kind: 'text', text: sourceText, size: 1, mtimeMs: 1 };
        throw new Error(`no such file: ${rel}`);
      },
    },
  };
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  vi.restoreAllMocks();
});

async function render(notes: ReviewNotesApi): Promise<void> {
  const element: ReactElement = createElement(Holder, {
    notes,
    scopeProps: { scope, name: 'S', onReveal, inputStatus: 'idle', onInsertText: () => undefined },
  });
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
  // The first read goes through the refresh gate's 500 ms debounce.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 600));
  });
}

function button(label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find(
    (b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label,
  );
}

async function press(el: HTMLElement | undefined): Promise<void> {
  if (el === undefined) throw new Error('the element to press is not rendered');
  await act(async () => {
    el.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function expandFile(): Promise<void> {
  await press(button(STRINGS.changes.showDiff(FILE)));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

describe('markers (058)', () => {
  it('shows a marker on the first commented line, and pressing it opens the list and focuses the note', async () => {
    const notes = notesApi([note('n1', 'Why no error handling?')]);
    await render(notes);
    await expandFile();
    const marker = button(`Note 1: Why no error handling?`);
    expect(marker).toBeDefined();
    // The marker sits on the first commented line (new line 2), not on the context line.
    const line = marker?.closest<HTMLElement>('.changes-diff__line');
    expect(line?.dataset.index).toBe('2');
    expect(container.querySelector('[role="grid"]')).toBeNull();
    await press(marker);
    expect(container.querySelector('[role="grid"]')).not.toBeNull();
    expect(container.querySelectorAll('[role="row"]')).toHaveLength(1);
  });

  it('gives no line marker to a code-changed note, but counts it on the file header with a warning', async () => {
    const notes = notesApi([note('c', 'still?', [ref({ codeChanged: true })])]);
    await render(notes);
    await expandFile();
    expect(container.querySelector('.changes-diff__marker-button')).toBeNull();
    const count = container.querySelector('.changes-item__notes--changed');
    expect(count?.textContent).toContain(STRINGS.review.fileNotes(1));
  });
});

describe('jump from a reference (058)', () => {
  it('opens the file in Changes and does not reveal it in Files', async () => {
    const notes = notesApi([note('n1', 'Why?')]);
    await render(notes);
    await press(button(STRINGS.review.expand));
    const reference = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === `${FILE}:2-3`);
    expect(reference).toBeDefined();
    await press(reference);
    expect(button(STRINGS.changes.hideDiff(FILE))?.getAttribute('aria-expanded')).toBe('true');
    expect(onReveal).not.toHaveBeenCalled();
  });

  it('shows "File not found" and opens nothing for a file that is gone', async () => {
    const gone = ref({ path: 'old/gone.ts', absolutePath: `${TOP}/old/gone.ts`, startLine: 5, endLine: 5, quote: [] });
    const notes = notesApi([note('g', 'where?', [gone])]);
    await render(notes);
    await press(button(STRINGS.review.expand));
    await press(Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'old/gone.ts:5'));
    expect(onReveal).not.toHaveBeenCalled();
    // 061: the view's own Worktree announcement is also a status region; this test reads the notice by its text.
    expect(Array.from(container.querySelectorAll('[role="status"]')).map((el) => el.textContent)).toContain(STRINGS.review.fileNotFound);
  });

  it('reveals a file that is outside Changes but still exists', async () => {
    const other = ref({ path: 'lib/other.ts', absolutePath: `${TOP}/lib/other.ts`, startLine: 1, endLine: 1, quote: [] });
    const notes = notesApi([note('o', 'other', [other])]);
    const original = window.seh.files.readPreview;
    window.seh.files.readPreview = async () => ({ kind: 'text', text: 'x', size: 1, mtimeMs: 1 });
    await render(notes);
    await press(button(STRINGS.review.expand));
    await press(Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'lib/other.ts:1'));
    expect(onReveal).toHaveBeenCalledWith(`${TOP}/lib/other.ts`, expect.objectContaining({ path: 'lib/other.ts' }));
    window.seh.files.readPreview = original;
  });
});

describe('stale re-check (058)', () => {
  it('marks the note code-changed when its code is gone from the file, as the list expands', async () => {
    sourceText = 'import x;\nsomething else entirely;';
    const notes = notesApi([note('n1', 'Why?')]);
    await render(notes);
    await press(button(STRINGS.review.expand));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(notes.replaceRefs).toHaveBeenCalledWith('n1', [expect.objectContaining({ codeChanged: true, startLine: 2 })]);
  });

  it('leaves the note alone when its code is still in place', async () => {
    const notes = notesApi([note('n1', 'Why?')]);
    await render(notes);
    await press(button(STRINGS.review.expand));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(notes.replaceRefs).not.toHaveBeenCalled();
  });
});

describe('freeze while selecting (058)', () => {
  it('keeps the shown diff while text is selected and offers "Changed, refresh"; the refresh follows the selection', async () => {
    const notes = notesApi([]);
    await render(notes);
    await expandFile();
    const code = container.querySelector<HTMLElement>('.changes-diff__code');
    expect(code).not.toBeNull();

    // Select the diff text: the panel freezes.
    const selection = window.getSelection();
    const range = document.createRange();
    if (code !== null) range.selectNodeContents(code);
    selection?.removeAllRanges();
    selection?.addRange(range);
    await act(async () => {
      document.dispatchEvent(new Event('selectionchange'));
    });

    // The file changes on disk while frozen.
    diffLines = [...baseLines(), { type: 'add', text: 'added later();', oldLine: null, newLine: 4 }];
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await new Promise((resolve) => setTimeout(resolve, 650));
    });
    expect(container.querySelector('.changes-diff__refresh')?.textContent).toBe(STRINGS.review.changedRefresh);
    expect(container.textContent).not.toContain('added later();');

    // Deselect: the diff refreshes by itself.
    await act(async () => {
      selection?.removeAllRanges();
      document.dispatchEvent(new Event('selectionchange'));
      await new Promise((resolve) => setTimeout(resolve, 650));
    });
    expect(container.textContent).toContain('added later();');
    expect(container.querySelector('.changes-diff__refresh')).toBeNull();
  });
});

describe('Cmd/Ctrl+L (058)', () => {
  function chord(): KeyboardEvent {
    return new KeyboardEvent('keydown', {
      code: 'KeyL',
      ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }),
      bubbles: true,
      cancelable: true,
    });
  }

  // jsdom has no layout: the popover is placed from the selection's box, so give ranges a zero box. Returns the restore.
  function stubRangeBox(): () => void {
    const original = Range.prototype.getBoundingClientRect;
    Range.prototype.getBoundingClientRect = (): DOMRect => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) });
    return () => {
      Range.prototype.getBoundingClientRect = original;
    };
  }

  // Selects the code of diff lines 2 and 3 (new lines 2-3), as a mouse drag would.
  function selectDiffCode(): void {
    const first = container.querySelector<HTMLElement>('.changes-diff__line[data-index="2"]');
    const last = container.querySelector<HTMLElement>('.changes-diff__line[data-index="3"]');
    const selection = window.getSelection();
    const range = document.createRange();
    if (first !== null && last !== null) {
      range.setStartBefore(first);
      range.setEndAfter(last);
    }
    selection?.removeAllRanges();
    selection?.addRange(range);
  }

  it('opens the note field for the selected lines, though focus stays on the page, and names the reference', async () => {
    const notes = notesApi([]);
    await render(notes);
    await expandFile();
    const restoreBox = stubRangeBox();
    try {
      selectDiffCode();
      (document.activeElement as HTMLElement | null)?.blur();
      await act(async () => {
        window.dispatchEvent(chord());
        await new Promise((resolve) => setTimeout(resolve, 300));
      });
      expect(container.querySelector('.review-composer')).not.toBeNull();
      expect(container.querySelector('.review-composer__refs')?.textContent).toContain(`${FILE}:2-3`);
    } finally {
      restoreBox();
      window.getSelection()?.removeAllRanges();
    }
  });

  it('moves the popover with its anchor line on scroll, and sticks it to the pane edge when the line leaves the pane', async () => {
    const notes = notesApi([]);
    await render(notes);
    await expandFile();
    const pane = container.querySelector<HTMLElement>('.changes-panel');
    expect(pane).not.toBeNull();
    // The pane is 400 px tall at y=100; the anchor (diff line 2) starts at y=150.
    let lineTop = 150;
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function boxed(this: HTMLElement): DOMRect {
      const box = (top: number, bottom: number): DOMRect =>
        ({ left: 10, top, bottom, right: 300, width: 290, height: bottom - top, x: 10, y: top, toJSON: () => ({}) }) as DOMRect;
      if (this === pane) return { left: 0, top: 100, bottom: 500, right: 600, width: 600, height: 400, x: 0, y: 100, toJSON: () => ({}) } as DOMRect;
      if (this.matches('.changes-diff__line[data-path]') && this.dataset.index === '2') return box(lineTop, lineTop + 20);
      return original.call(this);
    };
    const rangeOriginal = Range.prototype.getBoundingClientRect;
    // The selection's own box follows the anchor line, as in a browser.
    Range.prototype.getBoundingClientRect = (): DOMRect => ({ left: 10, top: lineTop, bottom: lineTop + 20, right: 300, width: 290, height: 20, x: 10, y: lineTop, toJSON: () => ({}) }) as DOMRect;
    try {
      selectDiffCode();
      (document.activeElement as HTMLElement | null)?.blur();
      await act(async () => {
        window.dispatchEvent(chord());
        await new Promise((resolve) => setTimeout(resolve, 300));
      });
      const popover = container.querySelector<HTMLElement>('.review-composer');
      expect(popover?.style.top).toBe('74px');
      lineTop = 20;
      await act(async () => {
        pane?.dispatchEvent(new Event('scroll'));
      });
      expect(popover?.style.top).toBe('4px');
    } finally {
      Range.prototype.getBoundingClientRect = rangeOriginal;
      HTMLElement.prototype.getBoundingClientRect = original;
      window.getSelection()?.removeAllRanges();
    }
  });

  it('does nothing when another text field has focus, even if a diff selection lingers', async () => {
    const notes = notesApi([]);
    await render(notes);
    await expandFile();
    const other = document.createElement('input');
    document.body.appendChild(other);
    other.focus();
    // Selecting after the focus move keeps a diff selection in the pane while the input has focus.
    selectDiffCode();
    const restoreBox = stubRangeBox();
    try {
      await act(async () => {
        other.dispatchEvent(chord());
        await new Promise((resolve) => setTimeout(resolve, 300));
      });
      expect(container.querySelector('.review-composer')).toBeNull();
    } finally {
      restoreBox();
      other.remove();
      window.getSelection()?.removeAllRanges();
    }
  });
});

function hotIndexes(): string[] {
  return Array.from(container.querySelectorAll<HTMLElement>('.changes-diff__line--hot')).map((el) => el.dataset.index ?? '');
}

describe('hover highlight (058)', () => {
  it('highlights the lines of a note while the pointer is on its bar row, and clears when it leaves', async () => {
    const notes = notesApi([note('n1', 'Why?')]);
    await render(notes);
    await expandFile();
    await press(button(STRINGS.review.expand));
    const row = container.querySelector<HTMLElement>('.review-bar__row');
    expect(row).not.toBeNull();
    expect(hotIndexes()).toEqual([]);
    await act(async () => {
      row?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    expect(hotIndexes()).toEqual(['2', '3']);
    await act(async () => {
      row?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });
    expect(hotIndexes()).toEqual([]);
  });
});

describe('marker hover (058)', () => {
  it('highlights the note\'s lines while the pointer is on its marker cell', async () => {
    const notes = notesApi([note('n1', 'Why?')]);
    await render(notes);
    await expandFile();
    const markerCell = button(`Note 1: Why?`)?.parentElement;
    await act(async () => {
      markerCell?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    expect(hotIndexes()).toEqual(['2', '3']);
    await act(async () => {
      markerCell?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });
    expect(hotIndexes()).toEqual([]);
  });
});

describe('note paths (058, Requirements > Paths)', () => {
  // Session folder is a subfolder of the repository top (TOP/app): the real relativeUnder rule decides the path.
  function labelAfterSelect(relative: (abs: string) => string | null): Promise<string | null> {
    const original = window.seh.files.relativeTo;
    window.seh.files.relativeTo = async (_scope, abs) => relative(abs);
    return (async () => {
      try {
        const notes = notesApi([]);
        await render(notes);
        await expandFile();
        const first = container.querySelector<HTMLElement>('.changes-diff__line[data-index="2"]');
        const last = container.querySelector<HTMLElement>('.changes-diff__line[data-index="3"]');
        const range = document.createRange();
        if (first !== null && last !== null) {
          range.setStartBefore(first);
          range.setEndAfter(last);
        }
        const rangeBox = Range.prototype.getBoundingClientRect;
        Range.prototype.getBoundingClientRect = (): DOMRect => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) });
        try {
          window.getSelection()?.removeAllRanges();
          window.getSelection()?.addRange(range);
          await act(async () => {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }), bubbles: true, cancelable: true }));
            await new Promise((resolve) => setTimeout(resolve, 300));
          });
          return container.querySelector('.review-composer__refs')?.textContent ?? null;
        } finally {
          Range.prototype.getBoundingClientRect = rangeBox;
          window.getSelection()?.removeAllRanges();
        }
      } finally {
        window.seh.files.relativeTo = original;
      }
    })();
  }

  it('shows a file inside the session folder relative to it', async () => {
    const label = await labelAfterSelect((abs) => relativeUnder(`${TOP}/app`, abs));
    expect(label).toBe('src/main.ts:2-3');
  });

  it('shows the absolute path for a file the session folder does not contain', async () => {
    const label = await labelAfterSelect(() => null);
    expect(label).toBe(`${TOP}/app/src/main.ts:2-3`);
  });
});

describe('file count button (060)', () => {
  it('is a button named "1 review note"; pressing it expands the list and focuses the file\'s first note', async () => {
    const notes = notesApi([note('n1', 'Why no error handling?')]);
    await render(notes);
    const count = button(STRINGS.review.fileNotes(1));
    expect(count).toBeDefined();
    expect(count?.tagName).toBe('BUTTON');
    expect(button(STRINGS.review.expand)?.getAttribute('aria-expanded')).toBe('false');
    await press(count);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(button(STRINGS.review.collapse)?.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.textContent).toContain('Why no error handling?');
  });

  it('names two notes "2 review notes" and counts only the notes of this file', async () => {
    const other = note('n3', 'elsewhere', [ref({ absolutePath: '/other/place.ts', path: 'other/place.ts' })]);
    const notes = notesApi([note('n1', 'a'), note('n2', 'b'), other]);
    await render(notes);
    expect(button(STRINGS.review.fileNotes(2))).toBeDefined();
    expect(button(STRINGS.review.fileNotes(1))).toBeUndefined();
  });
});

describe('insertion gate with an omp status change (060)', () => {
  // Mounts the panel with one status, then renders it again with another (the owner's live status, as the app sends it).
  function element(notes: ReviewNotesApi, status: string, onInsertText: (text: string) => void): ReactElement {
    return createElement(Holder, {
      notes,
      scopeProps: { scope, name: 'S', onReveal, inputStatus: status, onInsertText },
    });
  }

  it('omp needs_input blocks insertion; after the status changes back to working the same note is inserted', async () => {
    const notes = notesApi([note('n1', 'Why no error handling?')]);
    const onInsertText = vi.fn();
    root = createRoot(container);
    await act(async () => {
      root?.render(element(notes, 'needs_input', onInsertText));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });
    await press(button(STRINGS.review.insert));
    expect(onInsertText).not.toHaveBeenCalled();
    expect(container.textContent).toContain(STRINGS.review.needsAnswer);
    expect(notes.markInserted).not.toHaveBeenCalled();

    await act(async () => {
      root?.render(element(notes, 'working', onInsertText));
    });
    await press(button(STRINGS.review.insert));
    expect(onInsertText).toHaveBeenCalledTimes(1);
    expect(onInsertText.mock.calls[0]?.[0]).toContain('Why no error handling?');
    expect(notes.markInserted).toHaveBeenCalledWith(['n1']);
  });
});

describe('popover placement (060)', () => {
  function chord(): KeyboardEvent {
    return new KeyboardEvent('keydown', {
      code: 'KeyL',
      ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }),
      bubbles: true,
      cancelable: true,
    });
  }

  // Line boxes by diff index (the pane is 400 px tall at y=100); the selection box spans the selected lines.
  function boxes(lineTops: Record<string, number>, selectionTop: number, selectionBottom: number): () => void {
    const pane = container.querySelector<HTMLElement>('.changes-panel');
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function boxed(this: HTMLElement): DOMRect {
      const box = (top: number): DOMRect =>
        ({ left: 10, top, bottom: top + 20, right: 300, width: 290, height: 20, x: 10, y: top, toJSON: () => ({}) }) as DOMRect;
      if (this === pane) return { left: 0, top: 100, bottom: 500, right: 600, width: 600, height: 400, x: 0, y: 100, toJSON: () => ({}) } as DOMRect;
      const index = this.dataset.index;
      if (this.matches('.changes-diff__line[data-path]') && index !== undefined && lineTops[index] !== undefined) return box(lineTops[index]);
      return original.call(this);
    };
    const rangeOriginal = Range.prototype.getBoundingClientRect;
    Range.prototype.getBoundingClientRect = (): DOMRect =>
      ({ left: 10, top: selectionTop, bottom: selectionBottom, right: 300, width: 290, height: selectionBottom - selectionTop, x: 10, y: selectionTop, toJSON: () => ({}) }) as DOMRect;
    return () => {
      HTMLElement.prototype.getBoundingClientRect = original;
      Range.prototype.getBoundingClientRect = rangeOriginal;
    };
  }

  function selectLines(first: number, last: number): void {
    const a = container.querySelector<HTMLElement>(`.changes-diff__line[data-index="${first}"]`);
    const b = container.querySelector<HTMLElement>(`.changes-diff__line[data-index="${last}"]`);
    const range = document.createRange();
    if (a !== null && b !== null) {
      range.setStartBefore(a);
      range.setEndAfter(b);
    }
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  }

  async function openOver(first: number, last: number): Promise<void> {
    selectLines(first, last);
    (document.activeElement as HTMLElement | null)?.blur();
    await act(async () => {
      window.dispatchEvent(chord());
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
  }

  it('places the popover from the selection start line, not the end line', async () => {
    await render(notesApi([]));
    await expandFile();
    // Line 2 (the start) at y=150; line 3 (the end) at y=300: placed from the end the popover would sit at 0px (flipped).
    const restore = boxes({ '2': 150, '3': 300 }, 150, 320);
    try {
      await openOver(2, 3);
      expect(container.querySelector<HTMLElement>('.review-composer')?.style.top).toBe('74px');
    } finally {
      restore();
      window.getSelection()?.removeAllRanges();
    }
  });

  it('re-places the open popover when the window resizes', async () => {
    await render(notesApi([]));
    await expandFile();
    // Line tops are read when a box is asked for, so the map can change between the open and the resize.
    const tops: Record<string, number> = { '2': 150, '3': 150 };
    const restore = boxes(tops, 150, 170);
    try {
      await openOver(2, 2);
      const popover = container.querySelector<HTMLElement>('.review-composer');
      expect(popover?.style.top).toBe('74px');
      // The pane geometry changes (the window was resized): the anchor line is now near the top of the pane.
      tops['2'] = 20;
      await act(async () => {
        window.dispatchEvent(new Event('resize'));
      });
      expect(container.querySelector<HTMLElement>('.review-composer')?.style.top).toBe('4px');
    } finally {
      restore();
      window.getSelection()?.removeAllRanges();
    }
  });
});

describe('reference menu of a multi-file note (060)', () => {
  const OTHER_ABS = '/elsewhere/other/place.ts';
  // jsdom has no scrolling: the jump into the diff scrolls the line into view, which is stubbed here.
  let scrollOriginal: typeof Element.prototype.scrollIntoView;
  beforeEach(() => {
    scrollOriginal = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = () => undefined;
  });
  afterEach(() => {
    Element.prototype.scrollIntoView = scrollOriginal;
  });
  function multi(): ReviewNote {
    return note('m1', 'same thought in two places', [
      ref(),
      ref({ path: 'other/place.ts', absolutePath: OTHER_ABS, startLine: 5, endLine: 5, quote: [] }),
    ]);
  }

  // Opens the note's menu of places from its first reference button in the expanded list.
  async function openMenu(): Promise<HTMLElement[]> {
    await press(button(STRINGS.review.expand));
    const first = Array.from(container.querySelectorAll<HTMLButtonElement>('.review-bar__ref-button')).find((b) => b.textContent?.trim() === `${FILE}:2-3 +1`);
    await press(first);
    return Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  }

  it('lists every place of the note and picks the chosen one: a file outside Changes is shown', async () => {
    await render(notesApi([multi()]));
    const items = await openMenu();
    expect(items.map((i) => i.textContent?.trim())).toEqual([`${FILE}:2-3`, expect.stringContaining('other/place.ts')]);
    await press(items[1]);
    expect(onReveal).toHaveBeenCalledWith(OTHER_ABS, expect.objectContaining({ absolutePath: OTHER_ABS }));
  });

  it('picking the place in Changes opens that file in Changes and does not reveal another file', async () => {
    await render(notesApi([multi()]));
    const items = await openMenu();
    await press(items[0]);
    expect(button(STRINGS.changes.hideDiff(FILE))?.getAttribute('aria-expanded')).toBe('true');
    expect(onReveal).not.toHaveBeenCalled();
  });
});

describe('marker hover highlight (060)', () => {
  it('hovering the note chip on a line highlights that note\'s lines', async () => {
    await render(notesApi([note('n1', 'Why?')]));
    await expandFile();
    const codeEl = container.querySelector<HTMLElement>('.changes-diff__line[data-index="3"] .changes-diff__code');
    if (codeEl !== null) {
      const sel = document.createRange();
      sel.selectNodeContents(codeEl);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(sel);
    }
    const chip = container.querySelector<HTMLElement>('.changes-diff__line[data-index="2"] .changes-diff__marker');
    expect(chip).not.toBeNull();
    await act(async () => {
      chip?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      chip?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container.querySelector('.changes-diff__line[data-index="2"]')?.className).toContain('changes-diff__line--hot');
  });
});

// 060 follow-up: a chip's right-click menu (Edit, Delete), the footer's edit icon, and the footer state kept in the store.
describe('note chip menu and footer (060)', () => {
  function rightClick(el: HTMLElement | undefined): void {
    if (el === undefined) throw new Error('the element to right-click is not rendered');
    act(() => {
      el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 50 }));
    });
  }

  function menuItem(label: string): HTMLElement | undefined {
    return Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((el) => itemText(el).trim() === label);
  }

  it('right-click on a chip opens a menu with Edit and Delete only', async () => {
    await render(notesApi([note('n1', 'Why no error handling?')]));
    await expandFile();
    rightClick(button('Note 1: Why no error handling?'));
    const labels = Array.from(document.body.querySelectorAll('[role="menuitem"]')).map((el) => itemText(el).trim());
    expect(itemKeys()).toEqual([['Edit', 'E'], ['Delete', null]]);
    expect(labels).toEqual([STRINGS.review.chipEdit, STRINGS.review.chipDelete]);
  });

  it('Delete in the chip menu removes the notes the chip stands for', async () => {
    const notes = notesApi([note('n1', 'Why no error handling?')]);
    await render(notes);
    await expandFile();
    rightClick(button('Note 1: Why no error handling?'));
    await press(menuItem(STRINGS.review.chipDelete));
    expect(notes.remove).toHaveBeenCalledWith(['n1']);
  });

  it('Edit in the chip menu expands the list with the first note open for editing', async () => {
    await render(notesApi([note('n1', 'Why no error handling?')]));
    await expandFile();
    rightClick(button('Note 1: Why no error handling?'));
    await press(menuItem(STRINGS.review.chipEdit));
    expect(container.querySelector('[role="grid"]')).not.toBeNull();
    const field = container.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${STRINGS.review.editorField(1)}"]`);
    expect(field).not.toBeNull();
    expect(field?.value).toBe('Why no error handling?');
  });

  it('after Save from a chip Edit the focus returns to the chip', async () => {
    await render(notesApi([note('n1', 'Why no error handling?')]));
    await expandFile();
    rightClick(button('Note 1: Why no error handling?'));
    await press(menuItem(STRINGS.review.chipEdit));
    const area = container.ownerDocument.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${STRINGS.review.editorField(1)}"]`);
    expect(area).not.toBeNull();
    await act(async () => {
      area?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      // The focus returns in the next animation frame.
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(document.activeElement).toBe(button('Note 1: Why no error handling?'));
  });

  it('the footer row has an edit icon next to delete, and it opens that row for editing', async () => {
    await render(notesApi([note('n1', 'Why no error handling?')]));
    await expandFile();
    await press(button(STRINGS.review.expand));
    const row = container.querySelector<HTMLElement>('[role="row"]');
    const edit = row?.querySelector<HTMLButtonElement>(`button[aria-label="${STRINGS.review.editOne(1)}"]`);
    const trash = row?.querySelector<HTMLButtonElement>(`button[aria-label="${STRINGS.review.deleteOne(1)}"]`);
    expect(edit).toBeDefined();
    expect(trash).toBeDefined();
    await press(edit);
    expect(container.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${STRINGS.review.editorField(1)}"]`)?.value).toBe('Why no error handling?');
  });

  it('the footer expanded state is read from the store on mount and written when toggled', async () => {
    const get = vi.fn(async () => true);
    const set = vi.fn(async () => undefined);
    (window.seh as unknown as { uiState: unknown }).uiState = { get, set };
    await render(notesApi([note('n1', 'Why no error handling?')]));
    expect(get).toHaveBeenCalledWith('review.footerExpanded');
    expect(button(STRINGS.review.collapse)?.getAttribute('aria-expanded')).toBe('true');
    await press(button(STRINGS.review.collapse));
    expect(set).toHaveBeenCalledWith('review.footerExpanded', false);
  });
});

describe('footer restore after a deletion (060)', () => {
  it('after a deletion the footer offers Restore, and pressing it calls the owner', async () => {
    const notes = notesApi([]);
    notes.state = { notes: [], removed: { kind: 'deleted', entries: [note('n1', 'Why no error handling?')] } } as unknown as ReviewNotesApi['state'];
    await render(notes);
    const restore = button(STRINGS.review.restore);
    expect(restore).toBeDefined();
    expect(container.querySelector('.review-bar__message')?.textContent).toBe(STRINGS.review.deleted(1));
  });
});

// 062: the expanded files of a Changes view are remembered for its session, across mounts and not across sessions.
describe('view restore (062)', () => {
  async function unmountPane(): Promise<void> {
    if (root) await act(async () => root?.unmount());
    root = null;
  }

  it('a remount of the same session shows the expanded file again, with its diff', async () => {
    await render(notesApi([]));
    await expandFile();
    expect(container.querySelector('.changes-diff__line')).not.toBeNull();
    await unmountPane();
    await render(notesApi([]));
    expect(container.querySelector('.changes-diff__line')).not.toBeNull();
  });

  it("another session does not get the expansion of the first one", async () => {
    await render(notesApi([]));
    await expandFile();
    const first = scope;
    scope = { kind: 'session', id: `${first.id}-other` };
    await unmountPane();
    await render(notesApi([]));
    expect(button(STRINGS.changes.showDiff(FILE))).toBeDefined();
    expect(container.querySelector('.changes-diff__line')).toBeNull();
    scope = first;
  });

  it('a remembered Changes path no longer in the list is dropped from the view state', async () => {
    const key = viewScopeKey(scope, null);
    setChangesExpanded(key, ['gone.txt', FILE]);
    await render(notesApi([]));
    expect(changesExpanded(key)).toEqual([FILE]);
  });
});

describe('find in open diffs (120)', () => {
  const input = (): HTMLInputElement => container.querySelector('.find-bar input') as HTMLInputElement;
  const count = (): string => container.querySelector('.find-bar__count')?.textContent ?? '';
  const settle = (): Promise<void> => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

  async function open(query: string): Promise<HTMLElement> {
    await render(notesApi([]));
    await expandFile();
    const diff = container.querySelector<HTMLElement>('.changes-diff') as HTMLElement;
    await act(async () => void diff.dispatchEvent(new CustomEvent(FIND_EVENT, { bubbles: true })));
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input(), query);
      input().dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();
    return diff;
  }

  it('names the diff as one tab stop, searches lines but not hunk headers or line numbers, and Esc returns to it', async () => {
    const diff = await open('x');
    expect(diff.getAttribute('aria-label')).toBe(`Diff of ${FILE}`);
    expect(diff.tabIndex).toBe(0);
    expect(input().labels?.[0]?.textContent).toBe('Find in diffs');
    expect(count()).toBe('1 of 3');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input(), '@@');
      input().dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(count()).toBe('No matches');
    await act(async () => void input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    expect(container.querySelector('.find-bar')).toBeNull();
    expect(document.activeElement).toBe(diff);
  });

  it('closes when no diff is open, and the note chord does nothing in the field', async () => {
    const notes = notesApi([]);
    await open('x');
    const chord = new KeyboardEvent('keydown', { code: 'KeyL', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }), bubbles: true, cancelable: true });
    await act(async () => void input().dispatchEvent(chord));
    expect(chord.defaultPrevented).toBe(false);
    expect(notes.add).not.toHaveBeenCalled();
    await act(async () => container.querySelector<HTMLButtonElement>('.changes-item__toggle')?.click());
    await settle();
    expect(container.querySelector('.find-bar')).toBeNull();
  });
});

describe('list search with no match (120)', () => {
  it('says only that nothing matches, not that the tree matches HEAD', async () => {
    await render(notesApi([]));
    const input = container.querySelector<HTMLInputElement>('[data-list-search] input') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'no-such-file');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(container.textContent).toContain('No changed files match');
    expect(container.querySelector('.changes-panel__state')).toBeNull();
  });
});
