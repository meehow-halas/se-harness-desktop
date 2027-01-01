// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import { STRINGS } from '../../src/renderer/projects/strings';
import { layoutKey } from '../../src/renderer/shells/sessionLayout';
import type { ArchiveListGroupDto, ChangeEntryDto, ChangesSnapshotDto, DiffLineDto } from '../../src/shared/changes';
import { EMPTY_SNAPSHOT } from '../../src/shared/changes';
import type { ProjectDto, SessionDto, ShellScopeDto, WorkspaceDto } from '../../src/shared/api';

// DOM test (058/060): the review notes, their draft and the open composer are owned by ProjectsView, above the side
// pane. Here the notes are not saved (the store refuses), so only the in-memory owner can keep them: a side-pane kind
// change (Changes, Files, Terminal) and a return keep the list and the open composer's draft.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOP = '/var/repos/owner';
const FILE = 'src/app.ts';
const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: null } as unknown as ProjectDto;
const backend = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false } as WorkspaceDto;
const session = { id: 's1', workspaceId: 'w1', harnessProfileId: 'h1', name: 'owner-task', status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null } as SessionDto;
const entry: ChangeEntryDto = { path: FILE, origPath: null, letter: 'M', untracked: false, conflicted: false, added: 1, removed: 0 };
const snapshot: ChangesSnapshotDto = { ...EMPTY_SNAPSHOT, state: 'ok', message: null, branch: 'feature/x', upstream: null, hasRemote: false, operation: null, top: TOP, entries: [entry], uncommitted: 1 };
const lines: DiffLineDto[] = [
  { type: 'hunk', text: '@@ -1,2 +1,3 @@', oldLine: null, newLine: null },
  { type: 'context', text: 'import x;', oldLine: 1, newLine: 1 },
  { type: 'add', text: 'const x = load();', oldLine: null, newLine: 2 },
  { type: 'context', text: 'return x;', oldLine: 2, newLine: 3 },
];
const splitLayout = { mode: 'split', modeOwn: true, kind: 'changes', shellWidthPct: 50, shellShown: true };

let root: Root | null = null;
let saved: [string, unknown][] = [];
let container: HTMLDivElement;
let ambiguous: ((event: unknown) => void) | null = null;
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
      get: async (key: string, fallback?: unknown) => (key === layoutKey('s1') ? splitLayout : fallback),
      set: async (key: string, value: unknown) => {
        saved.push([key, value]);
      },
    },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
    changes: {
      status: async () => snapshot,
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
  handlers.tasks = {
    onAmbiguous: (listener: (event: unknown) => void) => {
      ambiguous = listener;
      return () => (ambiguous = null);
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
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  // jsdom has no media queries: the app asks for the reduced-motion and colour-scheme queries.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 600, top: 0, left: 0, right: 1200, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  (window as unknown as { seh: unknown }).seh = stubSeh();
  // jsdom has no range boxes: a zero box lets the note field's placement run.
  rangeBoxOriginal = Range.prototype.getBoundingClientRect;
  Range.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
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
  delete (window as unknown as { seh?: unknown }).seh;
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

// Selects the diff lines 2..3 and opens the note field with the chord.
async function openNoteField(): Promise<void> {
  const first = container.querySelector<HTMLElement>('.changes-diff__line[data-index="2"]');
  const last = container.querySelector<HTMLElement>('.changes-diff__line[data-index="3"]');
  if (first === null || last === null) throw new Error('diff lines not rendered');
  const range = document.createRange();
  range.setStartBefore(first);
  range.setEndAfter(last);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
  (document.activeElement as HTMLElement | null)?.blur();
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyL', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }), bubbles: true, cancelable: true }));
  });
  await settle();
}

async function typeInField(text: string): Promise<HTMLTextAreaElement> {
  const field = container.querySelector<HTMLTextAreaElement>('.review-composer textarea');
  if (field === null) throw new Error('the note field is not open');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  return field;
}

describe('ProjectsView owns the review notes above the side pane (060)', () => {
  it('keeps the note list and the open composer draft across side-pane kind changes and a return', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
    });
    await settle();
    await openSession();
    await press(button(STRINGS.changes.showDiff(FILE)));
    // A note is added (Cmd/Ctrl+Enter in the field).
    await openNoteField();
    const added = await typeInField('kept across kinds');
    await act(async () => {
      added.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true }), bubbles: true, cancelable: true }));
    });
    await settle();
    // A second note is only drafted: the field stays open with its text.
    await openNoteField();
    await typeInField('half written');
    await pressTab(STRINGS.changes.title);
    await pressTab(STRINGS.files.title);
    await pressTab(STRINGS.changes.title);
    expect(container.textContent).toContain(STRINGS.review.count(1));
    expect(container.querySelector<HTMLTextAreaElement>('.review-composer textarea')?.value).toBe('half written');
  });

  it('the palette action "Show review notes" expands the footer', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
    });
    await settle();
    await openSession();
    // The footer's expanded state is shared through this window event (footerExpanded.ts); the action sets it to true.
    const expanded: boolean[] = [];
    const onExpanded = (e: Event): void => {
      expanded.push((e as CustomEvent<boolean>).detail);
    };
    window.addEventListener('seh:review-footer-expanded', onExpanded);
    try {
      await press(button('Search'));
      const field = container.querySelector<HTMLInputElement>('input[role="combobox"]');
      if (field === null) throw new Error('palette did not open');
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'Show review notes');
        field.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await settle();
      const row = [...container.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.querySelector('.palette__name')?.textContent === 'Show review notes');
      if (row === undefined) throw new Error('no "Show review notes" row');
      await act(async () => row.click());
      await settle();
    } finally {
      window.removeEventListener('seh:review-footer-expanded', onExpanded);
    }
    expect(expanded).toEqual([true]);
  });
});

