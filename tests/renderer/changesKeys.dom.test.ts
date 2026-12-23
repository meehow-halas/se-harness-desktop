// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import { STRINGS } from '../../src/renderer/projects/strings';
import { layoutKey } from '../../src/renderer/shells/sessionLayout';
import type { ChangeEntryDto, ChangesSnapshotDto, DiffLineDto } from '../../src/shared/changes';
import { EMPTY_SNAPSHOT } from '../../src/shared/changes';
import type { ArchiveListGroupDto, ProjectDto, SessionDto, ShellScopeDto, WorkspaceDto } from '../../src/shared/api';
import { itemText } from './menuItemText';

// DOM test (092): the arrow keys of the Changes tab act on the changes, and choosing Changes puts focus on the first
// file row.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOP = '/var/repos/owner';
const FILE = 'src/app.ts';
const shop: ProjectDto = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: null, directoryMissing: false };
const backend: WorkspaceDto = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false };
const session: SessionDto = { id: 's1', workspaceId: 'w1', harnessProfileId: 'h1', name: 'owner-task', status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null };
const entry: ChangeEntryDto = { path: FILE, origPath: null, letter: 'M', untracked: false, conflicted: false, added: 1, removed: 0 };
const snapshot: ChangesSnapshotDto = { ...EMPTY_SNAPSHOT, state: 'ok', message: null, branch: 'feature/x', upstream: null, hasRemote: false, operation: null, top: TOP, entries: [entry], uncommitted: 1 };
const lines: DiffLineDto[] = [
  { type: 'hunk', text: '@@ -1,2 +1,3 @@', oldLine: null, newLine: null },
  { type: 'context', text: 'import x;', oldLine: 1, newLine: 1 },
  { type: 'add', text: 'const x = load();', oldLine: null, newLine: 2 },
  { type: 'context', text: 'return x;', oldLine: 2, newLine: 3 },
];
const splitLayout = { mode: 'split', modeOwn: true, kind: 'shell', shellWidthPct: 50, shellShown: true };
const SECOND = 'src/zeta.ts';
let storedLayout: unknown = splitLayout;
let status: () => Promise<ChangesSnapshotDto>;

let root: Root | null = null;
let container: HTMLDivElement;
let rangeBoxOriginal: typeof Range.prototype.getBoundingClientRect;

function stubSeh(): unknown {
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: {
      list: async () => [shop],
      listWorkspaces: async () => [backend],
      archivedList: async () => [],
      archiveList: async () => [] as ArchiveListGroupDto[],
    },
    sessions: { list: async () => [session], hookStatuses: async () => [], thumbnails: async () => ({}) },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    // The store refuses every save: the notes live in memory only.
    uiState: {
      get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : fallback),
      set: async () => {
        throw new Error('store refused');
      },
    },
    settings: {
      get: async (key: string, fallback?: unknown) => (key === layoutKey('s1') ? storedLayout : fallback),
      set: async () => undefined,
    },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
    worktrees: {
      list: async () => ({ state: 'ok', message: null, entries: [{ path: TOP, realPath: TOP, branch: 'feature/x', head: 'abc1234', detached: false, isMain: true, isCurrent: true, locked: false, lockReason: null, prunable: false, prunableReason: null, missing: false }] }),
    },
    changes: {
      status: () => status(),
      diff: async () => ({ kind: 'text', lines, added: 1, removed: 0 }),
      commit: async () => ({ ok: true }),
      push: async () => ({ ok: true }),
      commitAndPush: async () => ({ ok: true }),
    },
    files: {
      relativeTo: async (_s: ShellScopeDto, absolute: string) => (absolute.startsWith(TOP) ? absolute.slice(TOP.length + 1) : null),
      readPreview: async (_s: ShellScopeDto, rel: string) => {
        if (rel === FILE) return { kind: 'text', text: 'import x;\nconst x = load();\nreturn x;', size: 1, mtimeMs: 1 };
        throw new Error(`no such file: ${rel}`);
      },
      list: async () => [],
    },
  };
  return new Proxy({}, {
    get(_t, ns: string) {
      return new Proxy({}, {
        get(_u, method: string) {
          const own = handlers[ns]?.[method];
          if (own) return own;
          if (method.startsWith('on')) return () => () => undefined;
          return async () => undefined;
        },
      });
    },
  });
}

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}

