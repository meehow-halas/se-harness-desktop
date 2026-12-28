// Pure view maths for the canvas (004 D20, D24): screen ↔ world, zoom around a point, pan clamp-free.
// The DOM and pointer handling live in Canvas.tsx; this file has no React or DOM dependencies.
import { ZOOM_MAX, ZOOM_MIN } from '../../shared/canvasLayout';

export interface CanvasView {
  panX: number;
  panY: number;
  zoom: number; // percent, ZOOM_MIN..ZOOM_MAX
}

export const DEFAULT_VIEW: CanvasView = { panX: 0, panY: 0, zoom: 100 };

export function scaleOf(view: CanvasView): number {
  return view.zoom / 100;
}

// Canvas line grid (023): minor lines every 32 world px (4 x SNAP = 8), every 4th one (128) a major line.
export const GRID_STEP = 32;
export const GRID_MAJOR_FACTOR = 4;

// The viewport background at this view, for the four layers of --grid-layers (major x, major y, minor x, minor y):
// the spacing follows the zoom with no step, and the origin follows the pan, so the lines move with the frames.
export function gridBackground(view: CanvasView): { backgroundPosition: string; backgroundSize: string } {
  const minor = GRID_STEP * scaleOf(view);
  const major = minor * GRID_MAJOR_FACTOR;
  const tile = (size: number): string => `${size}px ${size}px`;
  return {
    backgroundPosition: `${view.panX}px ${view.panY}px`,
    backgroundSize: [tile(major), tile(major), tile(minor), tile(minor)].join(', '),
  };
}

export function screenToWorld(view: CanvasView, point: { x: number; y: number }): { x: number; y: number } {
  const s = scaleOf(view);
  return { x: (point.x - view.panX) / s, y: (point.y - view.panY) / s };
}

// Zoom to `nextZoom` keeping the world point under `anchor` (viewport coordinates) fixed.
export function zoomAround(view: CanvasView, nextZoom: number, anchor: { x: number; y: number }): CanvasView {
  const world = screenToWorld(view, anchor);
  const s = nextZoom / 100;
  return { zoom: nextZoom, panX: anchor.x - world.x * s, panY: anchor.y - world.y * s };
}

// Zoom by wheel (Cmd/Ctrl) or pinch, in proportion to the distance moved: a touchpad sends many small events, a mouse
// wheel a few big ones, so one event counts at most one notch (about 10%). A pinch arrives with Ctrl and small deltas,
// a Cmd scroll with pixel deltas, hence the two rates. `exact` is the unrounded zoom of the last wheel event, so that
// slow movements add up; it is dropped when the shown zoom was changed by something else. Returns the new exact zoom.
export function wheelZoom(exact: number, shown: number, deltaY: number, pinch: boolean): number {
  const [limit, rate] = pinch ? [10, 0.01] : [50, 0.002];
  const base = Math.round(exact) === shown ? exact : shown;
  const next = base * Math.exp(-Math.max(-limit, Math.min(limit, deltaY)) * rate);
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
}

// The world rectangle currently visible in the viewport.
export function visibleWorld(view: CanvasView, viewport: { width: number; height: number }): { x: number; y: number; width: number; height: number } {
  const topLeft = screenToWorld(view, { x: 0, y: 0 });
  const s = scaleOf(view);
  return { x: topLeft.x, y: topLeft.y, width: viewport.width / s, height: viewport.height / s };
}

// A tile shows "May be out of date" when its own idle annotation says so, or when status updates have stopped (011).
export function tileStale(staleIds: Record<string, boolean>, sessionId: string, statusStale: boolean): boolean {
  return statusStale || staleIds[sessionId] === true;
}

export type WorldRect = { x: number; y: number; width: number; height: number };

// True when the whole world rectangle lies inside the viewport at this view's zoom (a partly visible rect is not).
export function fullyVisible(view: CanvasView, rect: WorldRect, viewport: { width: number; height: number }): boolean {
  const visible = visibleWorld(view, viewport);
  return (
    rect.x >= visible.x &&
    rect.y >= visible.y &&
    rect.x + rect.width <= visible.x + visible.width &&
    rect.y + rect.height <= visible.y + visible.height
  );
}

// The view after returning to the canvas from a session opened outside it (035 req. 8). A fully visible tile keeps the
// view unchanged. Otherwise the view pans, zoom unchanged, to centre the frame, or the tile when the frame does not
// fit the viewport at this zoom.
export function returnView(
  view: CanvasView,
  tile: WorldRect,
  frame: WorldRect,
  viewport: { width: number; height: number },
): CanvasView {
  if (fullyVisible(view, tile, viewport)) return view;
  const s = scaleOf(view);
  const frameFits = frame.width * s <= viewport.width && frame.height * s <= viewport.height;
  return centreOn(view, frameFits ? frame : tile, viewport);
}

// The view after focusing a workspace frame from the tree or the palette (038 R2, Q1, Q8): the return rule with the frame
// as its own tile. A fully visible frame keeps the view; otherwise the view pans, zoom unchanged, to centre it.
export function revealView(view: CanvasView, frame: WorldRect, viewport: { width: number; height: number }): CanvasView {
  return returnView(view, frame, frame, viewport);
}

// Centre a world rectangle in the viewport at the current zoom.
export function centreOn(
  view: CanvasView,
  rect: { x: number; y: number; width: number; height: number },
  viewport: { width: number; height: number },
): CanvasView {
  const s = scaleOf(view);
  return {
    zoom: view.zoom,
    panX: viewport.width / 2 - (rect.x + rect.width / 2) * s,
    panY: viewport.height / 2 - (rect.y + rect.height / 2) * s,
  };
}
