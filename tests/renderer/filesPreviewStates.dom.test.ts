// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilePreviewer } from '../../src/renderer/files/FilePreviewer';
import type { ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import { EMPTY_NOTES_STATE } from '../../src/shared/reviewNotes';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';

// 059: the Files preview region keeps its accessible name in every state, and a file that is gone reads "File not found".
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SCOPE: ShellScopeDto = { kind: 'session', id: 'sess-1' };
const ENTRY: FileEntryDto = { name: 'plan.txt', path: 'notes/plan.txt', absolutePath: '/work/app/notes/plan.txt', kind: 'file', ignored: false };

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete (window as { seh?: unknown }).seh;
});

async function showWith(readPreview: () => Promise<unknown>): Promise<void> {
  (window as { seh?: unknown }).seh = {
    files: {
      readPreview,
      relativeTo: async () => 'notes/plan.txt',
      onChanged: () => () => undefined,
    },
  };
  await act(async () => {
    root.render(createElement(FilePreviewer, { scope: SCOPE, entry: ENTRY }));
  });
  for (let i = 0; i < 3; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

describe('Files preview states (059)', () => {
  it('a file that is gone shows "File not found" in the region, and the region keeps its name', async () => {
    await showWith(async () => {
      throw new Error("Error invoking remote method 'files:readPreview': FileNotFoundError: File not found: /work/app/notes/plan.txt");
    });
    const region = host.querySelector<HTMLElement>('.files-preview [role="region"]');
    expect(host.querySelector('.files-preview')?.getAttribute('data-view')).toBe('error');
    expect(region?.getAttribute('aria-label')).toBe(STRINGS.files.previewRegion(ENTRY.name));
    expect(host.textContent).toContain(STRINGS.review.fileNotFound);
  });

  it('a "No preview" file keeps the region name and is keyboard reachable', async () => {
    await showWith(async () => ({ kind: 'none', reason: 'binary', size: 4, mtimeMs: 1, limit: 0 }));
    const region = host.querySelector<HTMLElement>('.files-preview [role="region"]');
    expect(region?.getAttribute('aria-label')).toBe(STRINGS.files.previewRegion(ENTRY.name));
    expect(region?.tabIndex).toBe(0);
  });

  it('a file too large keeps the region name and is keyboard reachable', async () => {
    await showWith(async () => ({ kind: 'none', reason: 'too-large', size: 5_000_000, mtimeMs: 1, limit: 1_048_576 }));
    expect(host.querySelector('.files-preview')?.getAttribute('data-view')).toBe('none');
    const region = host.querySelector<HTMLElement>('.files-preview [role="region"]');
    expect(region?.getAttribute('aria-label')).toBe(STRINGS.files.previewRegion(ENTRY.name));
    expect(region?.tabIndex).toBe(0);
  });

  it('an image keeps the region name and is keyboard reachable', async () => {
    await showWith(async () => ({ kind: 'image', dataUrl: 'data:image/png;base64,AAAA', size: 4, mtimeMs: 1 }));
    expect(host.querySelector('.files-preview')?.getAttribute('data-view')).toBe('image');
    const region = host.querySelector<HTMLElement>('.files-preview [role="region"]');
    expect(region?.getAttribute('aria-label')).toBe(STRINGS.files.previewRegion(ENTRY.name));
    expect(region?.tabIndex).toBe(0);
  });

  it('the note chord does nothing in the read-error state (no field, no message)', async () => {
    const setComposer = vi.fn();
    const api = { state: EMPTY_NOTES_STATE, add: vi.fn(), edit: vi.fn(), remove: vi.fn(), clear: vi.fn(), markInserted: vi.fn(), restore: vi.fn(), replaceRefs: vi.fn(), draft: '', setDraft: vi.fn(), composer: null, setComposer } as unknown as ReviewNotesApi;
    (window as { seh?: unknown }).seh = {
      files: {
        readPreview: async () => {
          throw new Error("Error invoking remote method 'files:readPreview': Error: EACCES: permission denied");
        },
        relativeTo: async () => 'notes/plan.txt',
        onChanged: () => () => undefined,
      },
    };
    await act(async () => {
      root.render(createElement(FilePreviewer, { scope: SCOPE, entry: ENTRY, notes: api }));
    });
    for (let i = 0; i < 3; i += 1) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    const region = host.querySelector<HTMLElement>('.files-preview [role="region"]');
    region?.focus();
    await act(async () => {
      region?.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'KeyL', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }), bubbles: true, cancelable: true }),
      );
    });
    expect(host.querySelector('.files-preview')?.getAttribute('data-view')).toBe('error');
    expect(setComposer).not.toHaveBeenCalled();
  });
});

