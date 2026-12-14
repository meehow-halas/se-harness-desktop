// @vitest-environment jsdom
import { createElement, act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilePreviewer } from '../../src/renderer/files/FilePreviewer';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import type { ComposerState, ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import { EMPTY_NOTES_STATE, type NoteRef } from '../../src/shared/reviewNotes';

const SCOPE: ShellScopeDto = { kind: 'session', id: 'sess-1' };
const ABS = '/work/harness-folder/notes/plan.txt';

function entryFor(name: string): FileEntryDto {
  return { name, path: `notes/${name}`, absolutePath: `/work/harness-folder/notes/${name}` } as FileEntryDto;
}

function chord(): KeyboardEvent {
  return new KeyboardEvent('keydown', {
    code: 'KeyL',
    ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }),
    bubbles: true,
    cancelable: true,
  });
}

function notesApi(initial: Partial<ComposerState> | null = null, draft = ''): {
  api: ReviewNotesApi;
  setComposer: ReturnType<typeof vi.fn>;
  add: ReturnType<typeof vi.fn>;
  markInserted: ReturnType<typeof vi.fn>;
} {
  const setComposer = vi.fn();
  const add = vi.fn();
  const markInserted = vi.fn();
  const api = {
    state: EMPTY_NOTES_STATE,
    add,
    edit: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
    markInserted,
    restore: vi.fn(),
    replaceRefs: vi.fn(),
    draft,
    setDraft: vi.fn(),
    composer: initial === null ? null : ({ refs: [], position: { left: 0, top: 0 }, returnFocus: null, headerIndex: -1, anchor: null, ...initial } as ComposerState),
    setComposer,
  } as unknown as ReviewNotesApi;
  return { api, setComposer, add, markInserted };
}

// Text of a preview file, read through the (mocked) files API.
function useFile(name: string, text: string): void {
  (window as { seh?: unknown }).seh = {
    files: {
      readPreview: async () => ({ kind: 'text', text, size: text.length, mtimeMs: 1 }),
      // Outside the session folder: the absolute path is shown (the relative helper answers null).
      relativeTo: async () => null,
      onChanged: () => () => undefined,
    },
  };
  void name;
}

