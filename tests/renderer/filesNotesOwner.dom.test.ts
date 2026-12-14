// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FilePreviewer } from '../../src/renderer/files/FilePreviewer';
import { useReviewNotes, type ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { FileEntryDto, JsonValue, ShellScopeDto } from '../../src/shared/api';
import { sourceLinesRef } from '../../src/shared/filesReviewNotes';
import type { ReviewNote } from '../../src/shared/reviewNotes';

// DOM tests (059): the review notes state (list, draft, open composer) belongs to the owner above the Files preview, so
// it survives the preview unmounting; and a frozen preview (note field open, no selection) keeps its text while the file
// changes on disk.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SCOPE: ShellScopeDto = { kind: 'session', id: 'sess-1' };
const ENTRY: FileEntryDto = { name: 'plan.txt', path: 'notes/plan.txt', absolutePath: '/work/app/notes/plan.txt', kind: 'file', ignored: false };
const LINE_REF = sourceLinesRef({ path: 'notes/plan.txt', absolutePath: ENTRY.absolutePath, startLine: 2, endLine: 2, text: 'two' });

let store: Map<string, JsonValue>;
let root: Root | null = null;
let container: HTMLDivElement;
let api: { current: ReviewNotesApi | null };
let showPreview: boolean;
let reads: number;
let fileText: string;
let onChangedHandlers: Array<(event: { scopeKey: string; path: string }) => void>;

// The owner stands where ProjectsView keeps the notes; the preview is a consumer that can unmount.
function Owner() {
  api.current = useReviewNotes('sess-1', () => undefined);
  return showPreview && api.current !== null
    ? createElement(FilePreviewer, { scope: SCOPE, entry: ENTRY, notes: api.current })
    : null;
}

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function render(): Promise<void> {
  await act(async () => {
    root?.render(createElement(Owner));
  });
  await settle();
}

beforeEach(() => {
  store = new Map();
  api = { current: null };
  showPreview = true;
  reads = 0;
  fileText = 'one\ntwo\nthree';
  onChangedHandlers = [];
  container = document.createElement('div');
  document.body.appendChild(container);
  (window as { seh?: unknown }).seh = {
    uiState: {
      get: async (key: string) => store.get(key) ?? null,
      set: async (key: string, value: JsonValue) => {
        store.set(key, value);
      },
    },
    files: {
      readPreview: async () => {
        reads += 1;
        return { kind: 'text', text: fileText, size: fileText.length, mtimeMs: reads };
      },
      relativeTo: async () => 'notes/plan.txt',
      onChanged: (handler: (event: { scopeKey: string; path: string }) => void) => {
        onChangedHandlers.push(handler);
        return () => undefined;
      },
    },
  };
  root = createRoot(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
});

describe('Files review notes owner and freeze (059)', () => {
  it('the list, the draft and the open composer survive the preview unmounting and coming back', async () => {
    await render();
    const note: ReviewNote = { id: 'o1', text: 'kept', refs: [LINE_REF] };
    await act(async () => {
      api.current?.add(note);
      api.current?.setDraft('half-written');
      api.current?.setComposer({ refs: [LINE_REF], position: { left: 1, top: 1 }, returnFocus: null, headerIndex: -1, anchor: null });
    });
    showPreview = false;
    await render();
    expect(container.querySelector('.files-preview')).toBeNull();
    showPreview = true;
    await render();
    expect(api.current?.state.notes).toEqual([note]);
    expect(api.current?.draft).toBe('half-written');
    expect(api.current?.composer).not.toBeNull();
  });

  it('with the note field open and no selection the preview stays frozen: a change shows "Changed, refresh" and reads nothing', async () => {
    await render();
    await act(async () => {
      api.current?.setComposer({ refs: [LINE_REF], position: { left: 1, top: 1 }, returnFocus: null, headerIndex: -1, anchor: null });
    });
    await settle();
    const readsBefore = reads;
    fileText = 'one\nchanged\nthree';
    await act(async () => {
      for (const handler of onChangedHandlers) handler({ scopeKey: 'session:sess-1', path: 'notes' });
    });
    await settle();
    expect(reads).toBe(readsBefore);
    expect(container.textContent).toContain(STRINGS.review.changedRefresh);
    expect(container.querySelector('[role="status"]')).not.toBeNull();
  });
});
