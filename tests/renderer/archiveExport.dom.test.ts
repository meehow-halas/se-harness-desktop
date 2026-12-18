// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArchivedProjectsView } from '../../src/renderer/projects/ArchivedProjectsView';

// 078: "Export artifacts…" on the archived project rows, with the bridge replaced by a fake.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement;
const projects = [
  { id: 'p1', name: 'Alpha', archivedAt: '2026-12-01T00:00:00.000Z', workspaces: 1, sessions: 2 },
  { id: 'p2', name: 'Bare', archivedAt: '2026-12-02T00:00:00.000Z', workspaces: 0, sessions: 0 },
];
let exportOwner: ReturnType<typeof vi.fn>;
let restoreProject: ReturnType<typeof vi.fn>;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  exportOwner = vi.fn(async () => ({ status: 'saved', name: 'artifacts-Alpha.zip' }));
  restoreProject = vi.fn();
  (window as { seh?: unknown }).seh = {
    projects: { archivedList: async () => projects, restoreProject },
    artifacts: { exportCounts: async (owners: { id: string }[]) => owners.map((o) => (o.id === 'p1' ? 3 : 0)), exportOwner },
  };
});
afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
});

const settle = (): Promise<void> => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const button = (label: string): HTMLButtonElement => document.body.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
async function mount(onToast = vi.fn()): Promise<ReturnType<typeof vi.fn>> {
  root = createRoot(container);
  await act(async () => root?.render(createElement(ArchivedProjectsView, { refreshKey: 0, onRestored: () => undefined, onToast })));
  await settle();
  return onToast;
}
const press = async (el: HTMLElement): Promise<void> => {
  await act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
  await settle();
};

describe('Archive view export (078)', () => {
  it('places "Export artifacts…" between Restore and Delete permanently and exports without restoring', async () => {
    const onToast = await mount();
    const row = (button('Export artifacts of Alpha').closest('li') as HTMLElement).querySelectorAll('button');
    expect(Array.from(row).map((b) => b.getAttribute('aria-label'))).toEqual(['Restore Alpha', 'Export artifacts of Alpha', 'Delete permanently Alpha']);
    await press(button('Export artifacts of Alpha'));
    expect(exportOwner).toHaveBeenCalledWith({ kind: 'project', id: 'p1' });
    expect(restoreProject).not.toHaveBeenCalled();
    expect(onToast).toHaveBeenCalledWith('Exported to artifacts-Alpha.zip', { timeoutMs: 5000 });
    expect(document.body.textContent).toContain('Alpha');
  });

  it('an owner without artifacts is aria-disabled and focusable, with the reason linked, and does not export', async () => {
    await mount();
    const bare = button('Export artifacts of Bare');
    expect(bare.getAttribute('aria-disabled')).toBe('true');
    expect(bare.disabled).toBe(false);
    expect(document.getElementById(bare.getAttribute('aria-describedby') as string)?.textContent).toBe('No artifacts to export');
    await press(bare);
    expect(exportOwner).not.toHaveBeenCalled();
  });

  it('a failure shows an alert on the row with Try again that repeats the same owner; cancelling shows nothing', async () => {
    const onToast = await mount();
    exportOwner.mockRejectedValueOnce(new Error("Error invoking remote method 'x': Error: disk full"));
    await press(button('Export artifacts of Alpha'));
    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain('disk full');
    exportOwner.mockResolvedValueOnce({ status: 'cancelled' });
    const again = Array.from(document.body.querySelectorAll('button')).find((b) => b.textContent === 'Try again') as HTMLElement;
    await press(again);
    expect(exportOwner).toHaveBeenCalledTimes(2);
    expect(exportOwner).toHaveBeenLastCalledWith({ kind: 'project', id: 'p1' });
    expect(document.body.querySelector('[role="alert"]')).toBeNull();
    expect(onToast).not.toHaveBeenCalled();
  });
});
