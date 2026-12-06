// Minimum contrast for harness text in previews (023, requirement 14). Truecolor and 256-colour text bypasses the
// terminal palette, so a foreground that is too close to its background is shown with adjusted lightness (same hue).

export const MIN_CONTRAST = 4.5;
export const MIN_DIM_CONTRAST = 3;
// How much of the foreground a dim span keeps; the rest is its background.
const DIM_KEEP = 0.6;

type Rgb = [number, number, number];

function parseHex(value: string): Rgb | null {
  const m = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return null;
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) as Rgb;
}

const toHex = (rgb: Rgb): string => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function toHsl([r, g, b]: Rgb): [number, number, number] {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const min = Math.min(x, y, z);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [h, s, l];
}

function fromHsl(h: number, s: number, l: number): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const base: Rgb = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
  return base.map((v) => Math.round((v + l - c / 2) * 255)) as Rgb;
}

// The nearest lightness of the same hue that reaches `min` against `bg`; away from the background first.
function adjust(fg: Rgb, bg: Rgb, min: number): Rgb {
  const [h, s, l] = toHsl(fg);
  const lighten = ratio([255, 255, 255], bg) >= ratio([0, 0, 0], bg);
  for (const direction of lighten ? [1, -1] : [-1, 1]) {
    for (let next = l; next >= 0 && next <= 1; next += direction * 0.005) {
      const candidate = fromHsl(h, s, next);
      if (ratio(candidate, bg) >= min) return candidate;
    }
  }
  return lighten ? [255, 255, 255] : [0, 0, 0];
}

// The colour to draw `fg` in on `bg` (both #rrggbb), or null when `fg` already reads well and stays unchanged.
// A dim colour is first mixed towards the background, so the returned colour replaces the dim opacity.
export function readableColour(fg: string, bg: string, dim: boolean): string | null {
  const front = parseHex(fg);
  const back = parseHex(bg);
  if (!front || !back) return null;
  if (!dim) return ratio(front, back) >= MIN_CONTRAST ? null : toHex(adjust(front, back, MIN_CONTRAST));
  const mixed = front.map((v, i) => Math.round(v * DIM_KEEP + back[i] * (1 - DIM_KEEP))) as Rgb;
  return toHex(ratio(mixed, back) >= MIN_DIM_CONTRAST ? mixed : adjust(mixed, back, MIN_DIM_CONTRAST));
}
