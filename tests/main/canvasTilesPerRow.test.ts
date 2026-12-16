import { describe, expect, it } from 'vitest';
import {
  GAP,
  TILE_W,
  clampTilesPerRow,
  parseTilesPerRowInput,
  frameHeightForRows,
  frameWidthForColumns,
  type Frame,
  widthForNewTile,
} from '../../src/shared/canvasLayout';

function frame(id: string, x: number, y: number, columns: number, rows = 1): Frame {
  return { id, x, y, width: frameWidthForColumns(columns), height: frameHeightForRows(rows) };
}

describe('widthForNewTile (047)', () => {
  const self = frame('self', 0, 0, 1);

  it('widens a one-column frame holding one tile when N allows it', () => {
    const next = widthForNewTile(frame('self', 0, 0, 1), 1, 3, []);
    expect(next).toBe(frameWidthForColumns(2));
  });

  it('widens step by step up to N columns', () => {
    const f2 = frame('self', 0, 0, 2);
    expect(widthForNewTile(f2, 2, 3, [])).toBe(frameWidthForColumns(3));
    expect(widthForNewTile(f2, 2, 2, [])).toBe(f2.width);
  });

  it('never widens past N, so N=1 keeps one column per row', () => {
    expect(widthForNewTile(self, 1, 1, [])).toBe(self.width);
  });

  it('does not widen an empty frame: its first tile keeps one column', () => {
    expect(widthForNewTile(self, 0, 3, [])).toBe(self.width);
  });

  it('does not widen a frame with more than one row (tiles beyond its columns)', () => {
    const twoByTwo = frame('self', 0, 0, 2, 2);
    expect(widthForNewTile(twoByTwo, 4, 3, [])).toBe(twoByTwo.width);
  });

  it('does not widen a hand-resized frame whose columns exceed its tiles', () => {
    const wide = frame('self', 0, 0, 2);
    expect(widthForNewTile(wide, 1, 3, [])).toBe(wide.width);
  });

  it('does not widen when a neighbour blocks the wider frame', () => {
    const blocker = frame('other', frameWidthForColumns(2) + GAP, 0, 1);
    const f2 = frame('self', 0, 0, 2);
    expect(widthForNewTile(f2, 2, 3, [blocker])).toBe(f2.width);
  });

  it('widens when a neighbour sits beside the frame but not in the wider frame area', () => {
    const f2 = frame('self', 0, 0, 2);
    const far = frame('other', frameWidthForColumns(3) + GAP * 2, 0, 1);
    expect(widthForNewTile(f2, 2, 3, [far])).toBe(frameWidthForColumns(3));
  });

  it('ignores a neighbour below the frame row when checking the widened width', () => {
    const f2 = frame('self', 0, 0, 2);
    const below = frame('other', 0, frameHeightForRows(1) + GAP * 4, 3);
    expect(widthForNewTile(f2, 2, 3, [below])).toBe(frameWidthForColumns(3));
  });

  it('uses the stored N to bound widening, varying tile count and columns', () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      let width = frameWidthForColumns(1);
      const tiles: number[] = [];
      for (let count = 1; count <= 8; count++) {
        const f = { ...self, width };
        width = widthForNewTile(f, count, n, []);
        tiles.push(width);
      }
      const maxColumns = Math.max(...tiles.map((w) => Math.floor((w - 16 + GAP) / (TILE_W + GAP))));
      const columns = tiles.map((w) => Math.floor((w - 16 + GAP) / (TILE_W + GAP)));
      // Each new tile adds at most one column, so the frame never jumps or shrinks back.
      columns.forEach((c, i) => expect(c - (i === 0 ? 1 : columns[i - 1])).toBeLessThanOrEqual(1));
      columns.forEach((c, i) => expect(i === 0 ? c : c - columns[i - 1]).toBeGreaterThanOrEqual(0));
      expect(maxColumns).toBe(Math.max(1, Math.min(n, 8)));
    }
  });
});

describe('parseTilesPerRowInput (047)', () => {
  it('accepts whole numbers 1 to 6 and refuses anything else (no clamping)', () => {
    expect(parseTilesPerRowInput(' 4 ')).toBe(4);
    expect(parseTilesPerRowInput('1')).toBe(1);
    expect(parseTilesPerRowInput('6')).toBe(6);
    expect(parseTilesPerRowInput('0')).toBeNull();
    expect(parseTilesPerRowInput('7')).toBeNull();
    expect(parseTilesPerRowInput('')).toBeNull();
    expect(parseTilesPerRowInput('2.5')).toBeNull();
    expect(parseTilesPerRowInput('-1')).toBeNull();
  });
});

describe('clampTilesPerRow (047)', () => {
  it('keeps values from 1 to 6 and falls back to the default 3 for anything else', () => {
    expect(clampTilesPerRow(1)).toBe(1);
    expect(clampTilesPerRow(6)).toBe(6);
    expect(clampTilesPerRow(0)).toBe(1);
    expect(clampTilesPerRow(7)).toBe(6);
    expect(clampTilesPerRow(2.5)).toBe(3);
    expect(clampTilesPerRow('4')).toBe(3);
    expect(clampTilesPerRow(null)).toBe(3);
  });
});
