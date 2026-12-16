// Canvas geometry (004 D20, D22, D24). Pure functions shared by main (validation) and renderer (drag, resize, reflow).
// All stored sizes are multiples of SNAP.

export const TILE_W = 240;
export const TILE_H = 152;
export const GAP = 16;
export const FRAME_PAD = 8; // per side; with the trailing GAP of the size formulas the drawn padding is GAP on all sides
export const HEADER_H = 40;
export const SNAP = 8;
export const ZOOM_MIN = 25;
export const ZOOM_MAX = 150;
export const ZOOM_STEP = 10;
export const NEW_FRAME_COLUMNS = 1;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Frame extends Rect {
  id: string;
}

export function snap(value: number): number {
  const snapped = Math.round(value / SNAP) * SNAP;
  return snapped === 0 ? 0 : snapped; // no -0
}

export function frameWidthForColumns(columns: number): number {
  return 2 * FRAME_PAD + columns * (TILE_W + GAP);
}

export function frameHeightForRows(rows: number): number {
  return HEADER_H + 2 * FRAME_PAD + rows * (TILE_H + GAP);
}

export function columnsFor(frameWidth: number): number {
  return Math.max(1, Math.floor((frameWidth - 2 * FRAME_PAD + GAP) / (TILE_W + GAP)));
}

export function rowsFor(tileCount: number, columns: number): number {
  return Math.max(1, Math.ceil(tileCount / Math.max(1, columns)));
}

// Height never below the content; the stored height only grows automatically.
export function effectiveHeight(storedHeight: number, tileCount: number, columns: number): number {
  return Math.max(storedHeight, frameHeightForRows(rowsFor(tileCount, columns)));
}

export function minFrameWidth(): number {
  return frameWidthForColumns(1);
}

export function minFrameHeight(tileCount: number, columns: number): number {
  return frameHeightForRows(rowsFor(tileCount, columns));
}

// The part of a new frame height that must be free. Growth forced by the tiles pushes the frames below down instead
// (pushDown); a height chosen above the content stops at them.
export function claimedHeight(height: number, contentHeight: number, currentHeight: number): number {
  return height > contentHeight ? height : Math.min(height, currentHeight);
}

// A frame as drawn: its stored height grown to hold its tiles.
// A collapsed frame shows its header only (020): header height plus the frame padding, no tiles.
export function collapsedFrameHeight(): number {
  return HEADER_H + 2 * FRAME_PAD;
}

