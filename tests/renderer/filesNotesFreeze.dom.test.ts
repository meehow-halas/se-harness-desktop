// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilePreviewer } from '../../src/renderer/files/FilePreviewer';
import type { ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import { EMPTY_NOTES_STATE, type ReviewNote } from '../../src/shared/reviewNotes';

const SCOPE: ShellScopeDto = { kind: 'session', id: 'sess-1' };
const ENTRY = { name: 'plan.md', path: 'notes/plan.md', absolutePath: '/work/harness-folder/notes/plan.md' } as FileEntryDto;
const CHANGE_EVENT = { scopeKey: 'session:sess-1', path: 'notes' };

function notesApi(notes: ReviewNote[] = []): ReviewNotesApi {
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
  } as unknown as ReviewNotesApi;
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('Files preview freeze, view switch and count (059)', () => {
  let host: HTMLDivElement;
  let root: Root;
  let readPreview: ReturnType<typeof vi.fn>;
  let fireChange: (event: { scopeKey: string; path: string }) => void;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    readPreview = vi.fn(async () => ({ kind: 'text', text: '# Title\n\nBody text', size: 17, mtimeMs: 1 }));
    fireChange = () => undefined;
    (window as { seh?: unknown }).seh = {
      files: {
        readPreview,
        relativeTo: async () => null,
        onChanged: (listener: (event: { scopeKey: string; path: string }) => void) => {
          fireChange = listener;
          return () => undefined;
        },
      },
    };
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    window.getSelection()?.removeAllRanges();
    delete (window as { seh?: unknown }).seh;
  });

  async function mount(notes: ReviewNotesApi, onNotesCount?: () => void): Promise<void> {
    await act(async () => {
      root.render(createElement(FilePreviewer, { scope: SCOPE, entry: ENTRY, notes, onNotesCount }));
    });
    await flush();
  }

  it('a change while a selection exists is held: "Changed, refresh" shows and the file is not re-read', async () => {
    await mount(notesApi());
    const region = host.querySelector<HTMLElement>('.files-preview__content');
    if (region === null) throw new Error('no content');
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(region);
    sel?.removeAllRanges();
    sel?.addRange(range);
    await act(async () => {
      fireChange(CHANGE_EVENT);
    });
    expect(readPreview).toHaveBeenCalledTimes(1);
    const status = host.querySelector('[role="status"]');
    expect(status?.textContent).toBe(STRINGS.review.changedRefresh);
  });

  it('a held change belongs to its file: showing another file drops the notice', async () => {
    await mount(notesApi());
    const region = host.querySelector<HTMLElement>('.files-preview__content');
    if (region === null) throw new Error('no content');
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(region);
    sel?.removeAllRanges();
    sel?.addRange(range);
    await act(async () => {
      fireChange(CHANGE_EVENT);
    });
    expect(host.querySelector('[role="status"]')).not.toBeNull();
    const other = { name: 'other.md', path: 'notes/other.md', absolutePath: '/work/harness-folder/notes/other.md' } as FileEntryDto;
    await act(async () => {
      root.render(createElement(FilePreviewer, { scope: SCOPE, entry: other, notes: notesApi() }));
    });
    await flush();
    expect(host.querySelector('[role="status"]')).toBeNull();
  });

  it('after the selection is cleared the held change refreshes by itself and the notice goes', async () => {
    await mount(notesApi());
    const region = host.querySelector<HTMLElement>('.files-preview__content');
    if (region === null) throw new Error('no content');
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(region);
    sel?.removeAllRanges();
    sel?.addRange(range);
    await act(async () => {
      fireChange(CHANGE_EVENT);
    });
    await act(async () => {
      window.getSelection()?.removeAllRanges();
      document.dispatchEvent(new Event('selectionchange'));
    });
    await flush();
    expect(readPreview).toHaveBeenCalledTimes(2);
    expect(host.querySelector('[role="status"]')).toBeNull();
  });

  it('a view switch clears the selection', async () => {
    await mount(notesApi());
    const region = host.querySelector<HTMLElement>('.files-preview__content');
    if (region === null) throw new Error('no content');
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(region);
    sel?.removeAllRanges();
    sel?.addRange(range);
    expect(sel?.rangeCount).toBe(1);
    const source = host.querySelector<HTMLButtonElement>(`button[aria-label="${STRINGS.files.viewSource}"]`);
    if (source === null) throw new Error('no source switch');
    await act(async () => {
      source.click();
    });
    expect(window.getSelection()?.rangeCount).toBe(0);
  });

  it('the header count button shows the number of notes on the shown file and focuses its first note', async () => {
    const onNotesCount = vi.fn();
    const note: ReviewNote = {
      id: 'n1',
      text: 'check',
      refs: [{ path: ENTRY.path, absolutePath: ENTRY.absolutePath, startLine: null, endLine: null, side: 'new', quote: [], codeChanged: false, kind: 'file' }],
    };
    await mount(notesApi([note]), onNotesCount);
    const button = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === STRINGS.review.count(1));
    expect(button).toBeDefined();
    await act(async () => {
      button?.click();
    });
    expect(onNotesCount).toHaveBeenCalledTimes(1);
  });
});
