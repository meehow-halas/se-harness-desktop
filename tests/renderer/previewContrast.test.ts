import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { styleOf } from '../../src/renderer/sessions/SessionTile';
import { readableColour } from '../../src/renderer/sessions/previewContrast';
import { parseAnsi, type AnsiSpan } from '../../src/shared/ansiRender';

const css = fs.readFileSync(path.resolve(__dirname, '../../src/renderer/styles/tokens.css'), 'utf8');

// The real token values of one theme block.
function themeReader(selector: string): (token: string) => string {
  const block = css.slice(css.indexOf(`${selector} {`));
  const body = block.slice(0, block.indexOf('\n}'));
  return (token) => new RegExp(`${token}: (#[0-9a-f]{6});`).exec(body)?.[1] ?? '';
}

const themes = { light: themeReader(":root[data-theme='light']"), dark: themeReader(":root[data-theme='dark']") };

function contrast(a: string, b: string): number {
  const luminance = (hex: string): number => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function colourOf(value: unknown): string {
  if (typeof value !== 'string') throw new Error('no colour');
  return value;
}

const span = (sgr: string): AnsiSpan => parseAnsi(`\x1b[${sgr}mtext`)[0][0];

describe('minimum contrast of preview text (023)', () => {
  it.each([
    ['light', 'truecolor near the background', '38;2;248;248;242'],
    ['light', 'truecolor equal to the background', '38;2;255;251;235'],
    ['light', '256-colour near white', '38;5;255'],
    ['light', 'ANSI black, which Alucard maps to the background', '30'],
    ['dark', 'truecolor near the background', '38;2;33;34;44'],
    ['dark', '256-colour near black', '38;5;235'],
    ['dark', 'ANSI black', '30'],
  ] as const)('%s: %s reaches 4.5:1', (theme, _label, sgr) => {
    const read = themes[theme];
    const colour = colourOf(styleOf(span(sgr), read).color);
    expect(contrast(colour, read('--term-bg'))).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['light', '38;2;20;20;20', '#141414'],
    ['dark', '38;2;240;240;240', '#f0f0f0'],
    ['dark', '32', 'var(--term-green)'],
    ['light', '34', 'var(--term-blue)'],
  ] as const)('%s: a colour that already passes is unchanged (%s)', (theme, sgr, expected) => {
    expect(styleOf(span(sgr), themes[theme]).color).toBe(expected);
  });

  it('measures against the span’s own background', () => {
    const style = styleOf(span('38;2;10;10;10;48;2;0;0;0'), themes.light);
    expect(contrast(colourOf(style.color), '#000000')).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['light', 'dark'] as const)('%s: dim text stays at least 3:1 and dimmer than the same text undimmed', (theme) => {
    const read = themes[theme];
    const back = read('--term-bg');
    const dim = styleOf(span('2'), read);
    expect(dim.opacity).toBeUndefined();
    expect(contrast(colourOf(dim.color), back)).toBeGreaterThanOrEqual(3);
    expect(contrast(colourOf(dim.color), back)).toBeLessThan(contrast(read('--term-fg'), back));
  });

  it('keeps the hue of an adjusted colour', () => {
    const adjusted = colourOf(readableColour('#ffe0e0', '#f6f9fc', false));
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(adjusted.slice(i, i + 2), 16));
    expect(r).toBeGreaterThan(g);
    expect(Math.abs(g - b)).toBeLessThanOrEqual(2);
  });
});
