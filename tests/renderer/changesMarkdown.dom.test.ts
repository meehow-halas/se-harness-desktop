// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { ChangesPanel } from '../../src/renderer/changes/ChangesPanel';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { EMPTY_NOTES_STATE } from '../../src/shared/reviewNotes';
import type { ChangeEntryDto, DiffLineDto } from '../../src/shared/changes';
import { EMPTY_SNAPSHOT } from '../../src/shared/changes';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  document.body.innerHTML = '';
  delete (window as { seh?: unknown }).seh;
});

// 103: Markdown is coloured in the previews only. A TypeScript file in the same list shows that this diff does colour code.
it('a diff of a Markdown file has no token classes', async () => {
  const lines: Record<string, string> = { 'a.md': '# Head **b**', 'b.markdown': 'id: "x"', 'c.ts': 'const x = 1;' };
  const entries = Object.keys(lines).map((path): ChangeEntryDto => ({ path, origPath: null, letter: 'M', untracked: false, conflicted: false, added: 1, removed: 0 }));
  const diffOf = (args: unknown[]): DiffLineDto[] => {
    const path = Object.keys(lines).find((name) => JSON.stringify(args).includes(name)) ?? '';
    return [{ type: 'add', text: lines[path], oldLine: null, newLine: 1 }];
  };
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async () => ({ state: 'ok', message: null, entries: [] }) },
    changes: {
      status: async () => ({ ...EMPTY_SNAPSHOT, state: 'ok', message: null, branch: 'x', upstream: null, hasRemote: false, operation: null, top: '/r', entries }),
      diff: async (...args: unknown[]) => ({ kind: 'text', lines: diffOf(args), added: 1, removed: 0 }),
    },
  };
  const fn = vi.fn();
  const notes: ReviewNotesApi = { state: EMPTY_NOTES_STATE, add: fn, edit: fn, remove: fn, clear: fn, markInserted: fn, restore: fn, replaceRefs: fn, draft: '', setDraft: fn, composer: null, setComposer: fn };
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const wait = (ms: number) => act(async () => void (await new Promise((resolve) => setTimeout(resolve, ms))));
  await act(async () => {
    root.render(createElement(ChangesPanel, { scope: { kind: 'session', id: 'md' }, name: 'S', notes, onReveal: () => undefined, inputStatus: 'idle', onInsertText: () => undefined }));
  });
  await wait(600);
  for (const path of Object.keys(lines)) {
    await act(async () => host.querySelector<HTMLElement>(`button[aria-label="${STRINGS.changes.showDiff(path)}"]`)?.click());
    await wait(50);
  }
  const code = (text: string) => [...host.querySelectorAll('.changes-diff__code')].find((el) => el.textContent === text);
  expect(code(lines['c.ts'])?.querySelector('.hljs-keyword')).not.toBeNull();
  for (const path of ['a.md', 'b.markdown']) {
    expect(code(lines[path])).toBeDefined();
    expect(code(lines[path])?.children).toHaveLength(0);
  }
  act(() => root.unmount());
});