beforeEach(() => {
  storedLayout = splitLayout;
  status = async () => ({ ...snapshot, entries: [entry, { ...entry, path: SECOND }] });
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  // jsdom has no media queries: the app asks for the reduced-motion and colour-scheme queries.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 600, top: 0, left: 0, right: 1200, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } satisfies DOMRect);
  (window as { seh?: unknown }).seh = stubSeh();
  // jsdom has no range boxes: a zero box lets the note field's placement run.
  rangeBoxOriginal = Range.prototype.getBoundingClientRect;
  Range.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) satisfies DOMRect;
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  Range.prototype.getBoundingClientRect = rangeBoxOriginal;
  window.getSelection()?.removeAllRanges();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as { seh?: unknown }).seh;
});

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

function button(label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label);
}

async function press(el: HTMLElement | undefined): Promise<void> {
  if (el === undefined) throw new Error('the element to press is not rendered');
  await act(async () => {
    el.click();
  });
  await settle();
}

// The side pane's kind switch is a tab list (Terminal | Files | Changes).
async function pressTab(label: string): Promise<void> {
  const tab = Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]')).find((t) => t.textContent?.trim() === label);
  await press(tab);
}

// Opens the session in Split through the palette, as the user does.
async function openSession(): Promise<void> {
  await press(button('Search'));
  const field = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (field === null) throw new Error('palette did not open');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'owner-task');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
  const row = [...container.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.querySelector('.palette__name')?.textContent === 'owner-task');
  if (row === undefined) throw new Error('no owner-task row');
  await act(async () => row.click());
  // The Changes refresh waits out its 500 ms debounce before the list shows.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 700));
  });
  await settle();
}

// Longer than the Changes refresh debounce (500 ms), with the frames the focus moves wait for.
async function wait(ms = 700): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
  await settle();
}

async function start(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
  await openSession();
}

async function keydown(target: EventTarget | null, init: KeyboardEventInit): Promise<void> {
  if (target === null) throw new Error('no key target');
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  });
  await wait(50);
}

async function key(name: 'ArrowLeft' | 'ArrowRight', shiftKey = false): Promise<void> {
  await keydown(document.activeElement, { key: name, shiftKey });
}

async function changesChord(): Promise<void> {
  await keydown(window, { code: 'KeyD', key: 'd', shiftKey: true, ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true }) });
}

function tab(label: string): HTMLElement {
  const found = Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]')).find((t) => t.textContent?.trim() === label);
  if (found === undefined) throw new Error(`no tab ${label}`);
  return found;
}

function selectedTab(): string | undefined {
  return container.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim();
}

function toggles(): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>('.changes-item__toggle'));
}

function open(): boolean[] {
  return toggles().map((t) => t.getAttribute('aria-expanded') === 'true');
}

async function chooseChanges(): Promise<void> {
  await press(tab(STRINGS.changes.title));
  await wait();
}

async function focus(el: HTMLElement | null | undefined): Promise<void> {
  if (!el) throw new Error('nothing to focus');
  await act(async () => el.focus());
}