// Selects [startNode, startOffset] to [endNode, endOffset] in the document, with focus kept on the preview region.
function selectBetween(startNode: Node, startOffset: number, endNode: Node, endOffset: number): void {
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('Files preview review notes (059)', () => {
  let host: HTMLDivElement;
  let root: Root;
  let originalBox: typeof Range.prototype.getBoundingClientRect;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    // jsdom has no range boxes: a zero box lets the position logic run.
    originalBox = Range.prototype.getBoundingClientRect;
    Range.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    Range.prototype.getBoundingClientRect = originalBox;
    window.getSelection()?.removeAllRanges();
    delete (window as { seh?: unknown }).seh;
  });

  async function mount(name: string, text: string, notes: ReviewNotesApi, onInsertText?: (t: string) => void): Promise<void> {
    useFile(name, text);
    await act(async () => {
      root.render(createElement(FilePreviewer, { scope: SCOPE, entry: entryFor(name), notes, inputStatus: 'idle', onInsertText }));
    });
    await flush();
  }

  // Opens the note field from the shown file's content with the current selection (or none).
  async function pressChordIn(element: HTMLElement): Promise<void> {
    await act(async () => {
      element.dispatchEvent(chord());
    });
    await flush();
  }

  function contentRegion(): HTMLElement {
    const region = host.querySelector<HTMLElement>('.files-preview__content');
    if (region === null) throw new Error('no preview content');
    return region;
  }

  it('Cmd/Ctrl+L with focus in a shown file and no selection opens a whole-file note with the absolute path', async () => {
    const { api, setComposer } = notesApi();
    await mount('plan.txt', 'alpha\nbeta', api);
    const region = contentRegion();
    region.focus();
    await pressChordIn(region);
    expect(setComposer).toHaveBeenCalledTimes(1);
    const composer = setComposer.mock.calls[0][0] as ComposerState;
    expect(composer.refs[0].kind).toBe('file');
    expect(composer.refs[0].path).toBe(ABS);
  });

  it('the chord is ignored while another text field has focus (negative guard)', async () => {
    const { api, setComposer } = notesApi();
    await mount('plan.txt', 'alpha\nbeta', api);
    const field = document.createElement('input');
    document.body.appendChild(field);
    field.focus();
    // Focusing the field clears the selection, so the selection is set after it: only the editable-field guard stops it.
    const region = contentRegion();
    selectBetween(region, 0, region, 1);
    await pressChordIn(field);
    expect(setComposer).not.toHaveBeenCalled();
    field.remove();
  });

  it('the chord does nothing while the file is loading', async () => {
    (window as { seh?: unknown }).seh = {
      files: { readPreview: () => new Promise<never>(() => undefined), relativeTo: async () => null, onChanged: () => () => undefined },
    };
    const { api, setComposer } = notesApi();
    await act(async () => {
      root.render(createElement(FilePreviewer, { scope: SCOPE, entry: entryFor('plan.txt'), notes: api }));
    });
    const region = host.querySelector<HTMLElement>('[role="region"]');
    region?.focus();
    if (region !== null) await pressChordIn(region);
    expect(setComposer).not.toHaveBeenCalled();
  });

  it('source lines: a selection from the middle of line 2 to line 3 gives lines 2-3 and the selected text', async () => {
    const { api, setComposer } = notesApi();
    await mount('notes.txt', 'alpha\nbeta\ngamma', api);
    const pre = host.querySelector<HTMLElement>('.files-preview__text');
    const text = pre?.firstChild;
    if (text === undefined || text === null) throw new Error('no text node');
    contentRegion().focus();
    selectBetween(text, 7, text, 16);
    await pressChordIn(contentRegion());
    const ref = (setComposer.mock.calls[0][0] as ComposerState).refs[0] as NoteRef;
    expect(ref.kind).toBe('lines');
    expect([ref.startLine, ref.endLine]).toEqual([2, 3]);
    expect(ref.quote.map((q) => q.text)).toEqual(['eta', 'gamma']);
  });

  it('CSV table: two selected rows give rows 3-4 by the # column, with their content', async () => {
    const { api, setComposer } = notesApi();
    await mount('orders.csv', 'id,status\n1,open\n2,paid\n3,void', api);
    const rows = host.querySelectorAll<HTMLTableRowElement>('tbody tr');
    expect(rows).toHaveLength(3);
    contentRegion().focus();
    // Body rows 1 and 2 carry the # values 3 and 4 (row 1 of the file is the header).
    const range = document.createRange();
    range.setStartBefore(rows[1]);
    range.setEndAfter(rows[2]);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    await pressChordIn(contentRegion());
    const ref = (setComposer.mock.calls[0][0] as ComposerState).refs[0] as NoteRef;
    expect(ref.kind).toBe('csv');
    expect([ref.startLine, ref.endLine]).toEqual([3, 4]);
    expect(ref.quote).toHaveLength(2);
  });

  it('pretty JSON: the selected text is the quote, with no line numbers', async () => {
    const { api, setComposer } = notesApi();
    await mount('config.json', '{"retries": 7, "name": "sync"}', api);
    const region = contentRegion();
    region.focus();
    selectBetween(region.querySelector('pre')?.firstChild ?? region, 0, region.querySelector('pre')?.lastChild ?? region, 1);
    await pressChordIn(region);
    const ref = (setComposer.mock.calls[0][0] as ComposerState).refs[0] as NoteRef;
    expect(ref.kind).toBe('json');
    expect(ref.startLine).toBeNull();
    expect(ref.path).toBe('/work/harness-folder/notes/config.json');
  });

  it('formatted Markdown: a selection across list items uses the innermost blocks, not the wrapping list', async () => {
    const { api, setComposer } = notesApi();
    // Lines (1-based): 1 "# Title", 2 empty, 3 "- one", 4 "- two", 5 empty, 6 "Last paragraph".
    await mount('notes.md', '# Title\n\n- one\n- two\n\nLast paragraph', api);
    const region = contentRegion();
    region.focus();
    const items = region.querySelectorAll('li');
    const paragraph = region.querySelector('p');
    if (paragraph === null || items[1] === undefined) throw new Error('markdown not rendered');
    selectBetween(items[1].firstChild as Node, 0, paragraph.firstChild as Node, 4);
    await pressChordIn(region);
    const ref = (setComposer.mock.calls[0][0] as ComposerState).refs[0] as NoteRef;
    expect(ref.kind).toBe('markdown');
    // The list ("ul", lines 3-4) wraps the selected item, so it is left out; the range is item "two" (4) to the paragraph (6).
    expect([ref.startLine, ref.endLine]).toEqual([4, 6]);
  });

  it('Enter adds the note once and does not insert it', async () => {
    const onInsertText = vi.fn();
    const { api, add, markInserted } = notesApi({ refs: [{ path: ABS, absolutePath: ABS, startLine: null, endLine: null, side: 'new', quote: [], codeChanged: false, kind: 'file' }] }, 'check this');
    await mount('plan.txt', 'alpha', api, onInsertText);
    const textarea = host.querySelector<HTMLTextAreaElement>('textarea');
    if (textarea === null) throw new Error('no note field');
    await act(async () => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    expect(add).toHaveBeenCalledTimes(1);
    expect(add.mock.calls[0][0]).toMatchObject({ text: 'check this' });
    expect(onInsertText).not.toHaveBeenCalled();
    expect(markInserted).not.toHaveBeenCalled();
  });

  it('Cmd/Ctrl+Enter adds the note and inserts the whole list exactly once, then marks it inserted', async () => {
    const onInsertText = vi.fn();
    const { api, add, markInserted } = notesApi({ refs: [{ path: ABS, absolutePath: ABS, startLine: null, endLine: null, side: 'new', quote: [], codeChanged: false, kind: 'file' }] }, 'ship it');
    await mount('plan.txt', 'alpha', api, onInsertText);
    const textarea = host.querySelector<HTMLTextAreaElement>('textarea');
    if (textarea === null) throw new Error('no note field');
    await act(async () => {
      textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, ctrlKey: true, bubbles: true, cancelable: true }));
    });
    expect(add).toHaveBeenCalledTimes(1);
    expect(onInsertText).toHaveBeenCalledTimes(1);
    expect(onInsertText.mock.calls[0][0]).toContain('ship it');
    expect(markInserted).toHaveBeenCalledTimes(1);
    expect(markInserted.mock.calls[0][0]).toEqual([(add.mock.calls[0][0] as { id: string }).id]);
  });

  it('formatted Markdown: an item whose own text starts the selection keeps its first line when a nested list follows', async () => {
    const { api, setComposer } = notesApi();
    // Lines (1-based): 1 "- parent text", 2 "  - child one", 3 "  - child two".
    await mount('nested.md', '- parent text\n  - child one\n  - child two', api);
    const region = contentRegion();
    region.focus();
    const parentText = region.querySelector('li')?.firstChild as Node;
    const childOne = region.querySelectorAll('li')[1]?.firstChild as Node;
    selectBetween(parentText, 0, childOne, 9);
    await pressChordIn(region);
    const ref = (setComposer.mock.calls[0][0] as ComposerState).refs[0] as NoteRef;
    expect(ref.kind).toBe('markdown');
    // The parent item (its own text is selected) starts at line 1 and covers its children to line 3.
    expect([ref.startLine, ref.endLine]).toEqual([1, 3]);
  });

  it('the note field sits below the selection end in viewport pixels, and above it when there is no room below', async () => {
    const { api, setComposer } = notesApi();
    await mount('notes.txt', 'alpha\nbeta', api);
    const pre = host.querySelector<HTMLElement>('.files-preview__text');
    const text = pre?.firstChild;
    if (text === undefined || text === null) throw new Error('no text node');
    contentRegion().focus();
    // The selection box: left 50, bottom 100 in the viewport.
    Range.prototype.getBoundingClientRect = () => ({ x: 50, y: 60, left: 50, top: 60, right: 90, bottom: 100, width: 40, height: 40, toJSON: () => ({}) }) as DOMRect;
    selectBetween(text, 0, text, 5);
    await pressChordIn(contentRegion());
    const position = (setComposer.mock.calls[0][0] as ComposerState).position;
    // Bottom 100 plus the 8 px gap; the field (160 px) fits below in the default 768 px viewport.
    expect(position).toEqual({ left: 50, top: 108 });
  });

  // Placement (059 UX): below when there is room, else above with an 8 px gap, else at the pane's bottom edge.
  async function placeFor(box: { top: number; bottom: number }, innerHeight: number): Promise<{ left: number; top: number }> {
    const { api, setComposer } = notesApi();
    await mount('notes.txt', 'alpha\nbeta', api);
    const text = host.querySelector<HTMLElement>('.files-preview__text')?.firstChild;
    if (text === undefined || text === null) throw new Error('no text node');
    contentRegion().focus();
    Range.prototype.getBoundingClientRect = () => ({ x: 50, y: box.top, left: 50, top: box.top, right: 90, bottom: box.bottom, width: 40, height: box.bottom - box.top, toJSON: () => ({}) }) as DOMRect;
    selectBetween(text, 0, text, 5);
    const original = window.innerHeight;
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: innerHeight });
    try {
      await pressChordIn(contentRegion());
    } finally {
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: original });
    }
    return (setComposer.mock.calls[0][0] as ComposerState).position;
  }

  it('the field flips above the selection, 8 px away, when there is no room below', async () => {
    expect(await placeFor({ top: 600, bottom: 640 }, 700)).toEqual({ left: 50, top: 432 });
  });

  it('with no room above or below the field sits at the pane bottom edge, not above the viewport', async () => {
    expect(await placeFor({ top: 20, bottom: 40 }, 100)).toEqual({ left: 50, top: 0 });
  });
});

