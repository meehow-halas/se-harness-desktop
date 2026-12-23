// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { insertText } from '../../src/renderer/files/filesModel';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { layoutKey, type PaneKind } from '../../src/renderer/shells/sessionLayout';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ProjectDto, type SessionDto, type WorkspaceDto } from '../../src/shared/api';
import { reviewNotesKey } from '../../src/shared/reviewNotes';
import type { SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { config, sehRepo, spec, tempDir, write } from '../fixtures/sehProject';

// 099 in the real ProjectsView, over the real main-process handlers and a real project folder.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: '/x' } as unknown as ProjectDto;
const backend = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false } as WorkspaceDto;
const session = { id: 's1', workspaceId: 'w1', harnessProfileId: 'h1', name: 'owner-task', status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null } as SessionDto;

let dir: string;
let repo: string;
let cwd: string;
let root: Root | null = null;
let container: HTMLDivElement;
let layout: { mode: string; modeOwn: boolean; kind: PaneKind; shellWidthPct: number; shellShown: boolean };
let pasted: string[];
let opened: string[];
let storedNotes: unknown;

function stubSeh(): unknown {
  const listeners = new Set<(event: SehTasksChangedEvent) => void>();
  const main = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void main.set(channel, listener) };
  registerSehTasksIpc(ipc, { rootFor: () => cwd, send: (event) => listeners.forEach((l) => l(event)) });
  const call = (channel: string) => async (...args: unknown[]) => main.get(channel)?.(undefined, ...args);
  const handlers: Record<string, Record<string, unknown>> = {
    projects: { list: async () => [shop], listWorkspaces: async () => [backend], archivedList: async () => [], archiveList: async () => [] },
    sessions: { list: async () => [session], hookStatuses: async () => [], thumbnails: async () => ({}) },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: { get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : key === reviewNotesKey('s1') ? storedNotes : fallback), set: async () => undefined },
    settings: { get: async (key: string, fallback?: unknown) => (key === layoutKey('s1') ? layout : fallback), set: async () => undefined },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
    shell: { openExternal: async (url: string) => void opened.push(url) },
    worktrees: { list: async () => ({ state: 'no-repo', message: null, entries: [] }) },
    tasks: {
      has: call(IPC.sehTasksHas),
      list: call(IPC.sehTasksList),
      readDoc: call(IPC.sehTasksReadDoc),
      watch: call(IPC.sehTasksWatch),
      unwatch: call(IPC.sehTasksUnwatch),
      onChanged: (listener: (event: SehTasksChangedEvent) => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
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

// The harness terminal is a fake that records what is pasted into it.
vi.mock('../../src/renderer/terminal/TerminalView', async (importOriginal) => {
  const react = await import('react');
  return {
    ...(await importOriginal<object>()),
    TerminalView: react.forwardRef((_props: unknown, ref) => {
      react.useImperativeHandle(ref, () => ({ focus: () => undefined, paste: (text: string) => pasted.push(text) }));
      return react.createElement('div');
    }),
  };
});

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}

beforeEach(() => {
  dir = tempDir();
  repo = sehRepo(dir);
  cwd = path.join(repo, 'frontend');
  layout = { mode: 'split', modeOwn: true, kind: 'shell', shellWidthPct: 50, shellShown: false };
  pasted = [];
  opened = [];
  storedNotes = undefined;
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 600, top: 0, left: 0, right: 1200, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  (window as unknown as { seh: unknown }).seh = stubSeh();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as unknown as { seh?: unknown }).seh;
  fs.rmSync(dir, { recursive: true, force: true });
});

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}

async function until(check: () => void): Promise<void> {
  const deadline = Date.now() + 8000;
  for (;;) {
    await settle();
    try {
      check();
      return;
    } catch (err) {
      if (Date.now() > deadline) throw err;
    }
  }
}

async function press(target: EventTarget, init: KeyboardEventInit): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  });
  await settle();
}

async function click(el: Element | null | undefined): Promise<void> {
  if (!el) throw new Error('nothing to click');
  await act(async () => (el as HTMLElement).click());
  await settle();
}

// jsdom reports no platform as a Mac: the Linux chord.
const chord = (): Promise<void> => press(window, { code: 'KeyX', ctrlKey: true, shiftKey: true });

async function openApp(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
}

async function openSession(): Promise<void> {
  await openApp();
  await click(container.querySelector('button[aria-label="Search"]'));
  const field = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (!field) throw new Error('no palette');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'owner-task');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
  await press(field, { key: 'Enter' });
}

