import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Canvas, type CanvasProps } from '../../src/renderer/projects/Canvas';
import { minFrameHeight, resizeFrom, columnsFor, workspaceFrame, type Frame } from '../../src/shared/canvasLayout';
import type { SessionDto, WorkspaceDto } from '../../src/shared/api';

// 004: a frame is never shorter than its tiles; it grows when rows are added (more sessions or a narrower frame).
const workspace = (width: number, height: number) =>
  ({ id: 'w', projectId: 'p', name: 'ws', harnessProfileId: 'h', directory: null, x: 0, y: 0, width, height, directoryMissing: false }) as WorkspaceDto;

const sessions = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `s${i}`, workspaceId: 'w', harnessProfileId: 'h', name: `s${i}`, status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null }) as SessionDto);

function frameHtml(width: number, height: number, count: number): string {
  const noop = () => undefined;
  const props: CanvasProps = {
    workspaces: [workspace(width, height)],
    view: { panX: 0, panY: 0, zoom: 100 },
    onViewChange: noop,
    onGeometry: async () => undefined,
    onFrameAction: noop,
    onLayoutError: noop,
    onAnnounce: noop,
    profileName: () => 'h',
    selectedId: null,
    onSelect: noop,
    focusRequest: null,
    sessions: { w: sessions(count) },
    sessionsLoad: 'ready',
    onRetrySessions: noop,
    thumbnails: {},
    liveStatus: {},
    staleIds: {},
    unreadIds: [],
    workspaceStatus: {},
    costs: null,
    costError: false,
    onTileAction: noop,
    onNewSession: noop,
    startingIds: [],
    collapsed: [],
    onCollapsedChange: () => undefined,
  };
  return renderToStaticMarkup(createElement(Canvas, props));
}

function frameStyle(width: number, height: number, count: number): string {
  const html = frameHtml(width, height, count);
  return /data-frame[^>]*style="([^"]*)"/.exec(html)?.[1] ?? '';
}

describe('workspace frame height', () => {
  it('grows to hold every session tile', () => {
    expect(frameStyle(784, 224, 5)).toContain('height:392px'); // 3 columns, 2 rows
    expect(frameStyle(272, 224, 5)).toContain('height:896px'); // 1 column, 5 rows
  });

  it('keeps a taller stored height', () => {
    expect(frameStyle(784, 600, 5)).toContain('height:600px');
  });

  it('names the frame with its session count', () => {
    expect(frameHtml(784, 224, 5)).toContain('aria-label="ws, 5 sessions"');
    expect(frameHtml(784, 224, 1)).toContain('aria-label="ws, 1 session"');
  });

  it('is the rect used for overlap', () => {
    expect(workspaceFrame(workspace(784, 224), 5)).toEqual({ id: 'w', x: 0, y: 0, width: 784, height: 392 });
  });
});

describe('resize minimum follows the tiles at the resulting width', () => {
  const min = { width: 272, height: (width: number) => minFrameHeight(5, columnsFor(width)) };
  const origin = { x: 0, y: 400, width: 784, height: 392 };
  const all: Frame[] = [{ id: 'w', ...origin }];

  it('stops a bottom or top edge at the content, keeping the opposite edge', () => {
    expect(resizeFrom(all, 'w', origin, { s: true }, { dx: 0, dy: -400 }, min)).toEqual(origin);
    expect(resizeFrom(all, 'w', origin, { n: true }, { dx: 0, dy: 400 }, min)).toEqual(origin);
  });

  it('grows the height when the frame gets narrower', () => {
    expect(resizeFrom(all, 'w', origin, { e: true }, { dx: -512, dy: 0 }, min)).toEqual({ x: 0, y: 400, width: 272, height: 896 });
  });

  it('narrows past a frame below, which is pushed down afterwards', () => {
    const below: Frame = { id: 'b', x: 0, y: 960, width: 272, height: 224 };
    expect(resizeFrom([...all, below], 'w', origin, { e: true }, { dx: -512, dy: 0 }, min)).toEqual({ x: 0, y: 400, width: 272, height: 896 });
  });

  it('still stops a height the user drags into a frame below', () => {
    const below: Frame = { id: 'b', x: 0, y: 960, width: 272, height: 224 };
    expect(resizeFrom([...all, below], 'w', origin, { s: true }, { dx: 0, dy: 400 }, min)).toEqual({ x: 0, y: 400, width: 784, height: 560 });
  });

  it('stops growth upward from a top edge at a frame above', () => {
    const above: Frame = { id: 'u', x: 0, y: 0, width: 784, height: 400 };
    expect(resizeFrom([...all, above], 'w', origin, { n: true, e: true }, { dx: -512, dy: 0 }, min)).toEqual({ ...origin, width: 768 });
  });
});
