import { describe, expect, it } from 'vitest';
import { MIN_PANE_PX, MIN_WIDTH_PCT, MAX_WIDTH_PCT } from '../../src/renderer/shells/sessionLayout';
import { DEFAULT_PREVIEW_SPLIT_PCT, clampSplitForWidth, parsePreviewSplit, splitFromPointer } from '../../src/renderer/files/previewSplit';

describe('parsePreviewSplit (032 stored split)', () => {
  it('falls back to 50 % for missing or unknown values', () => {
    expect(parsePreviewSplit(undefined)).toBe(DEFAULT_PREVIEW_SPLIT_PCT);
    expect(parsePreviewSplit('40')).toBe(DEFAULT_PREVIEW_SPLIT_PCT);
    expect(parsePreviewSplit(Number.NaN)).toBe(DEFAULT_PREVIEW_SPLIT_PCT);
    expect(parsePreviewSplit({ pct: 40 })).toBe(DEFAULT_PREVIEW_SPLIT_PCT);
  });

  it('keeps a stored number inside 25–75 %', () => {
    expect(parsePreviewSplit(30)).toBe(30);
    expect(parsePreviewSplit(2)).toBe(MIN_WIDTH_PCT);
    expect(parsePreviewSplit(99)).toBe(MAX_WIDTH_PCT);
  });
});

describe('clampSplitForWidth (320 px per column)', () => {
  it('never lets a column go below MIN_PANE_PX in a 1000 px body', () => {
    // 320 px of 1000 px is 32 %: a request for 10 % or 90 % is pulled in to 32 % and 68 %.
    expect(clampSplitForWidth(10, 1000)).toBeCloseTo((MIN_PANE_PX / 1000) * 100);
    expect(clampSplitForWidth(90, 1000)).toBeCloseTo(100 - (MIN_PANE_PX / 1000) * 100);
  });

  it('uses the 25–75 % range for a wide body', () => {
    expect(clampSplitForWidth(10, 4000)).toBe(MIN_WIDTH_PCT);
    expect(clampSplitForWidth(90, 4000)).toBe(MAX_WIDTH_PCT);
    expect(clampSplitForWidth(40, 4000)).toBe(40);
  });
});

describe('splitFromPointer', () => {
  it('turns the pointer x into a percentage of the body', () => {
    expect(splitFromPointer(200, 1000, 200 + 400)).toBe(40);
  });

  it('clamps a drag past the body edge', () => {
    expect(splitFromPointer(200, 1000, 200 + 1000)).toBeCloseTo(100 - (MIN_PANE_PX / 1000) * 100);
  });
});

describe('splitFromPointer snap (133)', () => {
  it('snaps on the right column share, and keeps other values as they are', () => {
    // body 1000 px from x=100: a pointer at 100 + left * 10 gives the right column 100 - left
    for (const right of [47.6, 49.3, 52.4]) expect(splitFromPointer(100, 1000, 100 + (100 - right) * 10)).toBe(50);
    expect(splitFromPointer(100, 1000, 626)).toBeCloseTo(52.6, 10);
    expect(splitFromPointer(100, 1000, 574)).toBeCloseTo(47.4, 10);
  });
});
