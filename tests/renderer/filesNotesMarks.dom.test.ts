// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilePreviewer } from '../../src/renderer/files/FilePreviewer';
import type { ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import { fileRef, sourceLinesRef } from '../../src/shared/filesReviewNotes';
import { EMPTY_NOTES_STATE, type NoteRef, type ReviewNote } from '../../src/shared/reviewNotes';
import { itemText } from './menuItemText';

const SCOPE: ShellScopeDto = { kind: 'session', id: 'sess-1' };
const TEXT_ENTRY = { name: 'plan.txt', path: 'notes/plan.txt', absolutePath: '/work/harness-folder/notes/plan.txt' } as FileEntryDto;
const MD_ENTRY = { name: 'plan.md', path: 'notes/plan.md', absolutePath: '/work/harness-folder/notes/plan.md' } as FileEntryDto;

function notesWith(list: ReviewNote[]): ReviewNotesApi {
  return {
    state: { notes: list, removed: null },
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
  } as unknown as ReviewNotesApi;
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('Files preview markers and jump (059)', () => {
  let host: HTMLDivElement;
  let root: Root;

  function useText(text: string): void {
    (window as { seh?: unknown }).seh = {
      files: {
        readPreview: async () => ({ kind: 'text', text, size: text.length, mtimeMs: 1 }),
        relativeTo: async () => null,
        onChanged: () => () => undefined,
      },
    };
  }

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    delete (window as { seh?: unknown }).seh;
  });

  async function mount(entry: FileEntryDto, notes: ReviewNotesApi, extra: Record<string, unknown> = {}): Promise<void> {
    await act(async () => {
      root.render(createElement(FilePreviewer, { scope: SCOPE, entry, notes, ...extra }));
    });
    await flush();
  }

  const lineNote = (id: string, text: string, start: number, end: number): ReviewNote => ({
    id,
    text,
    refs: [sourceLinesRef({ path: 'notes/plan.txt', absolutePath: TEXT_ENTRY.absolutePath, startLine: start, endLine: end, text: 'x' })],
  });

  it('a line note gives a marker named with its number and text, and pressing it passes the note ids', async () => {
    useText('one\ntwo\nthree');
    const onMarkerPress = vi.fn();
    await mount(TEXT_ENTRY, notesWith([lineNote('n1', 'check the sum', 2, 2)]), { onMarkerPress });
    const marker = host.querySelector<HTMLButtonElement>('.files-preview__marker');
    expect(marker?.getAttribute('aria-label')).toBe(STRINGS.review.markerLabel([1], 'check the sum'));
    expect(marker?.textContent).toBe('1');
    await act(async () => {
      marker?.click();
    });
    expect(onMarkerPress).toHaveBeenCalledWith(['n1']);
  });

  it('right-click on a marker opens Edit and Delete; Delete passes the marker ids to the owner', async () => {
    useText('one\ntwo\nthree');
    const onMarkerDelete = vi.fn();
    const onMarkerEdit = vi.fn();
    await mount(TEXT_ENTRY, notesWith([lineNote('n1', 'check the sum', 2, 2)]), { onMarkerEdit, onMarkerDelete });
    const marker = host.querySelector<HTMLButtonElement>('.files-preview__marker');
    await act(async () => {
      marker?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 50 }));
    });
    const items = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    expect(items.map((el) => itemText(el).trim())).toEqual([STRINGS.review.chipEdit, STRINGS.review.chipDelete]);
    await act(async () => {
      items[1].click();
    });
    expect(onMarkerDelete).toHaveBeenCalledWith(['n1']);
    expect(onMarkerEdit).not.toHaveBeenCalled();
  });

  it('Edit in the marker menu passes the marker ids to the owner', async () => {
    useText('one\ntwo\nthree');
    const onMarkerEdit = vi.fn();
    await mount(TEXT_ENTRY, notesWith([lineNote('n1', 'check the sum', 2, 2)]), { onMarkerEdit, onMarkerDelete: vi.fn() });
    const marker = host.querySelector<HTMLButtonElement>('.files-preview__marker');
    await act(async () => {
      marker?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 50 }));
    });
    const edit = Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]'))[0];
    await act(async () => {
      edit.click();
    });
    expect(onMarkerEdit).toHaveBeenCalledWith(['n1']);
  });

  it('two notes on one line give one marker showing both numbers', async () => {
    useText('one\ntwo\nthree');
    await mount(TEXT_ENTRY, notesWith([lineNote('n1', 'a', 2, 2), lineNote('n2', 'b', 2, 3)]));
    const markers = host.querySelectorAll('.files-preview__marker');
    expect(markers).toHaveLength(1);
    expect(markers[0].textContent).toBe('1,2');
  });

  it('a whole-file note has no marker, but the header count shows it', async () => {
    useText('one\ntwo');
    const whole: ReviewNote = { id: 'w', text: '', refs: [fileRef({ path: 'notes/plan.txt', absolutePath: TEXT_ENTRY.absolutePath })] };
    await mount(TEXT_ENTRY, notesWith([whole, lineNote('n1', 'x', 1, 1)]), { onNotesCount: vi.fn() });
    expect(host.querySelectorAll('.files-preview__marker')).toHaveLength(1);
    const count = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === STRINGS.review.count(2));
    expect(count).toBeDefined();
  });

  it('a line marker sits at the text line: pre top + 8 px padding + (line - 1) x line height', async () => {
    useText('one\ntwo\nthree');
    // Rects: the scrolling content starts at 0 and is 500 px high; the text block (pre) starts at 100 px.
    const original = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function rect(this: Element): DOMRect {
      const top = this.classList.contains('files-preview__text') ? 100 : 0;
      const height = this.classList.contains('files-preview__content') ? 500 : 14;
      return { x: 0, y: top, left: 0, top, right: 0, bottom: top + height, width: 0, height, toJSON: () => ({}) } as DOMRect;
    };
    try {
      await mount(TEXT_ENTRY, notesWith([lineNote('n1', 'x', 3, 3)]));
      const marker = host.querySelector<HTMLButtonElement>('.files-preview__marker');
      // The line height is the 18 px fallback in jsdom (no computed line-height): line 3 is 2 lines below the first.
      expect(marker?.style.top).toBe(`${100 + 8 + 2 * 18}px`);
    } finally {
      Element.prototype.getBoundingClientRect = original;
    }
  });

  it('a line note on a JSON file shows its marker with the number in Raw', async () => {
    const JSON_ENTRY = { name: 'config.json', path: 'notes/config.json', absolutePath: '/work/harness-folder/notes/config.json' } as FileEntryDto;
    useText('{\n  "retries": 7\n}');
    const note: ReviewNote = {
      id: 'n1',
      text: 'check retries',
      refs: [sourceLinesRef({ path: 'notes/config.json', absolutePath: JSON_ENTRY.absolutePath, startLine: 2, endLine: 2, text: '  "retries": 7' })],
    };
    await mount(JSON_ENTRY, notesWith([note]));
    const raw = [...host.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === STRINGS.files.viewRaw || b.getAttribute('title') === STRINGS.files.viewRaw);
    // React Aria presses from keyboard events, not from a bare click().
    await act(async () => {
      raw?.focus();
      raw?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      raw?.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    });
    await flush();
    expect(host.querySelector<HTMLElement>('.files-preview')?.dataset.view).toBe('json-raw');
    expect(host.querySelector('.files-preview__marker')?.textContent).toBe('1');
  });

  it('a jump to a Markdown source line switches the view to source and focuses the preview region', async () => {
    useText('# Title\n\nBody');
    const ref: NoteRef = sourceLinesRef({ path: 'notes/plan.md', absolutePath: MD_ENTRY.absolutePath, startLine: 3, endLine: 3, text: 'Body' });
    await mount(MD_ENTRY, notesWith([]), { jump: { ref, token: 1 } });
    await flush();
    const view = host.querySelector<HTMLElement>('.files-preview')?.dataset.view;
    expect(view).toBe('markdown-source');
    expect(document.activeElement).toBe(host.querySelector('.files-preview__content'));
  });
});