// The drawn frame. A collapsed one is header-only; its stored height is kept for when it expands again.
export function workspaceFrame(frame: Frame, tileCount: number, collapsed = false): Frame {
  const { id, x, y, width, height } = frame;
  return { id, x, y, width, height: collapsed ? collapsedFrameHeight() : effectiveHeight(height, tileCount, columnsFor(width)) };
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export function isFree(frames: readonly Frame[], id: string, rect: Rect): boolean {
  return frames.every((f) => f.id === id || !overlaps(f, rect));
}

// Session tiles per row (047): the setting key, its bounds and the clamp the app uses when it reads the stored value.
export const TILES_PER_ROW_KEY = 'canvas.tilesPerRow';
export const TILES_PER_ROW_DEFAULT = 3;
export const TILES_PER_ROW_MIN = 1;
export const TILES_PER_ROW_MAX = 6;

export function clampTilesPerRow(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return TILES_PER_ROW_DEFAULT;
  return Math.min(TILES_PER_ROW_MAX, Math.max(TILES_PER_ROW_MIN, value));
}

// The field's text as a value (047): a whole number from 1 to 6. Anything else is null and is refused, not clamped.
export function parseTilesPerRowInput(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= TILES_PER_ROW_MIN && value <= TILES_PER_ROW_MAX ? value : null;
}

// The width of a frame after a new session tile is created in it (047). It widens by one column only when the frame is
// one completely filled row (tileCount === columns) with fewer than `tilesPerRow` columns, and only when the wider frame
// overlaps no other frame. Otherwise the width is unchanged and the tile takes the next grid cell.
export function widthForNewTile(frame: Frame, tileCount: number, tilesPerRow: number, others: readonly Frame[]): number {
  const columns = columnsFor(frame.width);
  if (tileCount !== columns || columns >= tilesPerRow) return frame.width;
  const width = frameWidthForColumns(columns + 1);
  const wider = { x: frame.x, y: frame.y, width, height: frame.height };
  return others.some((o) => overlaps(o, wider)) ? frame.width : width;
}

// Frames in the way of a grown frame are pushed down, together with those under them, so nothing overlaps. Walking
// from the top keeps the vertical order; nothing moves up or sideways. The result keeps the input order.
export function pushDown(frames: readonly Frame[]): Frame[] {
  const out = frames.map((f) => ({ ...f }));
  const placed: Frame[] = [];
  for (const f of [...out].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const above = placed.filter((p) => p.x < f.x + f.width && f.x < p.x + p.width);
    // A frame in the way is pushed below the lowest one of them, with the usual gap between frames.
    const bottom = Math.max(-Infinity, ...above.map((p) => p.y + p.height));
    if (f.y < bottom) f.y = bottom + GAP;
    placed.push(f);
  }
  return out;
}

// The layout of one project after its frames grew to hold their tiles.
// Only the visible part of a frame takes room: a collapsed frame its header, an expanded one its tiles. A collapsed
// frame keeps its stored height, so expanding it later gets its old size back.
export function fitLayout(frames: readonly Frame[], tileCount: (id: string) => number, collapsed: ReadonlySet<string> = new Set()): Frame[] {
  const pushed = pushDown(frames.map((f) => workspaceFrame(f, tileCount(f.id), collapsed.has(f.id))));
  return pushed.map((f, i) => (collapsed.has(f.id) ? { ...f, height: frames[i].height } : f));
}

// A resized frame closes around its tiles: the nearest whole number of columns, never more than the tiles fill, and
// the height of the rows they need. The edges that were not dragged stay. `origin` is the frame before the resize: as
// in claimedHeight, only a height up to it has to be free (growth for the tiles pushes the frames below).
export function hugTiles(
  frames: readonly Frame[],
  id: string,
  rect: Rect,
  origin: Rect,
  edges: { n?: boolean; w?: boolean },
  tileCount: number,
): Rect {
  const most = Math.max(1, tileCount);
  const clamp = (columns: number): number => Math.min(most, Math.max(1, columns));
  const nearest = clamp(Math.round((rect.width - 2 * FRAME_PAD) / (TILE_W + GAP)));
  // Rounding up can reach a neighbour; rounding down stays inside the dragged rect.
  for (const columns of [nearest, clamp(columnsFor(rect.width))]) {
    const width = frameWidthForColumns(columns);
    const height = frameHeightForRows(rowsFor(tileCount, columns));
    const x = edges.w ? rect.x + rect.width - width : rect.x;
    const y = edges.n ? rect.y + rect.height - height : rect.y;
    const claimed = { x, y, width, height: edges.n ? height : Math.min(height, origin.height) };
    if (isFree(frames, id, claimed)) return { x, y, width, height };
  }
  return rect;
}

// Stored frames closed around their tiles, as after a resize with the top-left edges kept. One after another, so a
// frame that rounds its width up sees the sizes the earlier ones now have. A collapsed frame takes only its header.
export function hugLayout(frames: readonly Frame[], tileCount: (id: string) => number, collapsed: ReadonlySet<string> = new Set()): Frame[] {
  const out = fitLayout(frames, tileCount, collapsed);
  const drawn = (f: Frame): Frame => workspaceFrame(f, tileCount(f.id), collapsed.has(f.id));
  out.forEach((f, i) => {
    const rect = drawn(f);
    out[i] = { id: f.id, ...hugTiles(out.map(drawn), f.id, rect, rect, {}, tileCount(f.id)) };
  });
  return out;
}

// Returns the largest valid rect on the way from `from` toward `desired`, snapped. Stops at a neighbour's edge.
// axis 'x' shrinks width, 'y' shrinks height, 'both' shrinks width then height.
export function fitResize(
  frames: readonly Frame[],
  id: string,
  desired: Rect,
  min: { width: number; height: number },
  axis: 'x' | 'y' | 'both',
): Rect {
  let rect = { ...desired, width: Math.max(min.width, snap(desired.width)), height: Math.max(min.height, snap(desired.height)) };
  if (isFree(frames, id, rect)) return rect;
  if (axis !== 'y') {
    while (rect.width > min.width && !isFree(frames, id, rect)) rect = { ...rect, width: rect.width - SNAP };
  }
  if (axis !== 'x') {
    while (rect.height > min.height && !isFree(frames, id, rect)) rect = { ...rect, height: rect.height - SNAP };
  }
  if (isFree(frames, id, rect)) return rect;
  // Nothing free on the way: keep the frame where it is.
  const current = frames.find((f) => f.id === id);
  return current ? { x: current.x, y: current.y, width: current.width, height: current.height } : rect;
}

// Drag: a snapped candidate, or null when it would overlap (the caller keeps the last valid position).
export function dropPosition(frames: readonly Frame[], id: string, candidate: Rect): Rect | null {
  const rect = { ...candidate, x: snap(candidate.x), y: snap(candidate.y) };
  return isFree(frames, id, rect) ? rect : null;
}

// First free top-left in the visible area, scanning rows then columns on the 8 px grid.
// Falls back below every frame when the visible area is full.
export function findFreePosition(frames: readonly Frame[], size: { width: number; height: number }, visible: Rect): { x: number; y: number } {
  const startX = snap(visible.x);
  const startY = snap(visible.y);
  const endX = visible.x + visible.width;
  const endY = visible.y + visible.height;
  for (let y = startY; y < endY; y += SNAP) {
    for (let x = startX; x < endX; x += SNAP) {
      const rect = { x, y, width: size.width, height: size.height };
      if (isFree(frames, '', rect)) return { x, y };
    }
  }
  const bottom = frames.reduce((max, f) => Math.max(max, f.y + f.height), 0);
  return { x: startX, y: snap(bottom + SNAP) };
}

// A new frame goes beside the existing ones first: the free spot to the right of a frame, then to its left, both on
// the frame's top edge (the row), then above or below the group. Within a tier the top-most, then left-most spot wins.
// Falls back to the visible area when there are no frames yet.
export function findClusterPosition(frames: readonly Frame[], size: { width: number; height: number }, visible: Rect): { x: number; y: number } {
  if (frames.length === 0) return findFreePosition(frames, size, visible);
  const tiers: Array<Array<{ x: number; y: number }>> = [
    frames.map((f) => ({ x: f.x + f.width + GAP, y: f.y })),
    frames.map((f) => ({ x: f.x - size.width - GAP, y: f.y })),
    frames.map((f) => ({ x: f.x, y: f.y + f.height + GAP })),
    frames.map((f) => ({ x: f.x, y: f.y - size.height - GAP })),
  ];
  for (const tier of tiers) {
    const free = tier
      .map((c) => ({ x: snap(c.x), y: snap(c.y) }))
      .filter((spot) => isFree(frames, '', { ...spot, width: size.width, height: size.height }));
    if (free.length > 0) return free.reduce((best, spot) => (spot.y < best.y || (spot.y === best.y && spot.x < best.x) ? spot : best));
  }
  return findFreePosition(frames, size, visible);
}

export function clampZoom(percent: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(percent)));
}