const tabs = (): string[] => [...container.querySelectorAll('.side-pane [role="tablist"] [role="tab"]')].filter((t) => !t.closest('.tasks-doc')).map((t) => t.textContent?.trim() ?? '');
const selectedTab = (): string | undefined => container.querySelector('.side-pane__bar [role="tab"][aria-selected="true"]')?.textContent?.trim();
const rows = (): string[] => [...container.querySelectorAll('.tasks-list [role="treeitem"]')].map((r) => r.textContent ?? '');
const row = (text: string): HTMLElement | undefined => [...container.querySelectorAll<HTMLElement>('.tasks-list [role="treeitem"]')].find((r) => r.textContent?.includes(text));
const button = (text: string): HTMLButtonElement | undefined => [...container.querySelectorAll('button')].find((b) => b.textContent === text);

describe('the Tasks tab (099)', () => {
  it('opens by its chord as the last tab, lists the project of a subdirectory and hides again', async () => {
    await openSession();
    await chord();
    await until(() => expect(rows().length).toBeGreaterThan(0));
    expect(tabs().at(-1)).toBe('Tasks');
    expect(selectedTab()).toBe('Tasks');
    expect(rows()).toEqual(['Nowe1', '002-login Login screen', 'W toku1', '010-search Search box', 'Zrobione1', 'Archived1']);
    await until(() => expect(document.activeElement?.closest('.tasks-list')).not.toBeNull());
    await chord();
    expect(container.querySelector('.side-pane')).toBeNull();
  });

  it('shows a task, says why insert is off without a prompt file, and inserts the path as "Insert path into session" does, without Enter', async () => {
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    expect(container.textContent).toContain('Select a task to see its documents');
    await click(row('010-search'));
    await until(() => expect(container.querySelector('.files-preview')?.textContent).toContain('Body of Search box'));
    expect(button('Insert prompt')?.disabled).toBe(true);
    expect(container.textContent).toContain('No prompt file');
    await click(row('002-login'));
    await click(button('Insert prompt'));
    expect(pasted).toEqual([insertText([path.join(repo, 'docs/prompt/002-login.prompt.md')])]);
    expect(pasted[0].endsWith(' ')).toBe(true);
  });

  it('works by keyboard: headers open and close, Enter on a task inserts', async () => {
    await openSession();
    await chord();
    await until(() => expect(document.activeElement?.closest('.tasks-list')).not.toBeNull());
    await press(document.activeElement as Element, { key: 'End' });
    expect(document.activeElement?.textContent).toBe('Archived1');
    await press(document.activeElement as Element, { key: 'Enter' });
    expect(rows().at(-1)).toContain('000-old');
    await press(document.activeElement as Element, { key: 'Home' });
    await press(document.activeElement as Element, { key: 'ArrowDown' });
    await press(document.activeElement as Element, { key: 'Enter' });
    expect(pasted).toHaveLength(1);
  });

  it('follows the disk: a changed status moves the task, and a removed config gives the Terminal with a message', async () => {
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    await click(row('010-search'));
    act(() => row('010-search')?.focus());
    write(repo, 'docs/features/010-search.feature.md', spec('Search box', 'Nowe'));
    await until(() => expect(rows()[0]).toBe('Nowe2'));
    await until(() => expect(document.activeElement).toBe(row('010-search')));
    expect(row('010-search')?.getAttribute('aria-selected')).toBe('true');
    fs.rmSync(path.join(repo, 'harness.config.json'));
    await until(() => expect(selectedTab()).toBe('Terminal'));
    expect(tabs()).not.toContain('Tasks');
    expect(document.body.textContent).toContain('No harness.config.json in this directory, so there are no tasks.');
  });

  it('outside a seh directory shows a stored Tasks layout as Terminal silently, and the chord only says why', async () => {
    cwd = dir;
    layout = { ...layout, kind: 'tasks', shellShown: true };
    await openSession();
    await until(() => expect(selectedTab()).toBe('Terminal'));
    expect(tabs()).not.toContain('Tasks');
    expect(document.body.textContent).not.toContain('No harness.config.json');
    await chord();
    await until(() => expect(document.body.textContent).toContain('No harness.config.json in this directory, so there are no tasks.'));
    expect(selectedTab()).toBe('Terminal');
  });

  it('adds the tab when the config appears, and lists "Browse tasks" in the palette only then', async () => {
    cwd = path.join(dir, 'later');
    fs.mkdirSync(cwd);
    layout = { ...layout, shellShown: true };
    await openSession();
    const palette = async (): Promise<string[]> => {
      await click(container.querySelector('button[aria-label="Search"]'));
      const found = [...container.querySelectorAll('.palette [role="group"][aria-label="This session"] .palette__name')].map((n) => n.textContent ?? '');
      await press(container.querySelector('input[role="combobox"]') as Element, { key: 'Escape' });
      return found;
    };
    expect(await palette()).not.toContain('Browse tasks');
    write(cwd, 'harness.config.json', config());
    await until(() => expect(tabs()).toContain('Tasks'));
    const listed = await palette();
    expect(listed.indexOf('Browse tasks')).toBe(listed.indexOf('Browse artifacts') + 1);
  });

  it('on the canvas, the chord opens the selected project pane in a seh project', async () => {
    await openApp();
    await chord();
    await until(() => expect(rows().length).toBeGreaterThan(0));
    expect(selectedTab()).toBe('Tasks');
    expect(button('Insert prompt')).toBeUndefined();
    await until(() => expect(document.activeElement?.closest('.tasks-list')).not.toBeNull());
    await chord();
    expect(container.querySelector('.tasks-panel')).toBeNull();
  });

  it('says why Enter inserts nothing on a task without a prompt file', async () => {
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    await click(row('010-search'));
    await press(row('010-search') as Element, { key: 'Enter' });
    expect(pasted).toEqual([]);
    expect([...document.body.querySelectorAll('.toast, [role="status"], [role="alert"]')].map((n) => n.textContent).join(' ')).toContain('No prompt file');
  });

  it('on the canvas outside a seh project, the chord only says why', async () => {
    cwd = dir;
    await openApp();
    await chord();
    await until(() => expect(document.body.textContent).toContain('No harness.config.json in this directory, so there are no tasks.'));
    expect(container.querySelector('.side-pane')).toBeNull();
    expect(container.querySelector('.tasks-panel')).toBeNull();
  });

  it('runs "Browse tasks" from the palette, and inserts from the row menu', async () => {
    await openSession();
    await click(container.querySelector('button[aria-label="Search"]'));
    await until(() => expect([...container.querySelectorAll('.palette__name')].map((n) => n.textContent)).toContain('Browse tasks'));
    await click([...container.querySelectorAll('.palette__name')].find((n) => n.textContent === 'Browse tasks')?.closest('[role="option"]'));
    await until(() => expect(row('002-login')).toBeDefined());
    expect(selectedTab()).toBe('Tasks');
    await click(row('002-login'));
    await press(row('002-login') as Element, { key: 'F10', shiftKey: true });
    const item = [...document.body.querySelectorAll('[role="menuitem"]')].find((m) => m.textContent?.includes('Insert prompt'));
    await click(item);
    expect(pasted).toEqual([insertText([path.join(repo, 'docs/prompt/002-login.prompt.md')])]);
  });

  it('shows the tracker link and what is kept there', async () => {
    write(repo, 'harness.config.json', config({ tracker: { kind: 'jira', url: 'https://acme.atlassian.net/', write: { spec: true } } }));
    write(repo, 'docs/features/040-bound.feature.md', '---\ntitle: Bound\nstatus: Nowe\ntracker: ABC-7\n---\n');
    await openSession();
    await chord();
    await until(() => expect(row('040-bound')).toBeDefined());
    await click(row('040-bound'));
    await until(() => expect(container.textContent).toContain('The spec is kept in Jira'));
    await click(button('Open ABC-7'));
    expect(opened).toEqual(['https://acme.atlassian.net/browse/ABC-7']);
  });

  it('has its own states for no tasks and for a config that cannot be read', async () => {
    fs.rmSync(path.join(repo, 'docs'), { recursive: true });
    await openSession();
    await chord();
    await until(() => expect(container.textContent).toContain('No tasks yet. Specs in docs/features appear here.'));
    write(repo, 'harness.config.json', '{ nope');
    await until(() => expect(container.textContent).toContain("Can't read harness.config.json."));
    expect(button('Retry')).toBeDefined();
  });

  it('jumps to the document of a review note once: coming back to it leaves focus in the list', async () => {
    const absolutePath = path.join(repo, 'docs/prompt/002-login.prompt.md');
    storedNotes = [{ id: 'n1', text: 'check', refs: [{ path: 'docs/prompt/002-login.prompt.md', absolutePath, startLine: 1, endLine: 1, side: 'new', quote: [{ type: 'context', text: '# Prompt' }], codeChanged: false, kind: 'lines' }] }];
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    await click(container.querySelector('.review-bar__line button'));
    await click(container.querySelector('.review-bar__ref-button'));
    await until(() => expect(document.activeElement?.closest('.files-preview__content')).not.toBeNull());
    expect(container.querySelector('.files-preview')?.textContent).toContain('Implement login.');
    for (const key of ['010-search', '002-login']) {
      act(() => row(key)?.focus());
      await click(row(key));
    }
    await until(() => expect(container.querySelector('.files-preview')?.textContent).toContain('Implement login.'));
    await settle();
    expect(document.activeElement).toBe(row('002-login'));
  });
});
