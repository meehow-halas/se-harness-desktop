// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectDetailsView } from '../../src/renderer/projects/ProjectDetailsView';

// DOM tests (048): the Archive tab's Restore and Delete permanently per archived session, with the IPC bridge faked.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  vi.restoreAllMocks();
});

async function render(element: ReactElement): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

function fakeBridge(projects: Record<string, unknown>): void {
  const pending = () => new Promise<never>(() => undefined);
  (window as { seh?: unknown }).seh = {
    artifacts: { exportCounts: async (owners: unknown[]) => owners.map(() => 1) },
    projects: { listWorkspaces: async () => [], ...projects },
    sessions: { onChanged: () => () => undefined, onAutoArchived: () => () => undefined },
    settings: { get: async (_key: string, fallback: unknown) => fallback, set: async () => undefined },
    uiState: { get: async (_key: string, fallback: unknown) => fallback, set: async () => undefined },
    costs: { onChanged: () => () => undefined, summary: pending, breakdown: pending },
  };
}

function button(label: string): HTMLButtonElement {
  const found = [...document.body.querySelectorAll<HTMLElement>('button, [role="tab"]')].find((b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label);
  if (!found) throw new Error(`no button "${label}"`);
  return found as HTMLButtonElement;
}

async function click(el: HTMLElement): Promise<void> {
  await act(async () => {
    el.click();
  });
  await act(async () => {
    await Promise.resolve();
  });
}

const sessionRow = (id: string, name: string) => ({
  id,
  name,
  harnessName: 'Claude',
  status: 'exited',
  exitCode: 0,
  archived: true,
  deletedAt: '2026-12-02T09:00:00.000Z',
  endedAt: null,
});

function groups(workspaceArchived: boolean) {
  return [
    {
      workspaceId: 'w1',
      workspaceName: 'Main',
      workspaceArchived,
      workspaceDeletedAt: workspaceArchived ? '2026-12-03T00:00:00.000Z' : null,
      sessions: [sessionRow('s1', 'Run 1')],
    },
  ];
}

async function renderArchive(archiveGroups: ReturnType<typeof groups>, projects: Record<string, unknown> = {}): Promise<void> {
  fakeBridge({ archiveList: vi.fn(async () => archiveGroups), ...projects });
  await render(
    createElement(ProjectDetailsView, {
      project: { id: 'p', name: 'Alpha' },
      initialSessionId: null,
      onBack: () => undefined,
      onAction: () => undefined,
      onWorkspaceRestored: () => undefined,
      onToast: () => undefined,
    }),
  );
  await click(button('Archive'));
  // Expand the workspace group so its rows render.
  const toggle = [...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes('Main') && b.getAttribute('aria-controls')) as HTMLButtonElement;
  await click(toggle);
}

describe('archived session actions in the Archive tab (048)', () => {
  it('a row in a live workspace has Restore and Delete permanently, both named after the session', async () => {
    await renderArchive(groups(false));
    expect(button('Restore session Run 1')).toBeTruthy();
    expect(button('Delete session Run 1 permanently')).toBeTruthy();
  });

  it('078: the row has "Export artifacts of session" before Delete, also when Restore is hidden by an archived workspace', async () => {
    for (const archivedWorkspace of [false, true]) {
      await renderArchive(groups(archivedWorkspace));
      const labels = Array.from(button('Export artifacts of session Run 1').parentElement?.querySelectorAll('button') ?? []).map((b) => b.getAttribute('aria-label'));
      expect(labels.indexOf('Export artifacts of session Run 1')).toBeGreaterThanOrEqual(0);
      expect(labels.indexOf('Export artifacts of session Run 1')).toBeLessThan(labels.indexOf('Delete session Run 1 permanently'));
      expect(Boolean(document.querySelector('[aria-label="Export artifacts of workspace Main"]'))).toBe(archivedWorkspace);
    }
  });

  it('a row in an archived workspace has Delete permanently but no Restore', async () => {
    await renderArchive(groups(true));
    expect(document.querySelector('[aria-label="Restore session Run 1"]')).toBeNull();
    expect(button('Delete session Run 1 permanently')).toBeTruthy();
  });

  it('Restore runs without a dialog and reports the restored session', async () => {
    const restoreSession = vi.fn(async () => ({ status: 'restored' as const }));
    await renderArchive(groups(false), { restoreSession });
    await click(button('Restore session Run 1'));
    expect(restoreSession).toHaveBeenCalledWith('s1');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).toContain('Session "Run 1" restored to Main.');
  });

  it('a failed Restore keeps the row and shows the reason in an alert', async () => {
    const restoreSession = vi.fn(async () => {
      throw new Error('The workspace is archived. Restore the workspace first.');
    });
    await renderArchive(groups(false), { restoreSession });
    await click(button('Restore session Run 1'));
    const alert = document.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Could not restore "Run 1"');
    expect(alert?.textContent).toContain('Nothing was changed.');
    expect(button('Restore session Run 1')).toBeTruthy();
  });

  it('the row date says "archived", not "deleted"', async () => {
    await renderArchive(groups(false));
    const date = document.querySelector('.archive-date')?.textContent ?? '';
    expect(date.startsWith('archived ')).toBe(true);
    expect(date).not.toContain('deleted');
  });

  it('Delete permanently opens a destructive dialog with Cancel focused, and Cancel deletes nothing', async () => {
    const deleteSessionPermanently = vi.fn(async () => ({ output: 1, turns: 0, usage: 0 }));
    await renderArchive(groups(false), { deleteSessionPermanently });
    await click(button('Delete session Run 1 permanently'));
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Delete session "Run 1" permanently?');
    expect(dialog?.textContent).toContain('cannot be undone');
    expect(document.activeElement?.textContent?.trim()).toBe('Cancel');
    const confirm = button('Delete permanently');
    expect(confirm.className).toContain('destructive');
    await click(button('Cancel'));
    expect(deleteSessionPermanently).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('confirming calls the bridge with the session id and removes the row', async () => {
    const deleteSessionPermanently = vi.fn(async () => ({ output: 1, turns: 0, usage: 0 }));
    await renderArchive(groups(false), { deleteSessionPermanently });
    await click(button('Delete session Run 1 permanently'));
    await click(button('Delete permanently'));
    expect(deleteSessionPermanently).toHaveBeenCalledWith('s1');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.textContent).toContain('Session "Run 1" deleted permanently.');
  });

  it('a failed permanent delete keeps the dialog open with the reason and the session stays archived', async () => {
    const deleteSessionPermanently = vi.fn(async () => {
      throw new Error('The session is running');
    });
    await renderArchive(groups(false), { deleteSessionPermanently });
    await click(button('Delete session Run 1 permanently'));
    await click(button('Delete permanently'));
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.querySelector('[role="alert"]')?.textContent).toContain('The session stays archived.');
    expect(button('Try again')).toBeTruthy();
  });
});
