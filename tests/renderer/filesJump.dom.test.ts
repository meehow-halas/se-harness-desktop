// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilesPanel } from '../../src/renderer/files/FilesPanel';
import type { ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import { sourceLinesRef } from '../../src/shared/filesReviewNotes';
import { EMPTY_NOTES_STATE, type ReviewNote } from '../../src/shared/reviewNotes';
import { textPoint } from '../fixtures/domText';

// DOM test (059 phase 3): the jump from the shared list. A deleted file and an outside path never open; several places
// open the menu of places.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SCOPE: ShellScopeDto = { kind: 'session', id: 'sess-1' };
const README: FileEntryDto = { name: 'README.md', path: 'README.md', absolutePath: '/work/app/README.md', kind: 'file', ignored: false };
const ROOT_ABS = '/work/app/README.md';

let root: Root | null = null;
let container: HTMLDivElement;
let readPreview: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  container = document.createElement('div');
  document.body.appendChild(container);
  readPreview = vi.fn(async () => {
    throw new Error('FILE_NOT_FOUND');
  });
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async () => ({ state: 'ok', message: null, entries: [] }) },  // 061: the view's select reads the list
    settings: { get: async (_key: string, fallback: unknown) => fallback, set: async () => undefined },
    files: {
      list: async () => [README],
      readPreview,
      relativeTo: async (_scope: ShellScopeDto, absolutePath: string) => (absolutePath.startsWith('/work/app/') ? absolutePath.slice('/work/app/'.length) : null),
      watch: async () => undefined,
      unwatch: async () => undefined,
      onChanged: () => () => undefined,
    },
  };
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

let lastApi: { replaceRefs: ReturnType<typeof vi.fn>; markInserted: ReturnType<typeof vi.fn> } | null = null;

