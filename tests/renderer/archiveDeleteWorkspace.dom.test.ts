// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectDetailsView } from '../../src/renderer/projects/ProjectDetailsView';

// DOM tests (028): permanent delete of an archived workspace from the project Archive list, with the IPC bridge faked.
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
    worktrees: { list: async () => ({ state: 'ok', message: null, entries: [] }) },  // 061: the view's select reads the list
    projects: { listWorkspaces: async () => [], ...projects },  // SessionLimitSection lists the project's workspaces (025)
    sessions: { onChanged: () => () => undefined },  // ProjectDetailsView refreshes on session changes (045)
    settings: { get: async (_key: string, fallback: unknown) => fallback, set: async () => undefined },  // SessionLimitSection (025)
    uiState: { get: async (_key: string, fallback: unknown) => fallback, set: async () => undefined },
    costs: { onChanged: () => () => undefined, summary: pending, breakdown: pending },
  };
}

function button(label: string): HTMLButtonElement {
  const found = [...document.body.querySelectorAll<HTMLElement>('button, [role="tab"]')].find(
    (b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label,
  );
  if (!found) throw new Error(`no button "${label}" in ${document.body.innerHTML}`);
  return found as HTMLButtonElement;
}

async function click(el: HTMLElement): Promise<void> {
  await act(async () => {
    el.click();
    await Promise.resolve();
  });
}

const archivedGroup = {
  workspaceId: 'w1',
  workspaceName: 'Main',
  workspaceArchived: true,
  workspaceDeletedAt: '2026-12-03T00:00:00.000Z',
  sessions: [],
};
const liveGroup = { workspaceId: 'w2', workspaceName: 'Side', workspaceArchived: false, workspaceDeletedAt: null, sessions: [] };

async function renderDetails(groups: unknown[], extra: Record<string, unknown>) {
  fakeBridge({ archiveList: vi.fn(async () => groups), ...extra });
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
}

describe('permanent delete of an archived workspace (028)', () => {
  it('offers the trash button only for the archived workspace, with its name in the accessible name', async () => {
    await renderDetails([archivedGroup, liveGroup], {});

    expect(button('Delete workspace Main permanently')).toBeTruthy();
    expect(document.body.querySelector('[aria-label="Delete workspace Side permanently"]')).toBeNull();
  });

  it('opens the dialog with the counts, focuses Cancel, and Cancel deletes nothing', async () => {
    const deleteWorkspace = vi.fn(async () => ({ sessions: 2, archived: 1 }));
    await renderDetails([archivedGroup], {
      workspaceDeleteCounts: vi.fn(async () => ({ sessions: 2, archived: 1 })),
      deleteWorkspace,
    });

    await click(button('Delete workspace Main permanently'));

    expect(document.body.textContent).toContain('This permanently removes the workspace, 2 sessions (1 archived)');
    expect(document.body.textContent).toContain('This cannot be undone.');
    expect(document.body.textContent).toContain('The directory on disk is not touched.');
    expect(document.activeElement?.textContent).toBe('Cancel');

    await click(button('Cancel'));
    expect(deleteWorkspace).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain('Delete workspace "Main" permanently?');
  });

  it('a successful delete closes the dialog, reloads the list, and announces the deleted workspace', async () => {
    const archiveList = vi
      .fn()
      .mockResolvedValueOnce([archivedGroup, liveGroup])
      .mockResolvedValueOnce([liveGroup]);
    const deleteWorkspace = vi.fn(async () => ({ sessions: 0, archived: 0 }));
    await renderDetails([archivedGroup, liveGroup], {
      archiveList,
      workspaceDeleteCounts: vi.fn(async () => ({ sessions: 0, archived: 0 })),
      deleteWorkspace,
    });

    await click(button('Delete workspace Main permanently'));
    await click(button('Delete workspace permanently'));

    expect(deleteWorkspace).toHaveBeenCalledWith('w1');
    expect(document.body.querySelector('[role="status"]')?.textContent).toBe('Workspace "Main" deleted permanently.');
    expect(document.body.textContent).not.toContain('Delete workspace "Main" permanently?');
    expect(archiveList).toHaveBeenCalledTimes(2);
    // The deleted group's trash button is gone, so focus goes to the page heading (not back to the removed control).
    expect(document.activeElement?.tagName).toBe('H1');
    expect(document.activeElement?.textContent).toContain('Alpha');
  });

  it('a failed delete shows the reason with "Nothing was removed", offers Try again, and keeps the workspace listed', async () => {
    const deleteWorkspace = vi.fn(async () => Promise.reject(new Error("Error invoking remote method 'workspaces:delete-hard': Error: disk busy")));
    await renderDetails([archivedGroup], {
      workspaceDeleteCounts: vi.fn(async () => ({ sessions: 1, archived: 1 })),
      deleteWorkspace,
    });

    await click(button('Delete workspace Main permanently'));
    await click(button('Delete workspace permanently'));

    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not delete the workspace. disk busy. Nothing was removed.',
    );
    expect(button('Try again')).toBeTruthy();
    expect(button('Restore workspace Main')).toBeTruthy();
  });

  it('while counts load, the dialog says Counting… and confirm stays disabled', async () => {
    await renderDetails([archivedGroup], {
      workspaceDeleteCounts: vi.fn(() => new Promise<never>(() => undefined)),
      deleteWorkspace: vi.fn(),
    });

    await click(button('Delete workspace Main permanently'));

    expect(document.body.textContent).toContain('Counting…');
    expect(button('Delete workspace permanently').disabled).toBe(true);
  });

  it('when counts fail, the dialog shows the error with Retry, confirm stays disabled, and Retry reloads the counts', async () => {
    const workspaceDeleteCounts = vi
      .fn()
      .mockRejectedValueOnce(new Error('Error invoking remote method: counts failed'))
      .mockResolvedValueOnce({ sessions: 3, archived: 2 });
    await renderDetails([archivedGroup], { workspaceDeleteCounts, deleteWorkspace: vi.fn() });

    await click(button('Delete workspace Main permanently'));

    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain('Could not read the workspace data.');
    expect(button('Delete workspace permanently').disabled).toBe(true);

    await click(button('Retry'));

    expect(workspaceDeleteCounts).toHaveBeenCalledTimes(2);
    expect(document.body.textContent).toContain('2 archived');
    expect(button('Delete workspace permanently').disabled).toBe(false);
  });

  it('while the delete runs, the confirm button reads Deleting…, is aria-busy, and Cancel is blocked', async () => {
    await renderDetails([archivedGroup], {
      workspaceDeleteCounts: vi.fn(async () => ({ sessions: 1, archived: 1 })),
      deleteWorkspace: vi.fn(() => new Promise<never>(() => undefined)),
    });

    await click(button('Delete workspace Main permanently'));
    await click(button('Delete workspace permanently'));

    const confirm = button('Deleting…');
    expect(confirm.getAttribute('aria-busy')).toBe('true');
    expect(button('Cancel').disabled).toBe(true);
  });
});
