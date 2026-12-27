// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useReviewNotes, type NotesView } from '../../src/renderer/notes/useReviewNotes';
import type { ReviewNote } from '../../src/shared/reviewNotes';

// Notes written in Files, whose tree can hold several seh projects (113).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const dirs = { app: '/seh/app', web: '/out/web', nested: '/seh/app/inner' };
let api: ReturnType<typeof useReviewNotes>;
let saved: ReviewNote[];
let root: ReturnType<typeof createRoot>;

function Probe({ view }: { view: NotesView }): null {
  api = useReviewNotes('s', () => undefined, view);
  return null;
}

const note = (absolutePath: string): ReviewNote => ({ id: absolutePath, text: 't', refs: [{ kind: 'file', path: 'f', absolutePath }], worktree: null }) as ReviewNote;
const show = async (worktree: string | null): Promise<void> => act(async () => root.render(createElement(Probe, { view: { project: 'app', worktree, dirs } })));
const add = async (absolutePath: string): Promise<string | null> => {
  let went: string | null = null;
  await act(async () => void (went = api.add(note(absolutePath))));
  return went;
};

beforeEach(() => {
  saved = [];
  (window as unknown as { seh: unknown }).seh = { uiState: { get: async () => null, set: async (_key: string, value: ReviewNote[]) => void (saved = value) } };
  root = createRoot(document.createElement('div'));
});
afterEach(() => act(() => root.unmount()));

describe('project of a note (113)', () => {
  it('gives a note on another project’s file to that project and hides it here', async () => {
    await show(null);
    expect(await add('/out/web/a.ts')).toBe('web');
    expect(await add('/seh/app/inner/b.ts')).toBe('nested');
    expect(saved.map((n) => n.project)).toEqual(['web', 'nested']);
    expect(api.state.notes).toEqual([]);
  });

  it('keeps a file of the shown project, of no project and of a chosen worktree with the shown one', async () => {
    await show(null);
    expect(await add('/seh/app/a.ts')).toBeNull();
    expect(await add('/seh/seh.workspace.json')).toBeNull();
    await show('/trees/x');
    expect(await add('/out/web/in-tree.ts')).toBeNull();
    expect(saved.map((n) => n.project)).toEqual(['app', 'app', 'app']);
  });
});
