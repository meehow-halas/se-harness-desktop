// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { Canvas, type CanvasProps } from '../../src/renderer/projects/Canvas';

// 023: the zoom menu allows zooming out down to 25%.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function zoomMenu<T>(zoom: number, read: (items: Element[]) => T): Promise<T> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const props: CanvasProps = {
    workspaces: [], currentWorkspaceId: null, view: { panX: 0, panY: 0, zoom }, onViewChange: vi.fn(),
    onGeometry: vi.fn(async () => undefined), onFrameAction: vi.fn(), onLayoutError: vi.fn(), onAnnounce: vi.fn(),
    profileName: () => 'Claude', selectedId: null, onSelect: vi.fn(), focusRequest: null, sessions: {}, sessionsLoad: 'ready',
    onRetrySessions: vi.fn(), thumbnails: {}, liveStatus: {}, staleIds: {}, unreadIds: [], workspaceStatus: {}, costs: null,
    costError: false, onTileAction: vi.fn(), onNewSession: vi.fn(), startingIds: [], collapsed: [], onCollapsedChange: () => undefined,
  };
  await act(async () => root.render(createElement(Canvas, props)));
  const trigger = document.querySelector<HTMLButtonElement>(`button[aria-label="Zoom ${zoom}%"]`);
  await act(async () => trigger?.click());
  const result = read([...document.querySelectorAll('[role=menuitem]')]);
  act(() => root.unmount());
  document.body.innerHTML = '';
  return result;
}

const zoomOutDisabled = (zoom: number): Promise<boolean> =>
  zoomMenu(zoom, (items) => {
    const out = items.find((item) => item.textContent?.startsWith('Zoom out'));
    if (!out) throw new Error('no Zoom out item');
    return out.getAttribute('aria-disabled') === 'true' || out.hasAttribute('disabled');
  });

describe('canvas zoom range', () => {
  it('shows each shortcut on the line of its label', async () => {
    const rows = await zoomMenu(100, (items) => items.map((item) => [item.className, item.querySelector('.menu__detail')?.textContent ?? null]));
    for (const [className, chord] of rows.slice(0, 3)) {
      expect(chord).toBeTruthy();
      expect(className).toContain('menu__item--shortcut');
    }
    expect(rows[3]).toEqual(['menu__item', null]);
  });

  it('zoom out stays available at 50% and stops at 25%', async () => {
    expect(await zoomOutDisabled(50)).toBe(false);
    expect(await zoomOutDisabled(25)).toBe(true);
  });
});
