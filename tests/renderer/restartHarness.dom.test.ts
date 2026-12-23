// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { menuActionsFor, openViewActionsFor, rowMenuItems, sidebarActionPlan } from '../../src/renderer/sessions/sessionMenu';
import type { ProjectDto, SessionDto, SessionStatusDto, WorkspaceDto } from '../../src/shared/api';

// 087: Restart harness in the session menus, its confirmation, and what the window shows during and after the call.
// The IPC bridge is faked: `rows` is what main would list, `restart` is the one call under test.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop: ProjectDto = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: null, directoryMissing: false };
const backend: WorkspaceDto = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false };
const live: SessionDto = { id: 's1', workspaceId: 'w1', harnessProfileId: 'h1', name: 'task', status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null, resumable: false, restartable: true };
const killed: SessionDto = { ...live, status: 'killed', resumable: true, restartable: false };

let root: Root | null = null;
let container: HTMLDivElement;
let rows: SessionDto[];
let changed: () => void;
let settleRestart: { resolve(s: SessionDto): void; reject(e: Error): void };
let restart: Mock<() => Promise<SessionDto>>;
let resume: Mock<() => Promise<SessionDto>>;
let attaches: number;
let stored: Record<string, unknown> = {};

function stubSeh(): unknown {
  const handlers: Record<string, Record<string, unknown>> = {
    projects: { list: async () => [shop], listWorkspaces: async () => [backend], archivedList: async () => [], archiveList: async () => [] },
    sessions: {
      list: async () => rows,
      hookStatuses: async () => [],
      thumbnails: async () => ({}),
      onChanged: (listener: () => void) => {
        changed = listener;
        return () => undefined;
      },
      open: async () => {
        attaches += 1;
      },
      restart,
      resume,
    },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: { get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : (stored[key] ?? fallback)), set: async () => undefined },
    settings: { get: async (_key: string, fallback?: unknown) => fallback, set: async () => undefined },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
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
  rows = [live];
  attaches = 0;
  stored = {};
  restart = vi.fn(() => new Promise<SessionDto>((resolve, reject) => (settleRestart = { resolve, reject })));
  resume = vi.fn(async () => {
    throw new Error("Error invoking remote method 'sessions:resume': Error: Claude is not found on this machine.");
  });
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
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as unknown as { seh?: unknown }).seh;
});

