import { describe, expect, it } from 'vitest';
import {
  GAP,
  NEW_FRAME_COLUMNS,
  columnsFor,
  clampZoom,
  dropPosition,
  effectiveHeight,
  findClusterPosition,
  findFreePosition,
  fitLayout,
  fitResize,
  fitZoom,
  type Frame,
  frameHeightForRows,
  frameWidthForColumns,
  hugTiles,
  minFrameHeight,
  pushDown,
  resizeFrom,
  rowsFor,
  snap,
} from '../../src/shared/canvasLayout';

const frame = (id: string, x: number, y: number, width: number, height: number): Frame => ({ id, x, y, width, height });

describe('frame sizes at 100%', () => {
  it('1 column is 272 px wide and 1 row is 224 px high (the new-frame default, one tile)', () => {
    expect(frameWidthForColumns(NEW_FRAME_COLUMNS)).toBe(272);
    expect(frameWidthForColumns(NEW_FRAME_COLUMNS)).toBe(2 * 8 + 240 + 16);
    expect(frameHeightForRows(1)).toBe(224);
  });

  it('reads columns back from a width, for any column count', () => {
    for (const cols of [1, 2, 4, 7]) {
      expect(columnsFor(frameWidthForColumns(cols))).toBe(cols);
    }
    expect(columnsFor(frameWidthForColumns(1) - 8)).toBe(1);
  });

  it('shows 7 tiles as 3 rows in 3 columns and 2 rows in 4 columns', () => {
    expect(rowsFor(7, 3)).toBe(3);
    expect(rowsFor(7, 4)).toBe(2);
    expect(minFrameHeight(7, 3)).toBe(frameHeightForRows(3));
  });

  it('never goes below what the tiles need, and keeps a taller saved height', () => {
    expect(effectiveHeight(224, 7, 3)).toBe(frameHeightForRows(3));
    expect(effectiveHeight(1000, 1, 3)).toBe(1000);
  });
});

describe('snap and collision', () => {
  it('snaps to the 8 px grid', () => {
    expect(snap(13)).toBe(16);
    expect(snap(11)).toBe(8);
    expect(snap(-3)).toBe(0);
  });

  it('refuses a drop that overlaps and returns the snapped position otherwise', () => {
    const frames = [frame('a', 0, 0, 784, 224), frame('b', 800, 0, 784, 224)];
    expect(dropPosition(frames, 'b', { x: 700, y: 0, width: 784, height: 224 })).toBeNull();
    expect(dropPosition(frames, 'b', { x: 812, y: 0, width: 784, height: 224 })).toEqual({ x: 816, y: 0, width: 784, height: 224 });
  });

  it('pushes frames below a grown frame down together, without overlap', () => {
    const frames = [frame('a', 0, 0, 784, 224), frame('b', 0, 240, 784, 224), frame('c', 0, 480, 784, 224)];
    const grown = [frame('a', 0, 0, 784, 392), frame('b', 0, 240, 784, 224), frame('c', 0, 480, 784, 224)];
    const pushed = pushDown(grown);
    expect(pushed.find((f) => f.id === 'a')?.y).toBe(0);
    // Pushed frames keep the gap between frames: a ends at 392, b starts at 408 (392 + GAP), b ends at 632, c at 648.
    expect(pushed.find((f) => f.id === 'b')?.y).toBe(392 + GAP);
    expect(pushed.find((f) => f.id === 'c')?.y).toBe(392 + GAP + 224 + GAP);
  });

  it('keeps the vertical order and leaves frames in other columns alone', () => {
    const frames = [frame('a', 0, 0, 784, 224), frame('low', 0, 480, 784, 224), frame('side', 800, 240, 784, 224), frame('mid', 0, 240, 784, 224)];
    const fitted = fitLayout(frames, (id) => (id === 'a' ? 10 : 0));
    // mid is pushed below a (728 + GAP); low is pushed below mid (744 + 224 + GAP).
    expect(fitted.map((f) => [f.id, f.y, f.height])).toEqual([
      ['a', 0, 728],
      ['low', 744 + 224 + GAP, 224],
      ['side', 240, 224],
      ['mid', 728 + GAP, 224],
    ]);
  });

  it('stops a resize at the neighbour edge, keeping the snapped size that fits', () => {
    const frames = [frame('a', 0, 0, 784, 224), frame('b', 900, 0, 784, 224)];
    const rect = fitResize(frames, 'a', { x: 0, y: 0, width: 1200, height: 224 }, { width: 272, height: 224 }, 'x');
    expect(rect).toEqual({ x: 0, y: 0, width: 896, height: 224 });
  });

  it('stops a height resize at the frame below, on the 8 px grid', () => {
    const frames = [frame('a', 0, 0, 784, 224), frame('b', 0, 240, 784, 224)];
    const rect = fitResize(frames, 'a', { x: 0, y: 0, width: 784, height: 400 }, { width: 272, height: 224 }, 'y');
    expect(rect).toEqual({ x: 0, y: 0, width: 784, height: 240 });
  });
});

