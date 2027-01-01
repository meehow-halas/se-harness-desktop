// The split between the previewer (left) and the tree (right) inside the Files area (032). The value is one percentage,
// stored in the app settings key-value store. Clamping reuses the side-pane constants (sessionLayout.ts).

import { clampPct, snapRightPct, widthBounds } from '../shells/sessionLayout';

export const PREVIEW_SPLIT_KEY = 'files.previewSplit';
export const DEFAULT_PREVIEW_SPLIT_PCT = 50;

// Unknown or missing stored values fall back to the default (50 %). A number is clamped to 25–75 %.
export function parsePreviewSplit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_PREVIEW_SPLIT_PCT;
  return clampPct(value);
}

// The allowed percentage for a body this wide: 25–75 %, narrowed so each column keeps MIN_PANE_PX (320 px).
// A body too narrow for two columns keeps the value as it is.
export function clampSplitForWidth(pct: number, bodyWidthPx: number): number {
  const bounds = widthBounds(bodyWidthPx);
  if (bounds === null) return clampPct(pct);
  return Math.min(bounds.max, Math.max(bounds.min, pct));
}

// The percentage for a pointer position inside the body. The snap (133) is decided on the right column's share.
export function splitFromPointer(bodyLeftPx: number, bodyWidthPx: number, pointerXPx: number): number {
  if (bodyWidthPx <= 0) return DEFAULT_PREVIEW_SPLIT_PCT;
  const pct = clampSplitForWidth(((pointerXPx - bodyLeftPx) / bodyWidthPx) * 100, bodyWidthPx);
  return snapRightPct(100 - pct) === 50 ? 50 : pct;
}