async function settle(): Promise<void> {
  for (let i = 0; i < 8; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
}

async function render(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
}

async function press(el: Element | null | undefined): Promise<void> {
  if (!el) throw new Error('the element to press is not rendered');
  await act(async () => {
    (el as HTMLElement).focus();
    (el as HTMLElement).click();
  });
  await settle();
}

const menuItems = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')];
const item = (label: string): HTMLElement | undefined => menuItems().find((m) => m.textContent?.startsWith(label));
const dialog = (): HTMLElement | null => document.body.querySelector('[role="dialog"]');
const dialogButton = (name: string): HTMLButtonElement | undefined =>
  [...(dialog()?.querySelectorAll('button') ?? [])].find((b) => (b.querySelector('.button-stack > :not([aria-hidden="true"])') ?? b).textContent?.trim() === name);
const confirmButton = (): HTMLButtonElement => dialog()?.querySelector<HTMLButtonElement>('button.destructive') as HTMLButtonElement;
const tileMenu = (): HTMLElement | null => container.querySelector('article.session-tile [aria-label="Session actions: task"]');
const viewMenu = (): HTMLElement | null => container.querySelector('button.open-view__menu');
const alerts = (): string[] => [...document.body.querySelectorAll('[role="alert"]')].map((a) => a.textContent ?? '');

async function confirmFromTile(): Promise<HTMLElement> {
  const opener = tileMenu() as HTMLElement;
  await press(opener);
  await press(item('Restart harness…'));
  await press(confirmButton());
  // The tile menu gives focus back to the tile itself.
  return container.querySelector<HTMLElement>('button.session-tile__open') as HTMLElement;
}

async function openView(): Promise<void> {
  await press(tileMenu());
  await press(item('Open'));
}

describe('restart harness menu item (087)', () => {
  it('sits directly before End session in the tile, tree row and open view menus', () => {
    for (const actions of [menuActionsFor('running', 0, false, true), openViewActionsFor('running', 0, false, true)]) {
      expect(actions.indexOf('restart')).toBe(actions.indexOf('end') - 1);
    }
    const labels = rowMenuItems(live, () => undefined).map((i) => i.label);
    expect(labels.indexOf('Restart harness…')).toBe(labels.indexOf('End session…') - 1);
    // A tree row runs it on its own session and leaves the open one alone.
    expect(sidebarActionPlan('restart', 'B', 'A')).toBe('model');
  });

  it('is missing without the restartable flag, whatever the status', () => {
    for (const status of ['running', 'exited', 'killed', 'lost'] as SessionStatusDto[]) {
      expect(menuActionsFor(status, 0, true, false)).not.toContain('restart');
      expect(rowMenuItems({ ...live, status, restartable: undefined }, () => undefined).map((i) => i.key)).not.toContain('restart');
    }
  });
});

describe('restart harness in the window (087)', () => {
  it('asks first with focus on Cancel, and Cancel or Esc restarts nothing', async () => {
    await render();
    await press(tileMenu());
    await press(item('Restart harness…'));
    expect(dialog()?.textContent).toContain('Restart harness in "task"?');
    expect(document.activeElement?.textContent).toBe('Cancel');
    await press(dialogButton('Cancel'));
    expect(dialog()).toBeNull();
    await press(tileMenu());
    await press(item('Restart harness…'));
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    await settle();
    expect(dialog()).toBeNull();
    expect(restart).not.toHaveBeenCalled();
  });

  it('while it runs: busy, not dismissable, and the session is not shown as ended', async () => {
    await render();
    await openView();
    await press(viewMenu());
    await press(item('Restart harness…'));
    await press(confirmButton());
    // Main ends the row and says so before the new process exists.
    rows = [killed];
    await act(async () => changed());
    await settle();
    expect(dialogButton('Restarting…')?.getAttribute('aria-busy')).toBe('true');
    expect(dialogButton('Cancel')?.disabled).toBe(true);
    expect(dialog()?.querySelector<HTMLButtonElement>('button[aria-label="Close"]')?.disabled).toBe(true);
    // A click outside the dialog.
    await press(document.body.querySelector('.modal-backdrop'));
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(dialog()).not.toBeNull();
    expect(container.querySelector('.open-view__banner')).toBeNull();
    expect(restart).toHaveBeenCalledTimes(1);
  });

  it('success closes the dialog, announces it, returns focus to the opener and leaves the canvas', async () => {
    await render();
    const opener = await confirmFromTile();
    await act(async () => settleRestart.resolve(live));
    await settle();
    expect(dialog()).toBeNull();
    expect(container.textContent).toContain('Harness restarted: task');
    expect(document.activeElement).toBe(opener);
    expect(container.querySelector('button.open-view__menu')).toBeNull();
  });

  it('success attaches the open view to the new process and keeps focus on the opener', async () => {
    await render();
    await openView();
    const before = attaches;
    await press(viewMenu());
    await press(item('Restart harness…'));
    await press(confirmButton());
    await act(async () => settleRestart.resolve(live));
    await settle();
    expect(attaches).toBe(before + 1);
    expect(document.activeElement).toBe(viewMenu());
    // Only that one mount keeps the focus: a later attach takes it again (here after the view is reopened).
    await press([...container.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.startsWith('Back') || b.textContent?.includes('Back')));
    await openView();
    expect(document.activeElement?.closest('.terminal-view')).not.toBeNull();
  });

  it('a failed stop stays in the dialog with the reason and Try again', async () => {
    await render();
    await confirmFromTile();
    await act(async () => settleRestart.reject(new Error("Error invoking remote method 'sessions:restart': Error: The process is still running.")));
    await settle();
    expect(alerts()).toContain('Could not restart the harness. The process is still running.');
    expect(dialogButton('Try again')?.disabled).toBe(false);
    await press(dialogButton('Try again'));
    expect(restart).toHaveBeenCalledTimes(2);
  });

  it('a session that ended by itself disables the confirm button', async () => {
    await render();
    await press(tileMenu());
    await press(item('Restart harness…'));
    rows = [{ ...live, status: 'exited', exitCode: 0, restartable: false }];
    await act(async () => changed());
    await settle();
    expect(alerts()).toContain('This session is no longer running.');
    expect(confirmButton().disabled).toBe(true);
    expect(dialogButton('Cancel')?.disabled).toBe(false);
  });

  it('a failed start opens the view with focus on Resume and keeps its reason until the next resume', async () => {
    await render();
    await confirmFromTile();
    rows = [killed];
    await act(async () => settleRestart.reject(new Error("Error invoking remote method 'sessions:restart': Error: Claude is not found on this machine.")));
    await settle();
    const text = 'Could not restart the harness: Claude is not found on this machine. Use Resume to try again.';
    expect(dialog()).toBeNull();
    expect(alerts()).toContain(text);
    expect(document.activeElement?.textContent).toBe('Resume');
    // Closed and opened again: still there.
    await press(container.querySelector('button[aria-label^="Back"]') ?? [...container.querySelectorAll('button')].find((b) => b.textContent?.includes('Back')));
    await openView();
    expect(alerts()).toContain(text);
    // The next resume replaces it with its own failure, in the wording for a killed session.
    await press([...container.querySelectorAll('button')].find((b) => b.textContent === 'Resume'));
    expect(alerts()).not.toContain(text);
    expect(alerts()).toContain('Could not resume this session: Claude is not found on this machine. Use Resume to try again.');
  });
});

// 097: a menu key in the session menus, through the whole window.
describe('session menu keys in the window (097)', () => {
  async function key(letter: string): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', { key: letter, code: `Key${letter.toUpperCase()}`, bubbles: true, cancelable: true });
    await act(async () => {
      document.activeElement?.dispatchEvent(event);
    });
    await settle();
    window.dispatchEvent(new KeyboardEvent('keyup', { code: `Key${letter.toUpperCase()}` }));
    return event;
  }

  async function menuOfOtherRow(): Promise<void> {
    rows = [live, { ...live, id: 's2', name: 'other' }];
    stored = { 'projects.expanded': ['p1'], 'projects.expandedWorkspaces': ['w1'] };
    await render();
    await openView();
    const row = [...container.querySelectorAll<HTMLElement>('[role="treeitem"]')].find((r) => r.textContent === 'other');
    await act(async () => {
      row?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }));
    });
    await settle();
  }

  it('R renames the row session, not the open one, and types nothing into the field', async () => {
    await menuOfOtherRow();
    const event = await key('r');
    expect(event.defaultPrevented).toBe(true);
    expect(dialog()?.querySelector('input')?.value).toBe('other');
  });

  it('A asks before archiving and does not confirm', async () => {
    await menuOfOtherRow();
    await key('a');
    expect(dialog()?.textContent).toContain('other');
    expect(dialog()?.textContent).toMatch(/archive/i);
    expect(menuItems()).toEqual([]);
  });
});
