import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { THEME_COLOURS } from '../../src/shared/theme';

const root = path.resolve(__dirname, '../..');
const tokensFile = path.join(root, 'src/renderer/styles/tokens.css');

// Returns the declarations inside the block whose selector list is exactly `selector`.
function blockFor(css: string, selector: string): Record<string, string> {
  const re = new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'g');
  const out: Record<string, string> = {};
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(re)) {
    for (const decl of m[1].split(';')) {
      const [name, ...value] = decl.split(':');
      if (name.trim().startsWith('--')) out[name.trim()] = value.join(':').trim();
    }
  }
  return out;
}

const css = fs.readFileSync(tokensFile, 'utf8');
const light = blockFor(css, ":root,\n:root[data-theme='light']");
const dark = blockFor(css, ":root[data-theme='dark']");

describe('colour tokens', () => {
  it('every token has a light and a dark value', () => {
    expect(Object.keys(light).length).toBeGreaterThan(0);
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
    for (const name of Object.keys(light)) {
      expect(light[name]).toMatch(/^#[0-9a-fA-F]{6}$/);
      expect(dark[name]).toMatch(/^#[0-9a-fA-F]{6}$/);
    }
  });

  it('light and dark values differ for every token', () => {
    for (const name of Object.keys(light)) {
      expect(dark[name]).not.toBe(light[name]);
    }
  });
});

// The UX table of 017: token name, light value, dark value.
const UX_TABLE: ReadonlyArray<[string, string, string]> = [
  ['--color-canvas', '#f6f6f5', '#141416'],
  ['--color-sidebar', '#efefed', '#1a1a1d'],
  ['--color-frame', '#ebebe8', '#1d1d21'],
  ['--color-surface', '#ffffff', '#27272c'],
  ['--color-hover', '#e3e3df', '#323239'],
  ['--color-selected', '#e2e8fd', '#2a3358'],
  ['--color-fg', '#1c1c21', '#ececf0'],
  ['--color-muted', '#52525c', '#ababb5'],
  ['--color-border', '#dcdcd7', '#34343b'],
  ['--color-border-strong', '#7c7c85', '#7a7a86'],
  ['--color-accent', '#3b55d9', '#93a8ff'],
  ['--color-on-accent', '#ffffff', '#10142a'],
  ['--color-need', '#824600', '#f5be62'],
  ['--color-need-bg', '#fcefd3', '#3b2d12'],
  ['--color-error', '#a8201a', '#ff9f97'],
  ['--color-error-bg', '#fce7e5', '#44211f'],
  ['--color-working', '#1b569e', '#93c0ff'],
  ['--color-working-bg', '#e3eefc', '#1c2f4b'],
  ['--color-idle', '#27633a', '#8ad69e'],
  ['--color-idle-bg', '#e2f1e6', '#1b3526'],
  ['--color-neutral-bg', '#e8e8e5', '#323239'],
  ['--color-danger-fill', '#b3261e', '#ff9f97'],
  ['--color-on-danger', '#ffffff', '#2b0b09'],
  ['--term-bg', '#ffffff', '#18181b'],
  ['--term-fg', '#1c1c21', '#e4e4e9'],
];

describe('the token values of the 017 UX table', () => {
  it.each(UX_TABLE)('%s is %s in light and %s in dark', (name, lightValue, darkValue) => {
    expect(light[name]).toBe(lightValue);
    expect(dark[name]).toBe(darkValue);
  });

  it('the terminal cursor is the accent and the terminal selection is the selected fill', () => {
    for (const set of [light, dark]) {
      expect(set['--term-cursor']).toBe(set['--color-accent']);
      expect(set['--term-selection']).toBe(set['--color-selected']);
    }
  });

  it('the main process colours are the token values', () => {
    for (const [name, set] of [['light', light], ['dark', dark]] as const) {
      expect(THEME_COLOURS[name]).toEqual({ canvas: set['--color-canvas'], termBg: set['--term-bg'], termFg: set['--term-fg'] });
    }
  });
});

// WCAG 2.x relative luminance and contrast ratio of two #rrggbb colours.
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

const SURFACES = ['--color-canvas', '--color-sidebar', '--color-frame', '--color-surface'];
const TEXT_PAIRS: ReadonlyArray<[string, string]> = [
  ...['--color-fg', '--color-muted'].flatMap((text) => [...SURFACES, '--color-hover', '--color-selected'].map((bg): [string, string] => [text, bg])),
  ...SURFACES.map((bg): [string, string] => ['--color-accent', bg]),
  ...SURFACES.map((bg): [string, string] => ['--color-error', bg]),
  ['--color-on-accent', '--color-accent'],
  ['--color-need', '--color-need-bg'],
  ['--color-error', '--color-error-bg'],
  ['--color-working', '--color-working-bg'],
  ['--color-idle', '--color-idle-bg'],
  ['--color-muted', '--color-neutral-bg'],
  ['--color-fg', '--color-need-bg'],
  ['--color-fg', '--color-error-bg'],
  ['--color-on-danger', '--color-danger-fill'],
  ['--term-fg', '--term-bg'],
  ['--color-muted', '--term-bg'],
];

describe('contrast (017, WCAG AA)', () => {
  for (const [theme, set] of [['light', light], ['dark', dark]] as const) {
    it.each(TEXT_PAIRS)(`${theme}: %s on %s is at least 4.5:1`, (text, bg) => {
      expect(contrast(set[text], set[bg])).toBeGreaterThanOrEqual(4.5);
    });

    it(`${theme}: field outlines and the focus ring are at least 3:1`, () => {
      for (const bg of SURFACES) {
        expect(contrast(set['--color-accent'], set[bg])).toBeGreaterThanOrEqual(3);
      }
      // Field outlines sit on fields (surface) and on the cards and page around them.
      for (const bg of SURFACES) {
        expect(contrast(set['--color-border-strong'], set[bg])).toBeGreaterThanOrEqual(3);
      }
    });
  }
});

describe('renderer sources use tokens, not colour literals', () => {
  function rendererFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return rendererFiles(p);
      return /\.(tsx?|css|html)$/.test(e.name) ? [p] : [];
    });
  }

  it('no hex colour appears outside the token definitions', () => {
    const hex = /#[0-9a-fA-F]{3,8}\b/;
    const offenders = rendererFiles(path.join(root, 'src/renderer'))
      .filter((f) => f !== tokensFile)
      .filter((f) => hex.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('no colour function or named colour appears in a renderer style sheet outside the token file', () => {
    const literal = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|:\s*(?:white|black|red|green|blue|gray|grey|orange|yellow)\b/i;
    const offenders = rendererFiles(path.join(root, 'src/renderer'))
      .filter((f) => f.endsWith('.css') && f !== tokensFile)
      .filter((f) => literal.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
