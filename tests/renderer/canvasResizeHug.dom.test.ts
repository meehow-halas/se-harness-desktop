// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { Canvas, type CanvasProps } from '../../src/renderer/projects/Canvas';

// A keyboard resize saves a frame that closes around its tiles (here none: one column, one row).
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('keyboard resize', () => {
  it('saves the hugged size, not the slack of the old frame', async () => {
    const onGeometry = vi.fn(async () => undefined);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const props: CanvasProps = {
      workspaces: [{ id: 'ws-1', projectId: 'p-1', name: 'Alpha', harnessProfileId: 'h-1', directory: null, x: 0, y: 0, width: 784, height: 560, directoryMissing: false }],
      currentWorkspaceId: null, view: { panX: 0, panY: 0, zoom: 100 }, onViewChange: vi.fn(),
      onGeometry, onFrameAction: vi.fn(), onLayoutError: vi.fn(), onAnnounce: vi.fn(),
      profileName: () => 'Claude', selectedId: 'ws-1', onSelect: vi.fn(), focusRequest: null, sessions: { 'ws-1': [] }, sessionsLoad: 'ready',
      onRetrySessions: vi.fn(), thumbnails: {}, liveStatus: {}, staleIds: {}, unreadIds: [], workspaceStatus: {}, costs: null,
      costError: false, onTileAction: vi.fn(), onNewSession: vi.fn(), startingIds: [], collapsed: [], onCollapsedChange: () => undefined,
    };
    await act(async () => root.render(createElement(Canvas, props)));
    const header = container.querySelector<HTMLElement>('.frame-header [tabindex], .frame-header[tabindex], .frame[tabindex]');
    if (!header) throw new Error('no focusable frame');
    await act(async () => {
      header.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, ctrlKey: true, bubbles: true }));
    });
    expect(onGeometry).toHaveBeenCalledWith('ws-1', { x: 0, y: 0, width: 272, height: 224 });
    act(() => root.unmount());
    container.remove();
  });
});
