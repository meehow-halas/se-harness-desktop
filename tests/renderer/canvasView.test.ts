import { describe, expect, it } from 'vitest';
import { centreOn, fullyVisible, gridBackground, returnView, revealView, screenToWorld, wheelZoom, zoomAround, type CanvasView } from '../../src/renderer/projects/canvasView';

describe('return to canvas (035 req. 8)', () => {
  const viewport = { width: 1000, height: 600 };

  it('treats a partly visible tile as not visible', () => {
    const view: CanvasView = { panX: 0, panY: 0, zoom: 100 };
    // right edge sticks out by 1 world px
    expect(fullyVisible(view, { x: 950, y: 100, width: 51, height: 50 }, viewport)).toBe(false);
    // left edge above the top of the viewport
    expect(fullyVisible(view, { x: 100, y: -1, width: 50, height: 50 }, viewport)).toBe(false);
    expect(fullyVisible(view, { x: 100, y: 100, width: 50, height: 50 }, viewport)).toBe(true);
  });

  it('leaves the view unchanged when the tile is fully visible', () => {
    const view: CanvasView = { panX: 30, panY: -40, zoom: 200 };
    const tile = { x: 300, y: 100, width: 100, height: 80 };
    const frame = { x: 200, y: 200, width: 400, height: 300 };
    expect(returnView(view, tile, frame, viewport)).toEqual(view);
  });

  it('pans to centre the frame, zoom unchanged, when the tile is partly outside', () => {
    const view: CanvasView = { panX: 0, panY: 0, zoom: 100 };
    const tile = { x: 1100, y: 0, width: 100, height: 100 }; // beyond the right edge (1000px wide)
    const frame = { x: 900, y: 0, width: 400, height: 200 };
    const next = returnView(view, tile, frame, viewport);
    expect(next.zoom).toBe(100);
    // frame centre world (1100, 100) lands on viewport centre (500, 300)
    expect(1100 + next.panX).toBeCloseTo(500, 6);
    expect(100 + next.panY).toBeCloseTo(300, 6);
  });

  it('centres the tile instead when the frame is larger than the viewport at this zoom', () => {
    const view: CanvasView = { panX: 0, panY: 0, zoom: 100 };
    const tile = { x: 2000, y: 2000, width: 100, height: 100 };
    const frame = { x: 1500, y: 1500, width: 1200, height: 900 }; // larger than 1000x600
    const next = returnView(view, tile, frame, viewport);
    expect(next.zoom).toBe(100);
    expect(2050 + next.panX).toBeCloseTo(500, 6);
    expect(2050 + next.panY).toBeCloseTo(300, 6);
  });
});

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
    expect(gesture(100, Array(100).fill(50), false)).toBe(25);
    expect(gesture(100, [...Array(100).fill(-50), 20], false)).toBeLessThan(150);
  });

  it('starts from the shown zoom when something else changed it', () => {
    expect(Math.round(wheelZoom(140, 60, -10, false))).toBe(61);
  });
});

describe('canvas line grid (023)', () => {
  const at = (zoom: number, panX = 0, panY = 0): CanvasView => ({ panX, panY, zoom });
  // Layer order of --grid-layers: major x, major y, minor x, minor y.
  const sizes = (view: CanvasView): number[] => gridBackground(view).backgroundSize.split(', ').map((tile) => Number.parseFloat(tile));

  it.each([
    [25, 32, 8],
    [50, 64, 16],
    [100, 128, 32],
    [150, 192, 48],
  ])('at %i%% zoom major lines are %i px and minor lines %i px apart', (zoom, major, minor) => {
    expect(sizes(at(zoom))).toEqual([major, major, minor, minor]);
  });

  it('scales with zoom without any step that switches the period', () => {
    for (const zoom of [50, 60, 69, 70, 80, 111, 150]) {
      expect(sizes(at(zoom))[3]).toBeCloseTo((32 * zoom) / 100, 6);
    }
  });

  it('starts at the pan offset and keeps its spacing while panning', () => {
    expect(gridBackground(at(100, 300, -80)).backgroundPosition).toBe('300px -80px');
    expect(sizes(at(100, 300, -80))).toEqual(sizes(at(100)));
  });
});

describe('focus a workspace frame from the tree (038 R2)', () => {
  const viewport = { width: 1200, height: 700 };

  it('keeps zoom and offset when the frame is fully visible', () => {
    const view: CanvasView = { panX: -130, panY: 45, zoom: 150 };
    const frame = { x: 120, y: 20, width: 300, height: 200 };
    expect(fullyVisible(view, frame, viewport)).toBe(true);
    expect(revealView(view, frame, viewport)).toEqual(view);
  });

  it('pans a partly visible frame until it is fully visible, zoom unchanged', () => {
    const view: CanvasView = { panX: 0, panY: 0, zoom: 100 };
    const frame = { x: 1100, y: 600, width: 300, height: 200 }; // sticks out right and bottom
    expect(fullyVisible(view, frame, viewport)).toBe(false);
    const next = revealView(view, frame, viewport);
    expect(next.zoom).toBe(100);
    expect(fullyVisible(next, frame, viewport)).toBe(true);
  });

  it('pans an off-screen frame until it is fully visible', () => {
    const view: CanvasView = { panX: 50, panY: -20, zoom: 50 };
    const frame = { x: -4000, y: 3000, width: 400, height: 300 };
    const next = revealView(view, frame, viewport);
    expect(next.zoom).toBe(50);
    expect(fullyVisible(next, frame, viewport)).toBe(true);
  });
});
