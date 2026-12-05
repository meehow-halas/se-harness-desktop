// Pure view maths for the canvas (004 D20, D24): screen ↔ world, zoom around a point, pan clamp-free.
// The DOM and pointer handling live in Canvas.tsx; this file has no React or DOM dependencies.
import { ZOOM_MAX, ZOOM_MIN } from '../../shared/canvasLayout';

export interface CanvasView {
  panX: number;
  panY: number;
  zoom: number; // percent, 50..150
}

export const DEFAULT_VIEW: CanvasView = { panX: 0, panY: 0, zoom: 100 };

export function scaleOf(view: CanvasView): number {
  return view.zoom / 100;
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