describe('a task key that several seh projects hold (112)', () => {
  it('is said in a message that stays and takes no focus', async () => {
    root = createRoot(container);
    act(() => root?.render(createElement(ToastProvider, null, createElement(ProjectsView))));
    await settle();
    const focused = document.activeElement;
    await act(async () => ambiguous?.({ sessionName: 'Claude 1', keys: [{ key: '001-login', projects: ['app', 'web'] }] }));
    await settle();
    expect(document.body.textContent).toContain('001-login is in app and web. Session "Claude 1" was not linked to it. Write app/001-login or web/001-login.');
    expect(document.activeElement).toBe(focused);
  });
});

// 133: the side pane splitter. The body is 1200 px wide from x=0, so a pointer at x gives the pane (1200 - x) / 12 %.
describe('session splitter drag tooltip (133)', () => {
  const tip = (): string | null => document.querySelector('.drag-tooltip')?.textContent ?? null;
  const splitter = (): HTMLElement => {
    const el = container.querySelector<HTMLElement>('[role="separator"].open-view__splitter');
    if (el === null) throw new Error('no splitter');
    return el;
  };
  const pointer = async (type: string, x = 0): Promise<void> => {
    await act(async () => void splitter().dispatchEvent(new MouseEvent(type, { clientX: x, clientY: 100, bubbles: true })));
  };
  const savedWidth = (): unknown => saved.filter(([k]) => k === layoutKey('s1')).map(([, v]) => (v as { shellWidthPct: number }).shellWidthPct).at(-1);

  beforeEach(async () => {
    saved = [];
    let captured = false;
    Object.assign(HTMLElement.prototype, {
      setPointerCapture: () => void (captured = true),
      hasPointerCapture: () => captured,
      releasePointerCapture: () => void (captured = false),
    });
    root = createRoot(container);
    await act(async () => root?.render(createElement(ToastProvider, null, createElement(ProjectsView))));
    await settle();
    await openSession();
  });

  it('shows the live percent only during the drag and stores exactly 50 when released near the middle', async () => {
    await pointer('pointermove', 840);
    expect(tip()).toBeNull();
    await pointer('pointerdown', 600);
    expect(tip()).toBeNull();
    await pointer('pointermove', 840);
    expect(tip()).toBe('30%');
    await pointer('pointermove', 1100); // past the 320 px minimum
    expect(tip()).toBe('27%');
    await pointer('pointerup', 840);
    expect(tip()).toBeNull();
    // The stored width starts at 50: move it away first, so that the snapped release writes.
    await pointer('pointerdown', 840);
    await pointer('pointermove', 840);
    await pointer('pointerup', 840);
    expect(savedWidth()).toBe(30);
    await pointer('pointerdown', 840);
    await pointer('pointermove', 628.8); // 47.6 %
    expect(tip()).toBe('50%');
    await pointer('pointerup', 628.8);
    expect(tip()).toBeNull();
    expect(savedWidth()).toBe(50);
  });

  it('shows nothing after an arrow key, and the step does not snap', async () => {
    await pointer('pointerdown', 600);
    await pointer('pointermove', 636); // 47 %
    await pointer('pointerup', 636);
    await act(async () => void splitter().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })));
    expect(savedWidth()).toBeCloseTo(52, 10);
    expect(tip()).toBeNull();
  });
});
