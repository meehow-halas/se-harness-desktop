// @vitest-environment jsdom
import { createElement, act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FilePreviewer } from '../../src/renderer/files/FilePreviewer';
import type { ComposerState, ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { STRINGS } from '../../src/renderer/projects/strings';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import { fileRef, sourceLinesRef } from '../../src/shared/filesReviewNotes';
import { EMPTY_NOTES_STATE, type ReviewNote } from '../../src/shared/reviewNotes';
import { textPoint } from '../fixtures/domText';

// DOM tests (059 review fixes): a view switch with the note field open keeps the typed text and the remembered code and
// clears only the selection; the header count includes line-marked notes next to unmarked ones.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SCOPE: ShellScopeDto = { kind: 'session', id: 'sess-views' };

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

describe('Files preview views with notes (059)', () => {
  let host: HTMLDivElement;
  let root: Root;
  let api: { current: ReviewNotesApi | null };

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    api = { current: null };
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    delete (window as { seh?: unknown }).seh;
    window.getSelection()?.removeAllRanges();
  });

  function useSeh(text: string): void {
    (window as { seh?: unknown }).seh = {
      files: {
        readPreview: async () => ({ kind: 'text', text, size: text.length, mtimeMs: 1 }),
        relativeTo: async (_scope: ShellScopeDto, abs: string) => (abs.startsWith('/work/views/') ? abs.slice('/work/views/'.length) : null),
        onChanged: () => () => undefined,
      },
    };
  }

  // The owner keeps the list, draft and composer as ProjectsView does; the preview reads them through it.
  function Owner(props: { entry: FileEntryDto; initial: ReviewNote[] }) {
    const [list, setList] = useState<ReviewNote[]>(props.initial);
    const [composer, setComposer] = useState<ComposerState | null>(null);
    const [draft, setDraft] = useState('');
    const notes = {
      ...EMPTY_NOTES_STATE,
      notes: list,
    };
    api.current = {
      state: notes,
      add: (n: ReviewNote) => setList((prev) => [...prev, n]),
      edit: () => undefined,
      remove: () => undefined,
      clear: () => undefined,
      markInserted: () => undefined,
      restore: () => undefined,
      replaceRefs: () => undefined,
      draft,
      setDraft,
      composer,
      setComposer,
    } as unknown as ReviewNotesApi;
    return createElement(FilePreviewer, { scope: SCOPE, entry: props.entry, notes: api.current, onNotesCount: () => undefined });
  }

  it('a view switch with the note field open clears only the selection: typed text and remembered code stay', async () => {
    const text = '# Title\n\nBody line';
    useSeh(text);
    const entry: FileEntryDto = { name: 'plan.md', path: 'plan.md', absolutePath: '/work/views/plan.md', kind: 'file', ignored: false };
    const remembered = sourceLinesRef({ path: 'plan.md', absolutePath: entry.absolutePath, startLine: 3, endLine: 3, text: 'Body line' });
    await act(async () => {
      root.render(createElement(Owner, { entry, initial: [] }));
    });
    await settle();
    // The note field is open on a selection in the formatted view, with text typed and a remembered reference.
    await act(async () => {
      api.current?.setDraft('typed while selecting');
      api.current?.setComposer({ refs: [remembered], position: { left: 1, top: 1 }, returnFocus: null, headerIndex: -1, anchor: null });
    });
    const paragraph = host.querySelector('.files-preview__markdown')?.querySelector('p');
    const textNode = paragraph?.firstChild;
    if (textNode === undefined || textNode === null) throw new Error('no paragraph text');
    const range = document.createRange();
    range.setStart(textNode, 0);
    range.setEnd(textNode, 4);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    expect(window.getSelection()?.isCollapsed).toBe(false);
    // Switch to the source view.
    const source = host.querySelector<HTMLButtonElement>(`button[aria-label="${STRINGS.files.viewSource}"]`);
    expect(source).not.toBeNull();
    await act(async () => {
      source?.click();
    });
    await settle();
    expect(host.querySelector('.files-preview')?.getAttribute('data-view')).toBe('markdown-source');
    expect(window.getSelection()?.rangeCount ?? 0).toBe(0);
    expect(api.current?.draft).toBe('typed while selecting');
    expect(api.current?.composer?.refs).toEqual([remembered]);
  });

  // The same text as Markdown source (coloured) and as a plain .txt file: the same selection, the same lines (103).
  it.each(['plan.md', 'plan.markdown', 'plan.txt'])('a selection across several lines and spans of %s gives its line range', async (name) => {
    // jsdom has no layout; the note field asks where the selection is.
    const originalBox = Range.prototype.getBoundingClientRect;
    Range.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) });
    const text = '---\nid: one\ntitle: Two\n---\n\n# Plan\n\n- **bold** `code`\nend\n';
    useSeh(text);
    const entry: FileEntryDto = { name, path: name, absolutePath: `/work/views/${name}`, kind: 'file', ignored: false };
    await act(async () => {
      root.render(createElement(Owner, { entry, initial: [] }));
    });
    await settle();
    const coloured = name !== 'plan.txt';
    if (coloured) {
      await act(async () => host.querySelector<HTMLButtonElement>(`button[aria-label="${STRINGS.files.viewSource}"]`)?.click());
      await settle();
    }
    const pre = host.querySelector<HTMLElement>('.files-preview__text');
    if (pre === null) throw new Error('no source view');
    expect(pre.textContent).toBe(text);
    expect(pre.querySelector('.hljs-section') !== null).toBe(coloured);
    expect(pre.querySelector('.hljs-attr') !== null).toBe(coloured);
    expect(host.querySelector('.files-preview__gutter')?.textContent).toBe('1\n2\n3\n4\n5\n6\n7\n8\n9\n10');
    host.querySelector<HTMLElement>('.files-preview__content')?.focus();
    const range = document.createRange();
    range.setStart(...textPoint(pre, text.indexOf('Two') + 1));
    range.setEnd(...textPoint(pre, text.indexOf('code') + 2));
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    await act(async () => {
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }), bubbles: true, cancelable: true }));
    });
    await settle();
    expect(api.current?.composer?.refs[0]).toMatchObject({ kind: 'lines', startLine: 3, endLine: 8 });
    Range.prototype.getBoundingClientRect = originalBox;
  });

  it('the header count includes line-marked notes next to unmarked ones and each line-marked note has its marker', async () => {
    const text = 'alpha\nbeta\ngamma';
    useSeh(text);
    const entry: FileEntryDto = { name: 'notes.txt', path: 'notes.txt', absolutePath: '/work/views/notes.txt', kind: 'file', ignored: false };
    const notesList: ReviewNote[] = [
      { id: 'a', text: 'first', refs: [sourceLinesRef({ path: 'notes.txt', absolutePath: entry.absolutePath, startLine: 1, endLine: 1, text: 'alpha' })] },
      { id: 'b', text: 'second', refs: [sourceLinesRef({ path: 'notes.txt', absolutePath: entry.absolutePath, startLine: 2, endLine: 2, text: 'beta' })] },
      { id: 'c', text: 'whole', refs: [fileRef({ path: 'notes.txt', absolutePath: entry.absolutePath })] },
    ];
    await act(async () => {
      root.render(createElement(Owner, { entry, initial: notesList }));
    });
    await settle();
    const count = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === STRINGS.review.count(3));
    expect(count).toBeDefined();
    expect(host.querySelectorAll('.files-preview__marker')).toHaveLength(2);
  });
});