function notesApi(list: ReviewNote[]): ReviewNotesApi {
  const api = {
    state: { ...EMPTY_NOTES_STATE, notes: list },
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
  lastApi = api;
  return api as unknown as ReviewNotesApi;
}

function renderPanel(list: ReviewNote[], onInsertText: (text: string) => void, inputStatus = 'idle'): Promise<void> {
  return act(async () => {
    root?.render(
      createElement(FilesPanel, {
        scope: SCOPE,
        name: 'Files',
        mode: 'session',
        onOpenInTerminal: () => undefined,
        notes: notesApi(list),
        inputStatus,
        onInsertText,
      }),
    );
  });
}

async function mount(list: ReviewNote[], onInsertText: (text: string) => void = () => undefined, inputStatus = 'idle'): Promise<void> {
  root = createRoot(container);
  await renderPanel(list, onInsertText, inputStatus);
  // Expand the shared list.
  const toggle = container.querySelector<HTMLButtonElement>('.review-bar button[aria-expanded]');
  await act(async () => {
    toggle?.click();
  });
}

describe('Files jump from the shared list (059)', () => {
  it('a deleted file shows "File not found" and opens nothing', async () => {
    const note: ReviewNote = {
      id: 'n1',
      text: 'gone',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'x' })],
    };
    await mount([note]);
    const ref = container.querySelector<HTMLButtonElement>('.review-bar__ref-button');
    expect(ref).not.toBeNull();
    await act(async () => {
      ref?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(readPreview).toHaveBeenCalledWith(SCOPE, 'README.md', null);  // 061: null = the scope's own root
    expect(container.textContent).toContain(STRINGS.review.fileNotFound);
    // The previewer keeps its empty state: no file was opened.
    expect(container.querySelector('.files-preview')?.getAttribute('data-view')).toBe('idle');
  });

  it('a path outside the session folder shows the outside message and is never read', async () => {
    const outside: ReviewNote = {
      id: 'o1',
      text: 'outside',
      refs: [sourceLinesRef({ path: '/elsewhere/notes.md', absolutePath: '/elsewhere/notes.md', startLine: 1, endLine: 1, text: 'x' })],
    };
    await mount([outside]);
    const ref = container.querySelector<HTMLButtonElement>('.review-bar__ref-button');
    expect(ref).not.toBeNull();
    await act(async () => {
      ref?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(readPreview).not.toHaveBeenCalled();
    expect(container.textContent).toContain(STRINGS.review.jumpOutside);
  });

  it('a note with several places opens the menu of places; choosing one opens that file', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'one\ntwo\nthree\nfour', size: 18, mtimeMs: 1 }));
    const note: ReviewNote = {
      id: 'm1',
      text: 'two places',
      refs: [
        sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' }),
        sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 4, endLine: 4, text: 'four' }),
      ],
    };
    await mount([note]);
    const ref = container.querySelector<HTMLButtonElement>('.review-bar__ref-button');
    await act(async () => {
      ref?.click();
    });
    expect(readPreview).not.toHaveBeenCalled();
    const items = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    // Every place is listed, by its line.
    expect(items.map((i) => i.textContent?.trim())).toEqual([expect.stringMatching(/README\.md.*:2/), expect.stringMatching(/README\.md.*:4/)]);
    await act(async () => {
      items[1].click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(readPreview).toHaveBeenCalledWith(SCOPE, 'README.md', null);  // 061: null = the scope's own root
    expect(container.querySelector('.files-preview')?.getAttribute('data-view')).not.toBe('idle');
    // The chosen place (line 4) is the one highlighted: 8 px pad + 3 lines of 18 px (line 2 would be at 26 px).
    expect(container.querySelector<HTMLElement>('.files-preview__jump')?.style.top).toBe('62px');
  });

  it('Escape in the list returns focus to the preview marker of the focused note', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'one\ntwo\nthree', size: 13, mtimeMs: 1 }));
    const note: ReviewNote = {
      id: 'e1',
      text: 'check two',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note]);
    await act(async () => {
      container.querySelector<HTMLButtonElement>('.review-bar__ref-button')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const marker = container.querySelector<HTMLElement>('.files-preview__marker');
    expect(marker?.dataset.noteIds).toBe('e1');
    const row = container.querySelector<HTMLElement>('.review-bar [role="row"]');
    expect(row).not.toBeNull();
    await act(async () => {
      row?.focus();
      row?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(document.activeElement).toBe(marker);
  });

  it('Escape while a row is being edited only ends the edit; focus does not go to the marker', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'one\ntwo\nthree', size: 13, mtimeMs: 1 }));
    const note: ReviewNote = {
      id: 'x1',
      text: 'edit me',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note]);
    await act(async () => {
      container.querySelector<HTMLButtonElement>('.review-bar__ref-button')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const marker = container.querySelector<HTMLElement>('.files-preview__marker');
    const row = container.querySelector<HTMLElement>('.review-bar [role="row"]');
    await act(async () => {
      row?.focus();
      row?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    const field = container.querySelector<HTMLTextAreaElement>('.review-bar textarea');
    expect(field).not.toBeNull();
    await act(async () => {
      field?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('.review-bar textarea')).toBeNull();
    expect(document.activeElement).not.toBe(marker);
  });

  it('insertion re-checks the note against the file: a moved line is inserted at its new place', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'zero\none\ntwo', size: 12, mtimeMs: 1 }));
    const inserted: string[] = [];
    const note: ReviewNote = {
      id: 's1',
      text: 'moved',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note], (text) => inserted.push(text));
    const insert = Array.from(container.querySelectorAll<HTMLButtonElement>('.review-bar button')).find((b) => b.textContent === STRINGS.review.insert);
    expect(insert).not.toBeNull();
    await act(async () => {
      insert?.click();
    });
    // The stale check reads the file before the insertion: several turns of the event loop.
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toContain('README.md:3');
    expect(inserted[0]).not.toContain('README.md:2');
  });

  it('hovering a list row tints the note\'s lines in the open file', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'one\ntwo\nthree', size: 13, mtimeMs: 1 }));
    const note: ReviewNote = {
      id: 'h1',
      text: 'hover',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note]);
    await act(async () => {
      container.querySelector<HTMLButtonElement>('.review-bar__ref-button')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(container.querySelectorAll('.files-preview__hover')).toHaveLength(0);
    const row = container.querySelector<HTMLElement>('.review-bar [role="row"]');
    await act(async () => {
      row?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      row?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    });
    expect(container.querySelectorAll('.files-preview__hover')).toHaveLength(1);
  });

  it('a second Insert press while the first is in flight inserts once', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'one\ntwo', size: 7, mtimeMs: 1 }));
    const inserted: string[] = [];
    const note: ReviewNote = {
      id: 'd1',
      text: 'once',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note], (text) => inserted.push(text));
    const insert = Array.from(container.querySelectorAll<HTMLButtonElement>('.review-bar button')).find((b) => b.textContent === STRINGS.review.insert);
    await act(async () => {
      insert?.click();
      insert?.click();
    });
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(inserted).toHaveLength(1);
  });

  it('a file read on open refreshes the notes on it: a moved line is stored at its new place', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'zero\none\ntwo', size: 12, mtimeMs: 1 }));
    const note: ReviewNote = {
      id: 'r1',
      text: 'refresh',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note]);
    await act(async () => {
      container.querySelector<HTMLButtonElement>('.review-bar__ref-button')?.click();
    });
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(lastApi?.replaceRefs).toHaveBeenCalledTimes(1);
    const [id, refs] = lastApi?.replaceRefs.mock.calls[0] as [string, Array<{ startLine: number | null }>];
    expect(id).toBe('r1');
    expect(refs[0].startLine).toBe(3);
  });

  it('a transient read error during insertion keeps the reference (no code-changed mark)', async () => {
    readPreview.mockImplementation(async () => {
      throw new Error("Error invoking remote method 'files:readPreview': Error: EACCES: permission denied");
    });
    const inserted: string[] = [];
    const note: ReviewNote = {
      id: 't1',
      text: 'transient',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note], (text) => inserted.push(text));
    await act(async () => {
      Array.from(container.querySelectorAll<HTMLButtonElement>('.review-bar button')).find((b) => b.textContent === STRINGS.review.insert)?.click();
    });
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toContain('README.md:2');
    expect(inserted[0]).not.toContain('changed');
    expect(lastApi?.replaceRefs).not.toHaveBeenCalled();
  });

  it('a note deleted while its insertion checks the file is not inserted', async () => {
    let release: (value: { kind: 'text'; text: string; size: number; mtimeMs: number }) => void = () => undefined;
    readPreview.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const inserted: string[] = [];
    const note: ReviewNote = {
      id: 'g1',
      text: 'deleted meanwhile',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    const onInsertText = (text: string): void => {
      inserted.push(text);
    };
    await mount([note], onInsertText);
    await act(async () => {
      Array.from(container.querySelectorAll<HTMLButtonElement>('.review-bar button')).find((b) => b.textContent === STRINGS.review.insert)?.click();
    });
    // The note is removed while the file is being read for the check.
    await renderPanel([], onInsertText);
    await act(async () => {
      release({ kind: 'text', text: 'one\ntwo', size: 7, mtimeMs: 1 });
    });
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(inserted).toHaveLength(0);
  });

  it('omp needs_input blocks insertion in Files (same gate as Changes): nothing is pasted, the bar says why', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'one\ntwo', size: 7, mtimeMs: 1 }));
    const inserted: string[] = [];
    const note: ReviewNote = {
      id: 'w1',
      text: 'blocked',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note], (text) => inserted.push(text), 'needs_input');
    const insert = Array.from(container.querySelectorAll<HTMLButtonElement>('.review-bar button')).find((b) => b.textContent === STRINGS.review.insert);
    expect(insert).toBeDefined();
    await act(async () => {
      insert?.click();
    });
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(inserted).toHaveLength(0);
    expect(lastApi?.markInserted).not.toHaveBeenCalled();
    expect(container.textContent).toContain(STRINGS.review.needsAnswer);
  });

  it('an omp session that went needs_input and back to working (approval answered) inserts the same note in Files (060)', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'one\ntwo', size: 7, mtimeMs: 1 }));
    const inserted: string[] = [];
    const onInsert = (text: string) => inserted.push(text);
    const note: ReviewNote = {
      id: 'w2',
      text: 'after approval',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note], onInsert, 'needs_input');
    await renderPanel([note], onInsert, 'working');
    const insert = Array.from(container.querySelectorAll<HTMLButtonElement>('.review-bar button')).find((b) => b.textContent === STRINGS.review.insert);
    expect(insert).toBeDefined();
    await act(async () => {
      insert?.click();
    });
    // Bounded wait for the insert (the check reads the file first); it stops as soon as the text arrives.
    for (let i = 0; i < 50 && inserted.length === 0; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    }
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toContain('after approval');
    expect(lastApi?.markInserted).toHaveBeenCalledWith(['w2']);
    expect(container.textContent).not.toContain(STRINGS.review.needsAnswer);
  });
});

describe('Files marker hover highlight (060)', () => {
  it('hovering the note chip in the Files preview tints that note\'s place', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: 'one\ntwo', size: 7, mtimeMs: 1 }));
    const note: ReviewNote = {
      id: 'h1',
      text: 'chip hover',
      refs: [sourceLinesRef({ path: 'README.md', absolutePath: ROOT_ABS, startLine: 2, endLine: 2, text: 'two' })],
    };
    await mount([note]);
    // Opening the file: a jump from the note's reference shows the preview with its chip.
    const ref = container.querySelector<HTMLButtonElement>('.review-bar__ref-button');
    await act(async () => {
      ref?.click();
    });
    for (let i = 0; i < 5; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    // A text selection is active (the case the report names).
    const pre = container.querySelector<HTMLElement>('.files-preview__text');
    if (pre !== undefined && pre !== null) {
      const sel = document.createRange();
      sel.setStart(...textPoint(pre, 0));
      sel.setEnd(...textPoint(pre, 3));
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(sel);
    }
    const chip = container.querySelector<HTMLElement>('.files-preview__marker');
    expect(chip).not.toBeNull();
    await act(async () => {
      chip?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      chip?.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    });
    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(container.querySelector('.files-preview__hover')).not.toBeNull();
  });
});
