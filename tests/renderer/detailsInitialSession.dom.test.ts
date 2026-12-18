// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectDetailsView } from '../../src/renderer/projects/ProjectDetailsView';
import { UI_STRINGS } from '../../src/renderer/ui/strings';

// DOM test (006 D15, 014): a session opened from its button shows its output once; closing the dialog keeps it closed.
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

const session = {
  id: 's1',
  name: 'Run 1',
  harnessName: 'Claude',
  status: 'exited' as const,
  exitCode: 0,
  archived: false,
  deletedAt: null,
  endedAt: '2026-12-02T00:00:00.000Z',
};

function fakeBridge(): void {
  const pending = () => new Promise<never>(() => undefined);
  (window as { seh?: unknown }).seh = {
    artifacts: { exportCounts: async (owners: unknown[]) => owners.map(() => 1) },
    projects: {
      archiveList: vi.fn(async () => [
        { workspaceId: 'w1', workspaceName: 'Main', workspaceArchived: false, workspaceDeletedAt: null, sessions: [session] },
      ]),
      storedOutput: vi.fn(async () => null),
      listWorkspaces: async () => [],
    },
    sessions: { onChanged: () => () => undefined, onAutoArchived: () => () => undefined },
    settings: { get: async (_key: string, fallback: unknown) => fallback, set: async () => undefined },
    uiState: { get: async (_key: string, fallback: unknown) => fallback, set: async () => undefined },
    costs: { onChanged: () => () => undefined, summary: pending, breakdown: pending },
  };
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

function dialogTitles(): string[] {
  return [...document.body.querySelectorAll('.modal__title')].map((el) => el.textContent ?? '');
}

describe('details view opened from a session button (014)', () => {
  it('closing the output dialog keeps it closed', async () => {
    fakeBridge();
    root = createRoot(container);
    await act(async () => {
      root?.render(
        createElement(ProjectDetailsView, {
          project: { id: 'p', name: 'Alpha' },
          initialSessionId: 's1',
          onBack: () => undefined,
          onAction: () => undefined,
          onWorkspaceRestored: () => undefined,
          onToast: () => undefined,
        }),
      );
    });
    await flush();
    expect(dialogTitles()).toEqual(['Output of "Run 1"']);

    const close = document.body.querySelector<HTMLButtonElement>(`button[aria-label="${UI_STRINGS.close}"]`);
    expect(close).not.toBeNull();
    await act(async () => {
      close?.click();
    });
    await flush();
    await flush();
    expect(dialogTitles()).toEqual([]);
  });
});