describe('placement and zoom', () => {
  it('places a new frame at the first free spot in the visible area, overlapping nothing', () => {
    const frames = [frame('a', 0, 0, 784, 224)];
    const spot = findFreePosition(frames, { width: 784, height: 224 }, { x: 0, y: 0, width: 800, height: 600 });
    expect(spot.x % 8).toBe(0);
    expect(spot.y % 8).toBe(0);
    const placed = frame('new', spot.x, spot.y, 784, 224);
    expect(frames.every((f) => f.x + f.width <= placed.x || placed.x + placed.width <= f.x || f.y + f.height <= placed.y || placed.y + placed.height <= f.y)).toBe(true);
    expect(spot).toEqual({ x: 784, y: 0 });
  });

  it('keeps zoom within 50–150 and fits all frames without zooming above 100%', () => {
    expect(clampZoom(20)).toBe(25);
    expect(clampZoom(40)).toBe(40);
    expect(clampZoom(200)).toBe(150);
    expect(fitZoom({ x: 0, y: 0, width: 400, height: 300 }, { width: 800, height: 600 })).toBe(100);
    expect(fitZoom({ x: 0, y: 0, width: 6400, height: 300 }, { width: 800, height: 600 })).toBe(25);
  });
});

describe('resize from any edge', () => {
  it('a west-edge drag stops at the neighbour on the left and keeps the right edge', () => {
    const frameB = frame('b', 800, 0, 784, 224);
    const all = [frameB, frame('a', 0, 0, 784, 224)];
    const rect = resizeFrom(all, 'b', { x: 800, y: 0, width: 784, height: 224 }, { w: true }, { dx: -600, dy: 0 }, { width: 272, height: 224 });
    expect(rect).toEqual({ x: 784, y: 0, width: 800, height: 224 });
  });

  it('a north-edge drag keeps the bottom edge and respects the minimum height', () => {
    const all = [frame('a', 0, 0, 784, 224)];
    const rect = resizeFrom(all, 'a', { x: 0, y: 400, width: 784, height: 224 }, { n: true }, { dx: 0, dy: 400 }, { width: 272, height: 224 });
    expect(rect).toEqual({ x: 0, y: 400, width: 784, height: 224 });
  });

  it('a north-west corner drag that fits moves both edges', () => {
    const all = [frame('a', 0, 0, 784, 224)];
    const rect = resizeFrom(all, 'a', { x: 800, y: 400, width: 784, height: 224 }, { n: true, w: true }, { dx: -64, dy: -64 }, { width: 272, height: 224 });
    expect(rect).toEqual({ x: 736, y: 336, width: 848, height: 288 });
  });
});

