// The five tray icon variants (012): monochrome and told apart by shape, drawn here so no image files are needed.

import type { TrayVariant } from './trayModel';

export const GLYPH_SIZE = 16;
// Pixels per glyph cell: the bitmap is 32×32 and shown at 16×16 points.
export const GLYPH_SCALE = 2;

export const GLYPHS: Record<TrayVariant, readonly string[]> = {
  default: [
    '................',
    '................',
    '..############..',
    '..#..........#..',
    '..#..........#..',
    '..#..##......#..',
    '..#....##....#..',
    '..#......##..#..',
    '..#....##....#..',
    '..#..##......#..',
    '..#.....####.#..',
    '..#..........#..',
    '..#..........#..',
    '..############..',
    '................',
    '................',
  ],
  working: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.###..###..###..',
    '.###..###..###..',
    '.###..###..###..',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  idleUnread: [
    '................',
    '................',
    '................',
    '.............##.',
    '............###.',
    '...........###..',
    '..........###...',
    '.##......###....',
    '.###....###.....',
    '..###..###......',
    '...######.......',
    '....####........',
    '.....##.........',
    '................',
    '................',
    '................',
  ],
  needsInput: [
    '................',
    '.......##.......',
    '.....######.....',
    '....########....',
    '...##########...',
    '...##########...',
    '...##########...',
    '...##########...',
    '...##########...',
    '..############..',
    '.##############.',
    '.##############.',
    '................',
    '......####......',
    '.......##.......',
    '................',
  ],
  error: [
    '................',
    '.......##.......',
    '......####......',
    '......####......',
    '.....##..##.....',
    '.....##..##.....',
    '....###..###....',
    '....###..###....',
    '...####..####...',
    '...####..####...',
    '..############..',
    '..#####..#####..',
    '.######..######.',
    '.##############.',
    '................',
    '................',
  ],
};

// Opaque glyph pixels on transparent. macOS gets black ones, the form a template image takes (the system tints it);
// Linux has no template images and the GNOME top bar is dark in both themes, so they are white (065).
export function glyphBitmap(variant: TrayVariant, platform: NodeJS.Platform): { buffer: Buffer; size: number } {
  const colour = platform === 'darwin' ? 0 : 255;
  const size = GLYPH_SIZE * GLYPH_SCALE;
  const buffer = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (GLYPHS[variant][Math.floor(y / GLYPH_SCALE)][Math.floor(x / GLYPH_SCALE)] !== '#') continue;
      const at = (y * size + x) * 4;
      buffer.fill(colour, at, at + 3);
      buffer[at + 3] = 255;
    }
  }
  return { buffer, size };
}
