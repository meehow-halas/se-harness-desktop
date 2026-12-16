// @vitest-environment jsdom
import { createElement, act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilePreviewer } from '../../src/renderer/files/FilePreviewer';
import type { ComposerState, ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import { EMPTY_NOTES_STATE } from '../../src/shared/reviewNotes';

// DOM test (059): the note field's Cmd/Ctrl+Enter insertion in Files goes through the same omp gate as Changes. With
// omp at needs_input nothing is pasted and the note is kept (added, not inserted); the reason is shown.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SCOPE: ShellScopeDto = { kind: 'session', id: 'sess-gate' };
const ENTRY: FileEntryDto = { name: 'plan.md', path: 'plan.md', absolutePath: '/work/gate/plan.md', kind: 'file', ignored: false };

async function flush(): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

describe('Files composer insertion gate (059)', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    (window as { seh?: unknown }).seh = {
      files: {
        readPreview: async () => ({ kind: 'text', text: '# Heading', size: 9, mtimeMs: 1 }),
        relativeTo: async () => 'plan.md',
        onChanged: () => () => undefined,
      },
    };
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    delete (window as { seh?: unknown }).seh;
  });

  it('Cmd/Ctrl+Enter with omp needs_input: the note is added, nothing is pasted, the reason is shown', async () => {
    const onInsertText = vi.fn();
    const add = vi.fn();
    const markInserted = vi.fn();
    // A stateful owner, as ProjectsView keeps the composer: the field opens through the chord.
    function Owner() {
      const [composer, setComposer] = useState<ComposerState | null>(null);
      const [draft, setDraft] = useState('');
      const api = { state: EMPTY_NOTES_STATE, add, edit: vi.fn(), remove: vi.fn(), clear: vi.fn(), markInserted, restore: vi.fn(), replaceRefs: vi.fn(), draft, setDraft, composer, setComposer } as unknown as ReviewNotesApi;
      return createElement(FilePreviewer, { scope: SCOPE, entry: ENTRY, notes: api, inputStatus: 'needs_input', onInsertText });
    }
    await act(async () => {
      root.render(createElement(Owner));
    });
    await flush();
    const region = host.querySelector<HTMLElement>('.files-preview__content');
    region?.focus();
    await act(async () => {
      region?.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'KeyL', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }), bubbles: true, cancelable: true }),
      );
    });
    await flush();
    const field = host.querySelector<HTMLTextAreaElement>('textarea');
    expect(field).not.toBeNull();
    await act(async () => {
      field?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true }), bubbles: true, cancelable: true }));
    });
    await flush();
    expect(add).toHaveBeenCalledTimes(1);
    expect(onInsertText).not.toHaveBeenCalled();
    expect(markInserted).not.toHaveBeenCalled();
    expect(host.textContent).toContain(STRINGS.review.needsAnswer);
  });
});