describe('Changes: focus and arrow keys (092)', () => {
  it('clicking the tab focuses the first file row once the list has loaded, and again when already selected', async () => {
    await start();
    await chooseChanges();
    expect(document.activeElement).toBe(toggles()[0]);
    expect(toggles()[0].hasAttribute('data-chosen')).toBe(true);
    await focus(toggles()[1]);
    expect(toggles()[0].hasAttribute('data-chosen')).toBe(false);
    await chooseChanges();
    expect(document.activeElement).toBe(toggles()[0]);
  });

  it('the chord that switches to Changes or shows the pane focuses the first file row', async () => {
    await start();
    await changesChord();
    await wait();
    expect(document.activeElement).toBe(toggles()[0]);
    // Pressed on the focused row itself: the row passes on every key it does not use.
    await keydown(document.activeElement, { code: 'KeyD', key: 'd', shiftKey: true, ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true }) });
    expect(container.querySelector('.side-pane')).toBeNull();
    await changesChord();
    await wait();
    expect(document.activeElement).toBe(toggles()[0]);
  });

  it('a pointer press on the chosen row drops the ring mark', async () => {
    await start();
    await chooseChanges();
    await act(async () => {
      toggles()[0].dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    expect(toggles()[0].hasAttribute('data-chosen')).toBe(false);
    expect(container.querySelector('.side-pane')?.contains(document.activeElement)).toBe(true);
  });

  it('Right / Left act on the focused file only, and do nothing at the end state', async () => {
    await start();
    await chooseChanges();
    await key('ArrowRight');
    expect(open()).toEqual([true, false]);
    await key('ArrowRight');
    expect(open()).toEqual([true, false]);
    await key('ArrowLeft');
    await key('ArrowLeft');
    expect(open()).toEqual([false, false]);
    expect(selectedTab()).toBe(STRINGS.changes.title);
    expect(document.activeElement).toBe(toggles()[0]);
    await focus(container.querySelectorAll<HTMLElement>('.changes-item__path')[1]);
    await key('ArrowRight');
    expect(open()).toEqual([false, true]);
  });

  it('Shift+arrows expand and collapse all from a row, the pane bar, the header and the tab strip', async () => {
    await start();
    await chooseChanges();
    const places = [
      () => toggles()[0],
      () => container.querySelector<HTMLElement>('.changes-item__path'),
      () => button(STRINGS.changes.optionsLabel),
      () => container.querySelector<HTMLElement>('.changes-panel__head button.select__trigger'),
      () => button(STRINGS.changes.hide),
      () => tab(STRINGS.changes.title),
    ];
    for (const place of places) {
      await focus(place());
      const at = document.activeElement;
      await key('ArrowRight', true);
      expect(open()).toEqual([true, true]);
      await key('ArrowLeft', true);
      expect(open()).toEqual([false, false]);
      expect(selectedTab()).toBe(STRINGS.changes.title);
      expect(document.activeElement).toBe(at);
    }
  });

  it('arrowing through the tab strip passes over Changes and keeps focus on the strip', async () => {
    await start();
    await focus(container.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]'));
    await key('ArrowRight');
    await wait();
    expect(selectedTab()).toBe(STRINGS.changes.title);
    expect(document.activeElement).toBe(tab(STRINGS.changes.title));
    await key('ArrowRight');
    expect(selectedTab()).toBe(STRINGS.files.title);
  });

  it('while loading focus is on the Changes tab; Shift+arrows do nothing there', async () => {
    status = () => new Promise(() => undefined);
    await start();
    await press(tab(STRINGS.changes.title));
    await wait();
    expect(document.activeElement).toBe(tab(STRINGS.changes.title));
    await key('ArrowRight', true);
    expect(selectedTab()).toBe(STRINGS.changes.title);
  });

  it('does not pull focus into a list that loads after the user moved away', async () => {
    let resolve: (s: ChangesSnapshotDto) => void = () => undefined;
    status = () => new Promise((r) => (resolve = r));
    await start();
    await press(tab(STRINGS.changes.title));
    await wait();
    const hide = button(STRINGS.changes.hide);
    await focus(hide);
    await focus(tab(STRINGS.changes.title));
    await focus(hide);
    await act(async () => resolve(snapshot));
    await wait(100);
    expect(toggles().length).toBe(1);
    expect(document.activeElement).toBe(hide);
  });

  it('with nothing to list focus stays on the tab, also when a list appears later', async () => {
    let entries: ChangeEntryDto[] = [];
    status = async () => ({ ...snapshot, entries });
    await start();
    await chooseChanges();
    expect(document.activeElement).toBe(tab(STRINGS.changes.title));
    await key('ArrowLeft', true);
    expect(selectedTab()).toBe(STRINGS.changes.title);
    entries = [entry];
    await act(async () => window.dispatchEvent(new Event('focus')));
    await wait();
    expect(toggles().length).toBe(1);
    expect(document.activeElement).toBe(tab(STRINGS.changes.title));
  });

  it('leaves Shift+arrows to the commit message field and to selected text', async () => {
    status = async () => ({ ...snapshot, hasRemote: true, entries: [entry] });
    await start();
    await chooseChanges();
    await press(button(STRINGS.changes.optionsLabel));
    const keys = [...document.querySelectorAll('[role="menuitem"]')].map((i) => [i.querySelector('span')?.textContent, i.querySelector('.menu__key')?.textContent ?? null]);
    expect(keys.filter(([, key]) => key !== null)).toEqual([[STRINGS.changes.commit, 'C'], [STRINGS.changes.push, 'P']]);
    const commit = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((i) => i.textContent?.startsWith(STRINGS.changes.commit));
    await press(commit);
    const field = container.querySelector<HTMLTextAreaElement>('.changes-panel__form textarea');
    await focus(field);
    await key('ArrowRight', true);
    expect(open()).toEqual([false]);
    const range = document.createRange();
    range.selectNodeContents(container.querySelector('.changes-item__name') as Node);
    await focus(toggles()[0]);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    expect(window.getSelection()?.toString()).not.toBe('');
    await key('ArrowRight', true);
    expect(open()).toEqual([false]);
    // On the tab strip the keys still do not switch tabs.
    await focus(tab(STRINGS.changes.title));
    await key('ArrowRight', true);
    expect(selectedTab()).toBe(STRINGS.changes.title);
  });

  it('without a repository the tab keeps focus and no error is raised', async () => {
    status = async () => ({ ...snapshot, state: 'no-repo', entries: [] });
    await start();
    await chooseChanges();
    expect(document.activeElement).toBe(tab(STRINGS.changes.title));
    await key('ArrowRight', true);
    expect(selectedTab()).toBe(STRINGS.changes.title);
  });

  it('an error state keeps focus on the tab, and a list after "Try again" does not take it', async () => {
    status = async () => ({ ...snapshot, state: 'error', message: 'boom', entries: [] });
    await start();
    await chooseChanges();
    expect(document.activeElement).toBe(tab(STRINGS.changes.title));
    status = async () => snapshot;
    const retry = button(STRINGS.changes.tryAgain);
    await focus(retry);
    await press(retry);
    await wait();
    expect(toggles().length).toBe(1);
    expect(document.activeElement).not.toBe(toggles()[0]);
  });

  it('Cmd+` with no remembered element goes to the first file row', async () => {
    storedLayout = { ...splitLayout, kind: 'changes' };
    await start();
    await keydown(window, { code: 'Backquote', key: '`', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true }) });
    await wait(100);
    expect(document.activeElement).toBe(toggles()[0]);
  });

  it('the Worktrees row menu "Changes" puts focus on the worktree selector', async () => {
    storedLayout = { ...splitLayout, kind: 'worktrees' };
    await start();
    const trigger = container.querySelector<HTMLElement>('.worktrees-list button[aria-haspopup="menu"]');
    await focus(trigger);
    await keydown(trigger, { key: 'Enter' });
    await act(async () => {
      trigger?.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    });
    const item = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((i) => itemText(i) === STRINGS.changes.title);
    await keydown(item ?? null, { key: 'Enter' });
    await wait();
    expect(selectedTab()).toBe(STRINGS.changes.title);
    expect(document.activeElement).toBe(container.querySelector('.changes-panel__head button.select__trigger'));
  });
});
