// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChangesPanel } from '../../src/renderer/changes/ChangesPanel';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { ChangeEntryDto, ChangesSnapshotDto } from '../../src/shared/changes';
import { EMPTY_SNAPSHOT } from '../../src/shared/changes';
import type { ShellScopeDto } from '../../src/shared/api';

// DOM test (054 phase 3): each Changes row is a chevron (the only toggle), a non-interactive status chip, and a path button
// that reveals the file. The top-level is a folder other than the session's, so the absolute path is built from it.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOP = '/var/repos/monorepo';
// Each test gets its own session id: ChangesPanel keeps expanded files per view for the whole module (062).
let changesScopeId = 0;
let scope: ShellScopeDto = { kind: 'session', id: 'c1' };

// The review notes props (058) are not under test here: an empty list and an idle session.
const NOTES_PROPS = {
  notes: {
    state: { notes: [], removed: null },
    add: () => undefined,
    edit: () => undefined,
    remove: () => undefined,
    clear: () => undefined,
    markInserted: () => undefined,
    restore: () => undefined,
    replaceRefs: () => undefined,
    draft: '',
    setDraft: () => undefined,
    composer: null,
    setComposer: () => undefined,
  },
  inputStatus: 'idle',
  onInsertText: () => undefined,
};

function entry(path: string, letter: ChangeEntryDto['letter'], origPath: string | null = null): ChangeEntryDto {
  return { path, origPath, letter, untracked: false, conflicted: false, added: 1, removed: 0 };
}

const snapshot: ChangesSnapshotDto = {
  ...EMPTY_SNAPSHOT, state: 'ok',
  message: null,
  branch: 'feature/x',
  upstream: null,
  hasRemote: false,
  operation: null,
  top: TOP,
  entries: [entry('app/src/main.ts', 'M'), entry('docs/new.md', 'R', 'docs/old.md')],
};

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  changesScopeId += 1;
  scope = { kind: 'session', id: `c-${changesScopeId}` };
  container = document.createElement('div');
  document.body.appendChild(container);
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async () => ({ state: 'ok', message: null, entries: [] }) },  // 061: the view's select reads the list
    changes: {
      status: async () => snapshot,
      diff: async () => ({ kind: 'binary' }),
      commit: async () => ({ ok: true }),
      push: async () => ({ ok: true }),
      commitAndPush: async () => ({ ok: true }),
    },
  };
});

// jsdom has no scrolling: the reveal scrolls the line into view (063 test-environment fix, as in changesNotes).
let scrollOriginal: typeof Element.prototype.scrollIntoView;
beforeEach(() => {
  scrollOriginal = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = () => undefined;
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  Element.prototype.scrollIntoView = scrollOriginal;
  vi.restoreAllMocks();
});

async function render(element: ReactElement): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
  // The panel's first read goes through a refresh gate with a 500 ms debounce (DEBOUNCE_MS).
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 600));
  });
}

function rows(): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('.changes-item'));
}

describe('Changes row (054)', () => {
  it('builds each row from sibling controls: a chevron toggle, an image chip, a path button, no nesting', async () => {
    await render(createElement(ChangesPanel, { scope, name: 'S', onReveal: () => undefined, ...NOTES_PROPS }));
    const first = rows()[0];
    const toggle = first.querySelector<HTMLButtonElement>('.changes-item__toggle');
    const path = first.querySelector<HTMLButtonElement>('.changes-item__path');
    const chip = first.querySelector<HTMLElement>('.changes-badge');
    expect(toggle?.tagName).toBe('BUTTON');
    expect(path?.tagName).toBe('BUTTON');
    expect(chip?.getAttribute('role')).toBe('img');
    expect(chip?.getAttribute('aria-label')).toBe(STRINGS.changes.statusLabel.M);
    expect(chip?.closest('button')).toBeNull();
    expect(first.querySelectorAll('button button').length).toBe(0);
    expect(path?.getAttribute('aria-describedby')).toBe(chip?.id);
    expect(path?.getAttribute('aria-label')).toBe(STRINGS.changes.revealFile('app/src/main.ts'));
    expect(toggle?.getAttribute('aria-label')).toBe(STRINGS.changes.showDiff('app/src/main.ts'));
  });

  it('the chevron toggles the row and the path button alone reveals, with the absolute path built from the top-level', async () => {
    const onReveal = vi.fn();
    await render(createElement(ChangesPanel, { scope, name: 'S', onReveal, ...NOTES_PROPS }));
    const first = rows()[0];
    const toggle = first.querySelector<HTMLButtonElement>('.changes-item__toggle');
    const path = first.querySelector<HTMLButtonElement>('.changes-item__path');
    const chip = first.querySelector<HTMLElement>('.changes-badge');
    await act(async () => {
      chip?.click();
    });
    expect(onReveal).not.toHaveBeenCalled();
    expect(first.querySelector('.changes-item__body')?.hasAttribute('hidden')).toBe(true);
    await act(async () => {
      path?.click();
    });
    expect(onReveal).toHaveBeenCalledTimes(1);
    expect(onReveal).toHaveBeenCalledWith(`${TOP}/app/src/main.ts`);
    expect(first.querySelector('.changes-item__body')?.hasAttribute('hidden')).toBe(true);
    await act(async () => {
      toggle?.click();
    });
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle?.getAttribute('aria-label')).toBe(STRINGS.changes.hideDiff('app/src/main.ts'));
    const body = first.querySelector<HTMLElement>('.changes-item__body');
    const labelledBy = body?.getAttribute('aria-labelledby');
    expect(body?.hasAttribute('aria-label')).toBe(false);
    expect(labelledBy).toBeTruthy();
    expect(first.querySelector(`[id="${labelledBy}"]`)?.textContent).toBe('app/src/main.ts');
    expect(body?.querySelector('.changes-item__status')?.textContent).toBe(STRINGS.changes.statusLabel.M);
  });

  it('keeps the rename origin as plain text outside the path button', async () => {
    await render(createElement(ChangesPanel, { scope, name: 'S', onReveal: () => undefined, ...NOTES_PROPS }));
    const renamed = rows()[1];
    const path = renamed.querySelector<HTMLButtonElement>('.changes-item__path');
    expect(path?.textContent).not.toContain('docs/old.md');
    expect(renamed.textContent).toContain('← docs/old.md');
    expect(path?.getAttribute('aria-label')).toBe(STRINGS.changes.revealFile('docs/new.md'));
  });
});
