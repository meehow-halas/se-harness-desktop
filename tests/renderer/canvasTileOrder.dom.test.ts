// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Canvas, type CanvasProps } from '../../src/renderer/projects/Canvas';
import { sessionsNewestFirst } from '../../src/renderer/projects/treeModel';
import type { SessionDto, WorkspaceDto } from '../../src/shared/api';

// DOM test (119): a frame's tiles are in the sidebar's order, newest first, in the DOM (so on screen, Tab and screen
// readers), and a new tile leaves the focused one focused.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container.remove();
});

const frame = { id: 'ws-1', projectId: 'p-1', name: 'Frame', harnessProfileId: 'h-1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false } as WorkspaceDto;
const session = (id: string, createdAt: string): SessionDto => ({ id, workspaceId: 'ws-1', harnessProfileId: 'h-1', name: id, status: 'running', exitCode: null, createdAt, endedAt: null }) as SessionDto;

async function render(sessions: SessionDto[]): Promise<void> {
  const props: CanvasProps = {
    workspaces: [frame],
    currentWorkspaceId: null,
    view: { panX: 0, panY: 0, zoom: 100 },
    onViewChange: () => undefined,
    onGeometry: async () => undefined,
    onFrameAction: () => undefined,
    onLayoutError: () => undefined,
    onAnnounce: () => undefined,
    profileName: () => 'Claude',
    selectedId: null,
    onSelect: () => undefined,
    focusRequest: null,
    sessions: { 'ws-1': sessions },
    sessionsLoad: 'ready',
    onRetrySessions: () => undefined,
    thumbnails: {},
    liveStatus: {},
    staleIds: {},
    unreadIds: [],
    workspaceStatus: {},
    costs: null,
    costError: false,
    onTileAction: () => undefined,
    onNewSession: () => undefined,
    startingIds: [],
    collapsed: [],
    onCollapsedChange: () => undefined,
  };
  await act(async () => {
    root?.render(createElement(Canvas, props));
  });
}

const tileIds = (): string[] => [...container.querySelectorAll('article.session-tile')].map((el) => el.getAttribute('data-session-id') ?? '');

const a = session('a', '2026-12-01T10:00:00Z');
const b = session('b', '2026-12-02T10:00:00Z');
const c = session('c', '2026-12-03T10:00:00Z');

describe('canvas tile order', () => {
  it('shows the newest session first, from the store order (oldest first)', async () => {
    await render([a, b, c]);
    expect(tileIds()).toEqual(['c', 'b', 'a']);
  });

  it('matches the sidebar with equal and unreadable creation times', async () => {
    const list = [session('x', 'not a date'), session('y', b.createdAt), b, a];
    await render(list);
    expect(tileIds()).toEqual(['y', 'b', 'a', 'x']);
    expect(tileIds()).toEqual(sessionsNewestFirst(list).map((s) => s.id));
  });

  it('puts a new session first and leaves the focused tile focused', async () => {
    await render([a, b]);
    const open = container.querySelector<HTMLButtonElement>('[data-session-id="a"] .session-tile__open');
    open?.focus();
    expect(document.activeElement).toBe(open);
    await render([a, b, c]);
    expect(tileIds()).toEqual(['c', 'b', 'a']);
    expect(document.activeElement).toBe(open);
  });

  it('keeps the order when a status or a name changes', async () => {
    await render([a, b, c]);
    await render([{ ...a, name: 'renamed', status: 'exited', endedAt: '2026-12-09T00:00:00Z' }, b, c]);
    expect(tileIds()).toEqual(['c', 'b', 'a']);
  });
});