describe('fitLayout with collapsed frames', () => {
  it('pushes the frames below by the visible part only, and keeps a collapsed frame at its stored height', () => {
    const frames = [frame('a', 0, 0, 784, 1200), frame('b', 0, 100, 784, 224)];
    const fitted = fitLayout(frames, () => 0, new Set(['a']));
    expect(fitted[0].height).toBe(1200);
    // b sits inside a's stored height but below a's header: it stays put, it is not pushed past a's stored bottom.
    expect(fitted[1].y).toBe(100);
  });
});

describe('findClusterPosition', () => {
  const size = { width: 784, height: 224 };
  const visible = { x: 0, y: 0, width: 4000, height: 3000 };

  it('puts a new frame next to the existing group, not at the top-left of the visible area', () => {
    const frames = [frame('a', 1600, 800, 784, 224), frame('b', 2400, 800, 784, 224)];
    const spot = findClusterPosition(frames, size, visible);
    const near = frames.some((f) => Math.abs(f.x - spot.x) <= 800 + 224 && Math.abs(f.y - spot.y) <= 800 + 224);
    expect(near).toBe(true);
    expect(spot.x).toBeGreaterThan(1000);
    expect(spot.y).toBeGreaterThan(500);
  });

  it('prefers a spot beside a tall frame over one below it', () => {
    const frames = [frame('tall', 0, 0, 784, 1200)];
    expect(findClusterPosition(frames, size, visible)).toEqual({ x: 800, y: 0 });
  });

  it('returns a spot that does not overlap any frame and is grid-aligned', () => {
    const frames = [frame('a', 800, 400, 784, 224), frame('b', 1600, 400, 784, 224)];
    const spot = findClusterPosition(frames, size, visible);
    expect(spot.x % 8).toBe(0);
    expect(spot.y % 8).toBe(0);
    const placed = frame('new', spot.x, spot.y, size.width, size.height);
    expect(frames.every((f) => f.x + f.width <= placed.x || placed.x + placed.width <= f.x || f.y + f.height <= placed.y || placed.y + placed.height <= f.y)).toBe(true);
  });

  it('falls back to the visible area when the project has no frames', () => {
    expect(findClusterPosition([], size, { x: 96, y: 48, width: 800, height: 600 })).toEqual({ x: 96, y: 48 });
  });
});


describe('hugTiles after a resize', () => {
  const origin = frame('a', 0, 0, 1040, 392);

  it('closes the width and height around whole tiles', () => {
    const dragged = frame('a', 0, 0, 656, 560);
    expect(hugTiles([dragged], 'a', dragged, origin, {}, 5)).toEqual({ x: 0, y: 0, width: 784, height: 392 });
    const narrower = frame('a', 0, 0, 560, 560);
    expect(hugTiles([narrower], 'a', narrower, origin, {}, 5)).toEqual({ x: 0, y: 0, width: 528, height: 560 });
  });

  it('keeps no more columns than there are tiles, and one tile of room when empty', () => {
    const wide = frame('a', 0, 0, 1296, 600);
    expect(hugTiles([wide], 'a', wide, origin, {}, 2)).toEqual({ x: 0, y: 0, width: 528, height: 224 });
    expect(hugTiles([wide], 'a', wide, origin, {}, 0)).toEqual({ x: 0, y: 0, width: 272, height: 224 });
  });

  it('keeps the edges that were not dragged', () => {
    const dragged = frame('a', 400, 400, 600, 400);
    expect(hugTiles([dragged], 'a', dragged, origin, { w: true, n: true }, 2)).toEqual({ x: 472, y: 576, width: 528, height: 224 });
  });

  it('rounds down when rounding up would reach a neighbour', () => {
    const dragged = frame('a', 0, 0, 672, 224);
    const all = [dragged, frame('b', 680, 0, 272, 224)];
    expect(hugTiles(all, 'a', dragged, frame('a', 0, 0, 528, 224), {}, 3)).toEqual({ x: 0, y: 0, width: 528, height: 392 });
  });
});
