import { describe, expect, it } from 'vitest';
import { centreOn, screenToWorld, zoomAround, type CanvasView } from '../../src/renderer/projects/canvasView';

describe('canvas view maths', () => {
  it('keeps the world point under the pointer fixed while zooming', () => {
    const view: CanvasView = { panX: 40, panY: -20, zoom: 100 };
    const anchor = { x: 300, y: 200 };
    const before = screenToWorld(view, anchor);
    const next = zoomAround(view, 150, anchor);
    expect(next.zoom).toBe(150);
    const after = screenToWorld(next, anchor);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it('centres a frame in the viewport at the current zoom', () => {
    const view: CanvasView = { panX: 0, panY: 0, zoom: 50 };
    const frame = { x: 800, y: 160, width: 784, height: 224 };
    const centred = centreOn(view, frame, { width: 1000, height: 600 });
    expect(centred.zoom).toBe(50);
    // frame centre (1192, 272) at scale 0.5 must land on viewport centre (500, 300)
    expect(1192 * 0.5 + centred.panX).toBeCloseTo(500, 6);
    expect(272 * 0.5 + centred.panY).toBeCloseTo(300, 6);
  });
});
