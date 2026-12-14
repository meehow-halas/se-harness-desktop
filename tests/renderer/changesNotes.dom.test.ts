// @vitest-environment jsdom
import { createElement, act, useState, type ComponentProps, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChangesPanel } from '../../src/renderer/changes/ChangesPanel';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import { relativeUnder } from '../../src/shared/revealPath';
import type { ComposerState, ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { ChangeEntryDto, ChangesSnapshotDto, DiffLineDto } from '../../src/shared/changes';
import type { ShellScopeDto } from '../../src/shared/api';
import type { NoteRef, ReviewNote } from '../../src/shared/reviewNotes';

// DOM tests (058): markers and their focus, the jump from a reference, stale re-check when the list expands, and the
// freeze of diffs while text is selected. The git and file calls are mocked; the notes store is a spy.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOP = '/var/repos/monorepo';
const FILE = 'app/src/main.ts';
const scope: ShellScopeDto = { kind: 'session', id: 'c1' };

const entry: ChangeEntryDto = { path: FILE, origPath: null, letter: 'M', untracked: false, conflicted: false, added: 1, removed: 0 };
const snapshot: ChangesSnapshotDto = {
  state: 'ok',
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
  container = document.createElement('div');
  document.body.appendChild(container);
  diffLines = baseLines();
  sourceText = 'import x;\nconst x = load();\nreturn x;';
  onReveal = vi.fn();
  (window as { seh?: unknown }).seh = {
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
    expect(container.querySelector('[role="status"]')?.textContent).toBe(STRINGS.review.fileNotFound);
  });

  it('reveals a file that is outside Changes but still exists', async () => {
    const other = ref({ path: 'lib/other.ts', absolutePath: `${TOP}/lib/other.ts`, startLine: 1, endLine: 1, quote: [] });
    const notes = notesApi([note('o', 'other', [other])]);
    const original = window.seh.files.readPreview;
    window.seh.files.readPreview = async () => ({ kind: 'text', text: 'x', size: 1, mtimeMs: 1 });
    await render(notes);
    await press(button(STRINGS.review.expand));
    await press(Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'lib/other.ts:1'));
    expect(onReveal).toHaveBeenCalledWith(`${TOP}/lib/other.ts`);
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
