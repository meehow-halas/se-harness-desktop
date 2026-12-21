// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArchiveProjectDialog } from '../../src/renderer/sessions/SessionDialogs';
import { ArchivedProjectsView } from '../../src/renderer/projects/ArchivedProjectsView';
import { ProjectDetailsView } from '../../src/renderer/projects/ProjectDetailsView';

// DOM tests (019): the dialog and the restore actions, with the IPC bridge replaced by a fake.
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
  // Effects and pending promises settle.
  await act(async () => {
    await Promise.resolve();
  });
}

function fakeBridge(projects: Record<string, unknown>): void {
  // Cost reads of the project details never settle here: the cost region is not under test.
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
  // Tabs are React Aria tabs (role=tab), the other controls are buttons; both are found by their name.
  const found = [...document.body.querySelectorAll<HTMLElement>('button, [role="tab"]')].find((b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label);
  if (!found) throw new Error(`no button "${label}" in ${document.body.innerHTML}`);
  return found;
}

async function click(el: HTMLElement): Promise<void> {
  await act(async () => {
    el.click();
    await Promise.resolve();
  });
}

describe('archive project dialog (019)', () => {
  const runningNames = Array.from({ length: 12 }, (_, i) => `Session ${i + 1}`);

  it('lists the first 10 running sessions, counts the rest, and focuses Cancel first', async () => {
    await render(
      createElement(ArchiveProjectDialog, {
        project: { id: 'p', name: 'Alpha' },
        runningNames,
        onArchived: () => undefined,
        onClose: () => undefined,
      }),
    );
    expect(document.body.textContent).toContain('12 running sessions will be stopped:');
    expect(document.body.textContent).toContain('Session 10');
    expect(document.body.textContent).not.toContain('Session 11');
    expect(document.body.textContent).toContain('and 2 more');
    expect(document.activeElement).toBe(button('Cancel'));
    expect(button('Archive project').className).not.toBe('destructive');
  });

  it('archives through the bridge and reports the counts', async () => {
    const archiveProject = vi.fn(async () => ({ workspaces: 1, sessions: 2 }));
    fakeBridge({ archiveProject });
    const onArchived = vi.fn();
    await render(createElement(ArchiveProjectDialog, { project: { id: 'p', name: 'Alpha' }, runningNames: [], onArchived, onClose: () => undefined }));

    await click(button('Archive project'));

    expect(archiveProject).toHaveBeenCalledWith('p');
    expect(onArchived).toHaveBeenCalledWith({ workspaces: 1, sessions: 2 });
  });

  it('a failed archive shows the reason in an alert, keeps the dialog open and offers Try again', async () => {
    fakeBridge({ archiveProject: vi.fn(async () => Promise.reject(new Error("Error invoking remote method 'projects:archive': Error: tmux refused"))) });
    const onArchived = vi.fn();
    await render(createElement(ArchiveProjectDialog, { project: { id: 'p', name: 'Alpha' }, runningNames: [], onArchived, onClose: () => undefined }));

    await click(button('Archive project'));

    const alert = document.body.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Could not archive "Alpha". tmux refused.');
    expect(onArchived).not.toHaveBeenCalled();
    expect(button('Try again')).toBeTruthy();
  });
});

describe('archived projects page (019)', () => {
  const archived = { id: 'p', name: 'Alpha', archivedAt: '2026-12-03T00:00:00.000Z', workspaces: 1, sessions: 2 };

  it('shows the empty state when nothing is archived', async () => {
    fakeBridge({ archivedList: vi.fn(async () => []) });
    await render(createElement(ArchivedProjectsView, { refreshKey: 0, onBack: () => undefined, onRestored: () => undefined, onToast: () => undefined }));
    expect(document.body.textContent).toContain('No archived projects. Projects you archive appear here.');
  });

  it('shows the error state with Retry when the list cannot load', async () => {
    fakeBridge({ archivedList: vi.fn(async () => Promise.reject(new Error('disk gone'))) });
    await render(createElement(ArchivedProjectsView, { refreshKey: 0, onBack: () => undefined, onRestored: () => undefined, onToast: () => undefined }));
    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain('Could not load archived projects. disk gone');
    expect(button('Retry')).toBeTruthy();
  });

  it('restores a project without confirmation and reports the result', async () => {
    const restoreProject = vi.fn(async () => ({ status: 'restored' as const, workspaces: 1, sessions: 2, moved: [] }));
    fakeBridge({ archivedList: vi.fn(async () => [archived]), restoreProject });
    const onRestored = vi.fn();
    await render(createElement(ArchivedProjectsView, { refreshKey: 0, onBack: () => undefined, onRestored, onToast: () => undefined }));
    expect(document.body.textContent).toContain('1 workspace, 2 sessions');

    await click(button('Restore Alpha'));

    expect(restoreProject).toHaveBeenCalledWith('p');
    expect(onRestored).toHaveBeenCalledWith({ id: 'p', name: 'Alpha' }, { status: 'restored', workspaces: 1, sessions: 2, moved: [] });
    // The restored row is gone, so focus is on the page heading (the parent moves it to the tree node).
    expect(document.activeElement?.textContent).toBe('Archived projects');
  });

  it('a failed restore keeps the row, says nothing was changed, and shows the alert', async () => {
    fakeBridge({
      archivedList: vi.fn(async () => [archived]),
      restoreProject: vi.fn(async () => Promise.reject(new Error('write failed'))),
    });
    await render(createElement(ArchivedProjectsView, { refreshKey: 0, onBack: () => undefined, onRestored: () => undefined, onToast: () => undefined }));

    await click(button('Restore Alpha'));

    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain('Could not restore "Alpha". write failed. Nothing was changed.');
    expect(button('Restore Alpha').disabled).toBe(false);
    expect(button('Try again')).toBeTruthy();
  });
});

describe('restore workspace in project details (019)', () => {
  it('a failed workspace restore shows the reason in an alert with Try again', async () => {
    fakeBridge({
      archiveList: vi.fn(async () => [
        {
          workspaceId: 'w1',
          workspaceName: 'Main',
          workspaceArchived: true,
          workspaceDeletedAt: '2026-12-03T00:00:00.000Z',
          sessions: [],
        },
      ]),
      restoreWorkspace: vi.fn(async () => Promise.reject(new Error("Error invoking remote method 'workspaces:restore': Error: Restore the project first."))),
    });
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
    expect(document.body.textContent).toContain('Main (archived workspace)');

    await click(button('Restore workspace Main'));

    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain('Could not restore "Main". Restore the project first. Nothing was changed.');
    expect(button('Try again')).toBeTruthy();
  });
});

// The archive list of project details (019 revision): collapsed groups, expand, filter, paging.
describe('archive list grouping (019 revision)', () => {
  const sessionRow = (i: number, status: string) => ({
    id: `s${i}`,
    name: `Run ${i}`,
    harnessName: 'Claude',
    status,
    exitCode: 0,
    archived: true,
    deletedAt: `2026-12-02T00:${String(i % 60).padStart(2, '0')}:00.000Z`,
    endedAt: null,
  });
  const groups = [
    {
      workspaceId: 'w1',
      workspaceName: 'Main',
      workspaceArchived: true,
      workspaceDeletedAt: '2026-12-03T00:00:00.000Z',
      sessions: Array.from({ length: 30 }, (_, i) => sessionRow(i, i % 2 === 0 ? 'exited' : 'killed')),
    },
    { workspaceId: 'w2', workspaceName: 'Side', workspaceArchived: false, workspaceDeletedAt: null, sessions: [sessionRow(99, 'lost')] },
  ];

  async function renderDetails() {
    fakeBridge({ archiveList: vi.fn(async () => groups) });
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

  const toggle = (name: string) => [...document.body.querySelectorAll('button')].find((b) => b.textContent?.includes(name) && b.getAttribute('aria-controls')) as HTMLButtonElement;

  it('shows one collapsed header per workspace with a status summary, and no rows until it is expanded', async () => {
    await renderDetails();
    expect(toggle('Main').getAttribute('aria-expanded')).toBe('false');
    expect(toggle('Main').textContent).toContain('30 sessions · 15 exited, 15 killed');
    expect(document.body.querySelector('table')).toBeNull();

    await click(toggle('Main'));

    expect(toggle('Main').getAttribute('aria-expanded')).toBe('true');
    expect(document.body.querySelectorAll('.archive-table__row').length).toBe(25);
  });

  it('shows the next page of a long group on request', async () => {
    await renderDetails();
    await click(toggle('Main'));

    await click(button('Show 5 more (5 left)'));

    expect(document.body.querySelectorAll('.archive-table__row').length).toBe(30);
    expect(document.body.querySelector('.archive-more')).toBeNull();
  });

  it('has three tabs, and the stored output opens in a dialog from a session row', async () => {
    await renderDetails();
    const tabs = [...document.body.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
    expect(tabs).toEqual(['Overview', 'Costs', 'Archive']);
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    (window as { seh: { projects: Record<string, unknown> } }).seh.projects.storedOutput = () => new Promise<never>(() => undefined);
    await click(toggle('Main'));
    await click(document.body.querySelector('.archive-row') as HTMLButtonElement);

    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Output of "Run 29"');
  });

  it('filters by name and hides groups with no match', async () => {
    await renderDetails();
    const search = document.body.querySelector('input[type="search"]') as HTMLInputElement;

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(search, 'run 99');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(document.body.textContent).not.toContain('Main');
    expect(toggle('Side')).toBeTruthy();
  });

  it('a filter with no match shows a message and a way to clear it', async () => {
    await renderDetails();
    const search = document.body.querySelector('input[type="search"]') as HTMLInputElement;

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(search, 'nothing matches this');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(document.body.textContent).toContain('No sessions match the filter.');
    await click(button('Clear filter'));
    expect(toggle('Main')).toBeTruthy();
  });
});

// Cost section of project details (019 review): archived rows are included by default.
describe('cost section default (019 review)', () => {
  it('asks for the breakdown with archived rows and shows Include archived checked', async () => {
    const breakdown = vi.fn(async () => ({ rows: [], total: undefined }));
    const pending = () => new Promise<never>(() => undefined);
    (window as { seh?: unknown }).seh = {
    artifacts: { exportCounts: async (owners: unknown[]) => owners.map(() => 1) },
      costs: { onChanged: () => () => undefined, breakdown, summary: pending },
      projects: {},
      uiState: { get: async (_k: string, f: unknown) => f, set: async () => undefined },
    };
    const { CostSection } = await import('../../src/renderer/projects/CostSection');
    await render(createElement(CostSection, { projectId: 'p' }));

    expect(breakdown).toHaveBeenCalledWith('p', true);
    const checkbox = document.body.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
  });
});