describe('Files popover anchor and resize (060)', () => {
  let host: HTMLDivElement;
  let root: Root;
  let originalBox: typeof Range.prototype.getBoundingClientRect;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    boxes = { start: { top: 100, bottom: 120 }, end: { top: 100, bottom: 300 } };
    originalBox = Range.prototype.getBoundingClientRect;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    (window as { seh?: unknown }).seh = {
      files: {
        readPreview: async () => ({ kind: 'text', text: 'alpha\nbeta\ngamma', size: 16, mtimeMs: 1 }),
        relativeTo: async () => null,
        onChanged: () => () => undefined,
      },
    };
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    Range.prototype.getBoundingClientRect = originalBox;
    window.getSelection()?.removeAllRanges();
    delete (window as { seh?: unknown }).seh;
  });

  // The selection's start is a collapsed range (its box: the start box); the selection as a whole spans to the end box.
  // Both are read from the test's variables, so a test can move them between the open and a resize.
  let boxes = { start: { top: 100, bottom: 120 }, end: { top: 100, bottom: 300 } };
  function stubBoxes(): void {
    Range.prototype.getBoundingClientRect = function boxed(this: Range): DOMRect {
      const b = this.collapsed ? boxes.start : boxes.end;
      return { x: 50, y: b.top, left: 50, top: b.top, right: 90, bottom: b.bottom, width: 40, height: b.bottom - b.top, toJSON: () => ({}) } as DOMRect;
    };
  }

  // A stateful owner, as ProjectsView keeps the composer: the position it stores is what the test reads.
  function mountOwner(): { latest: () => ComposerState | null } {
    let composer: ComposerState | null = null;
    const { api } = notesApi();
    function Owner() {
      const [state, setState] = useState<ComposerState | null>(null);
      composer = state;
      const owned = { ...api, composer: state, setComposer: setState } as unknown as ReviewNotesApi;
      return createElement(FilePreviewer, { scope: SCOPE, entry: entryFor('notes.txt'), notes: owned, inputStatus: 'idle' });
    }
    act(() => root.render(createElement(Owner)));
    return { latest: () => composer };
  }

  async function flush(): Promise<void> {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }

  // Selects the first word, then opens the note field with the chord (focus in the shown content).
  async function openOverFirstWord(): Promise<void> {
    await flush();
    const text = host.querySelector<HTMLElement>('.files-preview__text')?.firstChild;
    if (text === undefined || text === null) throw new Error('no text node');
    host.querySelector<HTMLElement>('.files-preview__content')?.focus();
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 5);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    await act(async () => {
      host.querySelector<HTMLElement>('.files-preview__content')?.dispatchEvent(chord());
    });
    await flush();
  }

  it('places the field from the selection start (box 100-120), not from its end (box to 300)', async () => {
    stubBoxes();
    const owner = mountOwner();
    await openOverFirstWord();
    // Start bottom 120 plus the 8 px gap; from the end it would be 308.
    expect(owner.latest()?.position).toEqual({ left: 50, top: 128 });
  });

  it('re-places the open field when the window resizes', async () => {
    stubBoxes();
    const owner = mountOwner();
    await openOverFirstWord();
    expect(owner.latest()?.position.top).toBe(128);
    // The selection moves down the pane (the window was resized); the resize listener follows it.
    boxes.start = { top: 400, bottom: 420 };
    boxes.end = { top: 400, bottom: 500 };
    await act(async () => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(owner.latest()?.position.top).toBe(428);
  });
});
