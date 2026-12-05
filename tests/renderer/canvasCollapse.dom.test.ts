// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Canvas, type CanvasProps } from '../../src/renderer/projects/Canvas';
import type { FrameGeometryDto, WorkspaceDto } from '../../src/shared/api';

// DOM tests (020 task 2): a collapsed frame shows its header only; the header control toggles it; expanding gives the
// frame its height back and pushes the frame below it down with no overlap.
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

function workspace(id: string, x: number, y: number): WorkspaceDto {
  return {
    id,
    projectId: 'p-1',
    name: `Frame ${id}`,
    harnessProfileId: 'h-1',
    directory: null,
    x,
    y,
    width: 784,
    height: 224,
    directoryMissing: false,
  };
}

function props(overrides: Partial<CanvasProps>): CanvasProps {
  return {
    workspaces: [workspace('ws-1', 800, 160)],
    currentWorkspaceId: null,
    view: { panX: 0, panY: 0, zoom: 100 },
    onViewChange: vi.fn(),
    onGeometry: vi.fn(async (_id: string, _geometry: FrameGeometryDto) => undefined),
    onFrameAction: vi.fn(),
    onLayoutError: vi.fn(),
    onAnnounce: vi.fn(),
    profileName: () => 'Claude',
    selectedId: null,
    onSelect: vi.fn(),
    focusRequest: null,
    sessions: { 'ws-1': [], 'ws-2': [] },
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
    onCollapsedChange: vi.fn(),
    ...overrides,
  };
}

async function render(element: ReactElement): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
}

function frameEl(id: string): HTMLElement {
  const el = container.querySelector<HTMLElement>(`[data-workspace-id="${id}"]`);
  if (!el) throw new Error(`no frame ${id}`);
  return el;
}

describe('collapsible workspace frame', () => {
  it('draws a collapsed frame at header height with no tile area and an expand control', async () => {
    await render(createElement(Canvas, props({ collapsed: ['ws-1'] })));
    const frame = frameEl('ws-1');
    expect(frame.style.height).toBe('56px');
    expect(frame.querySelector('.frame-body')).toBeNull();
    const toggle = frame.querySelector<HTMLButtonElement>('.frame-collapse');
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(toggle?.getAttribute('aria-label')).toBe('Workspace tiles');
  });

  it('reports the collapse when the header control is pressed on an expanded frame', async () => {
    const onCollapsedChange = vi.fn<(ids: string[]) => void>();
    await render(createElement(Canvas, props({ onCollapsedChange })));
    const toggle = frameEl('ws-1').querySelector<HTMLButtonElement>('.frame-collapse');
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    await act(async () => {
      toggle?.click();
    });
    expect(onCollapsedChange).toHaveBeenCalledWith(['ws-1']);
  });

  it('has no resize handles while collapsed and keeps them when expanded', async () => {
    await render(createElement(Canvas, props({ collapsed: ['ws-1'] })));
    expect(frameEl('ws-1').querySelectorAll('.resize-handle')).toHaveLength(0);
    await render(createElement(Canvas, props({ collapsed: [] })));
    expect(frameEl('ws-1').querySelectorAll('.resize-handle').length).toBeGreaterThan(0);
  });

  it('moving a collapsed frame from the keyboard keeps its stored height', async () => {
    const onGeometry = vi.fn<(id: string, geometry: FrameGeometryDto) => Promise<void>>(async () => undefined);
    await render(createElement(Canvas, props({ collapsed: ['ws-1'], onGeometry })));
    await act(async () => {
      frameEl('ws-1').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true }));
    });
    // The stored height is 224; the drawn collapsed height (56) must not be saved in its place.
    expect(onGeometry).toHaveBeenCalledTimes(1);
    expect(onGeometry.mock.calls[0][1].height).toBe(224);
  });

  it('expanding sets a frame that is taller than its tiles to exactly the height its tiles need', async () => {
    const onGeometry = vi.fn<(id: string, geometry: FrameGeometryDto) => Promise<void>>(async () => undefined);
    const onCollapsedChange = vi.fn<(ids: string[]) => void>();
    await render(
      createElement(
        Canvas,
        props({
          workspaces: [{ ...workspace('ws-1', 800, 160), height: 600 }],
          collapsed: ['ws-1'],
          sessions: {},
          onGeometry,
          onCollapsedChange,
        }),
      ),
    );
    const toggle = frameEl('ws-1').querySelector<HTMLButtonElement>('.frame-collapse');
    await act(async () => {
      toggle?.click();
    });
    expect(onCollapsedChange).toHaveBeenCalledWith([]);
    // No tiles: one row, 224 px. The 600 px left from an earlier, taller layout is not kept.
    expect(onGeometry).toHaveBeenCalledWith('ws-1', { x: 800, y: 160, width: 784, height: 224 });
  });

  it('expanding asks for the collapsed set to change; main pushes the frames below down when the layout is read', async () => {
    const onGeometry = vi.fn<(id: string, geometry: FrameGeometryDto) => Promise<void>>(async () => undefined);
    const onCollapsedChange = vi.fn<(ids: string[]) => void>();
    await render(
      createElement(
        Canvas,
        props({
          workspaces: [workspace('ws-1', 800, 160), workspace('ws-2', 800, 300)],
          collapsed: ['ws-1'],
          onGeometry,
          onCollapsedChange,
        }),
      ),
    );
    const toggle = frameEl('ws-1').querySelector<HTMLButtonElement>('.frame-collapse');
    await act(async () => {
      toggle?.click();
    });
    expect(onCollapsedChange).toHaveBeenCalledWith([]);
    // The push-down (ws-1 regains its height, ws-2 moves below it) is stored by main on the next layout read, not here.
    expect(onGeometry).not.toHaveBeenCalled();
  });
});
