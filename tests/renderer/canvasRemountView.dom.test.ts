// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Canvas, type CanvasProps } from '../../src/renderer/projects/Canvas';
import type { WorkspaceDto } from '../../src/shared/api';
import type { CanvasView } from '../../src/renderer/projects/canvasView';

// DOM tests (020 task 2): a focus request that is fresh for the mounting render (a session deleted as the last tile:
// the canvas mounts with the new request) still centres the frame. The stale-request case is handled in ProjectsView.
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
  vi.restoreAllMocks();
});

const workspace: WorkspaceDto = {
  id: 'ws-1',
  projectId: 'p-1',
  name: 'Alpha',
  harnessProfileId: 'h-1',
  directory: null,
  x: 800,
  y: 160,
  width: 784,
  height: 224,
  directoryMissing: false,
};

function props(overrides: Partial<CanvasProps>): CanvasProps {
  return {
    workspaces: [workspace],
    currentWorkspaceId: null,
    view: { panX: 120, panY: -40, zoom: 80 },
    onViewChange: vi.fn(),
    onGeometry: vi.fn(async () => undefined),
    onFrameAction: vi.fn(),
    onLayoutError: vi.fn(),
    onAnnounce: vi.fn(),
    profileName: () => 'Claude',
    selectedId: 'ws-1',
    onSelect: vi.fn(),
    focusRequest: null,
    sessions: { 'ws-1': [] },
    sessionsLoad: 'ready',
    onRetrySessions: vi.fn(),
    thumbnails: {},
    liveStatus: {},
    staleIds: {},
    unreadIds: [],
    workspaceStatus: {},
    costs: null,
    costError: false,
    onTileAction: vi.fn(),
    onNewSession: vi.fn(),
    startingIds: [],
    collapsed: [],
    onCollapsedChange: () => undefined,
    ...overrides,
  };
}

async function render(element: ReactElement): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
}

describe('canvas focus request in the mounting render', () => {
  it('centres the requested frame when the request arrives with the mount', async () => {
    const onViewChange = vi.fn<(view: CanvasView) => void>();
    await render(createElement(Canvas, props({ onViewChange, focusRequest: { id: 'ws-1', nonce: 7 } })));
    expect(onViewChange).toHaveBeenCalledTimes(1);
    const next = onViewChange.mock.calls[0][0];
    // Frame centre (1192, 272) at zoom 80 (scale 0.8) lands on the viewport centre; the viewport is 0 px in jsdom,
    // so the centre is (0, 0) and the pan is minus the scaled frame centre.
    expect(next.zoom).toBe(80);
    expect(next.panX).toBeCloseTo(-1192 * 0.8, 6);
    expect(next.panY).toBeCloseTo(-272 * 0.8, 6);
  });
});

// 022: a palette result for a workspace of another project sets the request before that project's frames are loaded.
describe('canvas focus request for a frame that loads later', () => {
  const other: WorkspaceDto = { ...workspace, id: 'ws-2', name: 'Beta', x: 2400, y: 1600, width: 400, height: 224 };

  it('waits for the frame, then centres and focuses it once and reports the request handled', async () => {
    const onViewChange = vi.fn<(view: CanvasView) => void>();
    const onFocusHandled = vi.fn<(nonce: number) => void>();
    const request = { id: 'ws-2', nonce: 31 };
    await render(createElement(Canvas, props({ onViewChange, onFocusHandled, focusRequest: request })));
    // ws-2 is not loaded yet: nothing moves and the request stays pending.
    expect(onViewChange).not.toHaveBeenCalled();
    expect(onFocusHandled).not.toHaveBeenCalled();

    await act(async () => {
      root?.render(createElement(Canvas, props({ onViewChange, onFocusHandled, focusRequest: request, workspaces: [workspace, other], sessions: { 'ws-1': [], 'ws-2': [] } })));
    });
    expect(onViewChange).toHaveBeenCalledTimes(1);
    const next = onViewChange.mock.calls[0][0];
    // Centre of ws-2 is (2600, 1712) at scale 0.8.
    expect(next.panX).toBeCloseTo(-2600 * 0.8, 6);
    expect(next.panY).toBeCloseTo(-1712 * 0.8, 6);
    expect(onFocusHandled).toHaveBeenCalledWith(31);
    expect(document.activeElement?.getAttribute('data-workspace-id')).toBe('ws-2');

    // A later change of the frames (a geometry save) does not replay the same request.
    const moved = { ...other, x: 2408 };
    await act(async () => {
      root?.render(createElement(Canvas, props({ onViewChange, onFocusHandled, focusRequest: request, workspaces: [workspace, moved], sessions: { 'ws-1': [], 'ws-2': [] } })));
    });
    expect(onViewChange).toHaveBeenCalledTimes(1);
    expect(onFocusHandled).toHaveBeenCalledTimes(1);
  });
});
