// Pure view maths for the canvas (004 D20, D24): screen ↔ world, zoom around a point, pan clamp-free.
// The DOM and pointer handling live in Canvas.tsx; this file has no React or DOM dependencies.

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