// Fit all frames inside the viewport, never above 100% and never below the zoom floor.
export function fitZoom(bounds: Rect, viewport: { width: number; height: number }): number {
  if (bounds.width <= 0 || bounds.height <= 0) return 100;
  const ratio = Math.min(viewport.width / bounds.width, viewport.height / bounds.height) * 100;
  return Math.min(100, clampZoom(Math.floor(ratio)));
}

export interface ResizeEdges {
  n?: boolean;
  s?: boolean;
  e?: boolean;
  w?: boolean;
}

// Resize from any edge or corner. The edge opposite the one dragged stays put. The desired change is
// shrunk one step at a time (larger axis first) until the rect is free and at least the minimum size,
// so a resize stops at the neighbour's edge. Returns the origin when nothing fits.
// A minimum height that depends on the width (tile rows) grows the rect to it, keeping the opposite edge. Growth
// downward may cover frames below: the caller pushes them down. Growth upward stops at the frame above.
export function resizeFrom(
  frames: readonly Frame[],
  id: string,
  origin: Rect,
  edges: ResizeEdges,
  delta: { dx: number; dy: number },
  min: { width: number; height: number | ((width: number) => number) },
): Rect {
  const minHeight = (width: number): number => (typeof min.height === 'function' ? min.height(width) : min.height);
  const rectFor = (dx: number, dy: number): Rect => {
    const x = edges.w ? origin.x + dx : origin.x;
    const y = edges.n ? origin.y + dy : origin.y;
    const width = origin.width + (edges.e ? dx : 0) - (edges.w ? dx : 0);
    const height = origin.height + (edges.s ? dy : 0) - (edges.n ? dy : 0);
    const grow = typeof min.height === 'function' ? Math.max(0, minHeight(width) - height) : 0;
    return { x, y: edges.n ? y - grow : y, width, height: height + grow };
  };
  let dx = edges.e || edges.w ? snap(delta.dx) : 0;
  let dy = edges.s || edges.n ? snap(delta.dy) : 0;
  for (;;) {
    const rect = rectFor(dx, dy);
    const claimed =
      typeof min.height === 'function' && !edges.n ? { ...rect, height: claimedHeight(rect.height, minHeight(rect.width), origin.height) } : rect;
    const valid = rect.width >= min.width && rect.height >= minHeight(rect.width) && isFree(frames, id, claimed);
    if (valid) return rect;
    if (dx === 0 && dy === 0) return { ...origin };
    if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) dx += dx > 0 ? -SNAP : SNAP;
    else dy += dy > 0 ? -SNAP : SNAP;
  }
}
