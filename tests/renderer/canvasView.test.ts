import { describe, expect, it } from 'vitest';
import { centreOn, screenToWorld, wheelZoom, zoomAround, type CanvasView } from '../../src/renderer/projects/canvasView';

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

describe('wheel and pinch zoom', () => {
  // Feeds a gesture through the same rounding the canvas applies.
  const gesture = (start: number, deltas: number[], pinch: boolean): number => {
    let exact = 0;
    let shown = start;
    for (const d of deltas) {
      exact = wheelZoom(exact, shown, d, pinch);
      shown = Math.round(exact);
    }
    return shown;
  };

  it('follows the distance, not the number of events', () => {
    const swipe = gesture(100, Array(10).fill(-10), false);
    expect(swipe).toBeGreaterThanOrEqual(120);
    expect(swipe).toBeLessThanOrEqual(124);
    expect(Math.abs(gesture(100, Array(50).fill(-2), false) - swipe)).toBeLessThanOrEqual(1);
    expect(gesture(100, Array(10).fill(10), false)).toBeLessThan(100);
  });

  it('adds up movements too small to change the shown percent on their own', () => {
    expect(gesture(100, Array(100).fill(-1), false)).toBeGreaterThan(115);
  });

  it('one mouse wheel notch is about one step, however big its delta', () => {
    for (const [delta, pinch] of [[-120, false], [-1000, false], [-120, true]] as const) {
      const zoom = gesture(100, [delta], pinch);
      expect(zoom).toBeGreaterThanOrEqual(110);
      expect(zoom).toBeLessThanOrEqual(111);
    }
  });

  it('stays in range and turns back at once at a limit', () => {
    expect(gesture(100, Array(100).fill(-50), false)).toBe(150);
    expect(gesture(100, Array(100).fill(50), false)).toBe(50);
    expect(gesture(100, [...Array(100).fill(-50), 20], false)).toBeLessThan(150);
  });

  it('starts from the shown zoom when something else changed it', () => {
    expect(Math.round(wheelZoom(140, 60, -10, false))).toBe(61);
  });
});
