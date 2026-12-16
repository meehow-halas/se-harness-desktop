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

// Shadows and the backdrop (023): built from colour tokens, so they are not hex values themselves.
const COMPOSITE = /^--(elevation|shadow|selection)-|^--backdrop$/;

const css = fs.readFileSync(tokensFile, 'utf8');
const light = blockFor(css, ":root,\n:root[data-theme='light']");
const dark = blockFor(css, ":root[data-theme='dark']");

describe('colour tokens', () => {
  it('every token has a light and a dark value', () => {
    expect(Object.keys(light).length).toBeGreaterThan(0);
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
    // Everything that is not a composite depth token is a plain colour.
    for (const name of Object.keys(light).filter((n) => !COMPOSITE.test(n))) {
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

// The palette table (034: neutral greys, blue accent; ANSI and status values from 023) and its gradient stops: token name, light value, dark value.
const UX_TABLE: ReadonlyArray<[string, string, string]> = [
  ['--color-canvas', '#f7f7f7', '#1a1a1a'],
  ['--color-sidebar', '#f0f0f0', '#141414'],
  ['--color-frame', '#ededed', '#1f1f1f'],
  ['--color-surface', '#ffffff', '#262626'],
  ['--color-hover', '#e6e6e6', '#2f2f2f'],
  ['--color-hover-strong', '#dcdcdc', '#383838'],
  ['--color-selected', '#e3e3e3', '#333333'],
  ['--color-fg', '#141414', '#f2f2f2'],
  ['--color-muted', '#5c5c5c', '#a8a8a8'],
  ['--color-border', '#dedede', '#2e2e2e'],
  ['--color-border-strong', '#808080', '#757575'],
  ['--color-accent', '#1d5be3', '#6ba4ff'],
  ['--color-accent-hover', '#1a4fc4', '#8fb9ff'],
  ['--color-accent-active', '#1743a6', '#b0cfff'],
  ['--color-on-accent', '#ffffff', '#141414'],
  ['--color-need', '#a34d14', '#ffb86c'],
  ['--color-need-bg', '#fbebd8', '#3d3328'],
  ['--color-error', '#be3627', '#ff7a7a'],
  ['--color-error-bg', '#fff1eb', '#3d2730'],
  ['--color-working', '#036a96', '#8be9fd'],
  ['--color-working-bg', '#e2f0f5', '#263845'],
  ['--color-idle', '#14710a', '#50fa7b'],
  ['--color-idle-bg', '#e3f0dc', '#22392b'],
  ['--color-neutral-bg', '#ededed', '#333333'],
  ['--color-danger-fill', '#cb3a2a', '#ff5555'],
  ['--color-danger-hover', '#b32f21', '#ff6e6e'],
  ['--color-danger-active', '#9c281c', '#ff8787'],
  ['--color-on-danger', '#ffffff', '#141414'],
  ['--color-grid', '#ebebeb', '#1f1f1f'],
  ['--color-grid-major', '#dedede', '#2a2a2a'],
  ['--color-shadow', '#141414', '#000000'],
  ['--color-highlight', '#ffffff', '#f2f2f2'],
  ['--color-backdrop', '#141414', '#000000'],
  ['--color-track', '#dedede', '#161616'],
  ['--color-selected-row', '#dadada', '#353535'],
  ['--color-grad-primary-top', '#1d5be3', '#7fb0ff'],
  ['--color-grad-primary-bottom', '#1a52d0', '#6ba4ff'],
  ['--color-grad-primary-hover-top', '#1a4fc4', '#9ac2ff'],
  ['--color-grad-primary-hover-bottom', '#1743a6', '#8fb9ff'],
  ['--color-grad-primary-active-top', '#1743a6', '#5f94ec'],
  ['--color-grad-primary-active-bottom', '#1a4fc4', '#6ba4ff'],
  ['--color-grad-danger-top', '#cb3a2a', '#ff6e6e'],
  ['--color-grad-danger-bottom', '#b32f21', '#ff5555'],
  ['--color-grad-danger-hover-top', '#bc3325', '#ff8787'],
  ['--color-grad-danger-hover-bottom', '#9c281c', '#ff6e6e'],
  ['--color-grad-danger-active-top', '#8a2318', '#f25050'],
  ['--color-grad-danger-active-bottom', '#9c281c', '#ff5555'],
  ['--color-grad-selected-top', '#ffffff', '#3d3d3d'],
  ['--color-grad-selected-bottom', '#e3e3e3', '#333333'],
  ['--color-grad-header-top', '#ffffff', '#2e2e2e'],
  ['--color-grad-header-bottom', '#ededed', '#262626'],
  ['--color-grad-header-selected-top', '#e0e0e0', '#3a3a3a'],
  ['--color-grad-header-selected-bottom', '#e6e6e6', '#333333'],
  ['--color-grad-sidebar-top', '#ebebeb', '#1e1e1e'],
  ['--color-grad-sidebar-bottom', '#f0f0f0', '#141414'],
  ['--color-grad-surface-top', '#ffffff', '#2e2e2e'],
  ['--color-grad-surface-bottom', '#fafafa', '#262626'],
  ['--term-bg', '#ffffff', '#1a1a1a'],
  ['--term-fg', '#141414', '#f2f2f2'],
  ['--term-cursor', '#141414', '#f2f2f2'],
  ['--term-selection', '#e3e3e3', '#333333'],
  ['--term-black', '#f6f9fc', '#21222c'],
  ['--term-red', '#cb3a2a', '#ff5555'],
  ['--term-green', '#14710a', '#50fa7b'],
  ['--term-yellow', '#846e15', '#f1fa8c'],
  ['--term-blue', '#2e6fc7', '#bd93f9'],
  ['--term-magenta', '#a3144d', '#ff79c6'],
  ['--term-cyan', '#036a96', '#8be9fd'],
  ['--term-white', '#1c2530', '#f8f8f2'],
  ['--term-bright-black', '#5d6e83', '#6272a4'],
  ['--term-bright-red', '#d74c3d', '#ff6e6e'],
  ['--term-bright-green', '#198d0c', '#69ff94'],
  ['--term-bright-yellow', '#9e841a', '#ffffa5'],
  ['--term-bright-blue', '#4a86d8', '#d6acff'],
  ['--term-bright-magenta', '#bf185a', '#ff92df'],
  ['--term-bright-cyan', '#047fb4', '#a4ffff'],
  ['--term-bright-white', '#2c2b31', '#ffffff'],
];

describe('the token values of the 023 palette', () => {
  it.each(UX_TABLE)('%s is %s in light and %s in dark', (name, lightValue, darkValue) => {
    expect(light[name]).toBe(lightValue);
    expect(dark[name]).toBe(darkValue);
  });

  it('the terminal cursor is the terminal text and the terminal selection is the selected fill', () => {
    for (const set of [light, dark]) {
      expect(set['--term-cursor']).toBe(set['--term-fg']);
      expect(set['--term-selection']).toBe(set['--color-selected']);
    }
  });

  it('the main process colours are the token values', () => {
    for (const [name, set] of [['light', light], ['dark', dark]] as const) {
      expect(THEME_COLOURS[name]).toEqual({ canvas: set['--color-canvas'], termBg: set['--term-bg'], termFg: set['--term-fg'] });
    }
  });
});

describe('depth and gradient tokens (023)', () => {
  const common = blockFor(css, ':root');

  it.each(['raised', 'lifted', 'overlay', 'modal', 'edge'])('--elevation-%s has a light and a dark shadow', (step) => {
    for (const set of [light, dark]) expect(set[`--elevation-${step}`]).toContain('var(--color-shadow)');
    expect(dark[`--elevation-${step}`]).not.toBe(light[`--elevation-${step}`]);
  });

  it('the flat step casts nothing', () => {
    expect(common['--elevation-flat']).toBe('none');
  });

  it.each([
    ['primary', 'primary'], ['primary-hover', 'primary-hover'], ['primary-active', 'primary-active'],
    ['danger', 'danger'], ['danger-hover', 'danger-hover'], ['danger-active', 'danger-active'],
    ['selected', 'selected'], ['frame-header', 'header'], ['frame-header-selected', 'header-selected'],
    ['sidebar', 'sidebar'], ['surface', 'surface'],
  ])('--gradient-%s runs between its two stops, which differ per theme', (gradient, stop) => {
    expect(common[`--gradient-${gradient}`]).toBe(`linear-gradient(var(--color-grad-${stop}-top), var(--color-grad-${stop}-bottom))`);
    for (const end of ['top', 'bottom']) {
      const name = `--color-grad-${stop}-${end}`;
      expect(light[name]).toBeDefined();
      expect(dark[name]).not.toBe(light[name]);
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
  ...['--color-fg', '--color-muted'].flatMap((text) => [...SURFACES, '--color-hover', '--color-selected', '--color-selected-row'].map((bg): [string, string] => [text, bg])),
  ...SURFACES.map((bg): [string, string] => ['--color-accent', bg]),
  ...SURFACES.map((bg): [string, string] => ['--color-error', bg]),
  ['--color-on-accent', '--color-accent'],
  ['--color-on-accent', '--color-accent-hover'],
  ['--color-on-accent', '--color-accent-active'],
  ['--color-on-danger', '--color-danger-hover'],
  ['--color-on-danger', '--color-danger-active'],
  ['--color-fg', '--color-hover-strong'],
  ['--color-muted', '--color-hover-strong'],
  ['--color-need', '--color-need-bg'],
  ['--color-error', '--color-error-bg'],
  ['--color-working', '--color-working-bg'],
  ['--color-idle', '--color-idle-bg'],
  ['--color-muted', '--color-neutral-bg'],
  ['--color-fg', '--color-need-bg'],
  ['--color-fg', '--color-error-bg'],
  ['--color-on-danger', '--color-danger-fill'],
  // Every gradient stop with the text drawn on it (023).
  ...['', '-hover', '-active'].flatMap((state) =>
    ['top', 'bottom'].flatMap((stop): [string, string][] => [
      ['--color-on-accent', `--color-grad-primary${state}-${stop}`],
      ['--color-on-danger', `--color-grad-danger${state}-${stop}`],
    ]),
  ),
  ...['header', 'header-selected', 'sidebar', 'surface'].flatMap((name) =>
    ['top', 'bottom'].flatMap((stop): [string, string][] => [
      ['--color-fg', `--color-grad-${name}-${stop}`],
      ['--color-muted', `--color-grad-${name}-${stop}`],
    ]),
  ),
  ['--color-fg', '--color-grad-selected-top'],
  ['--color-fg', '--color-grad-selected-bottom'],
  ['--color-need', '--color-grad-sidebar-top'],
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

// 023: one control size scale and one type scale. Renderer style sheets take font sizes and control heights from tokens.
describe('control size and type scales', () => {
  it('tokens.css defines the sm, md and lg control heights as 24, 32 and 40 px', () => {
    const sizes = blockFor(css, ':root');
    expect(sizes['--control-h-sm']).toBe('24px');
    expect(sizes['--control-h-md']).toBe('32px');
    expect(sizes['--control-h-lg']).toBe('40px');
  });

  it('the canvas grid lines are 1 px wide on screen', () => {
    expect(blockFor(css, ':root')['--grid-line']).toBe('1px');
  });

  function styleSheets(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return styleSheets(p);
      return e.name.endsWith('.css') && p !== tokensFile ? [p] : [];
    });
  }

  const sheets = styleSheets(path.join(root, 'src/renderer'));

  it('no style sheet outside tokens.css declares a literal font-size or a font shorthand with a literal size', () => {
    const literalFont = /font-size\s*:(?!\s*var\()|font\s*:[^;]*\d+(?:px|rem|em|pt)/;
    const offenders = sheets.filter((f) => literalFont.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('no style sheet outside tokens.css declares a literal font weight', () => {
    const literalWeight = /font-weight\s*:\s*(?!var\()[\w\d]/;
    const offenders = sheets.filter((f) => literalWeight.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('icons take the md size, and the sm size inside compact buttons', () => {
    const sizes = blockFor(css, ':root');
    expect([sizes['--icon-sm'], sizes['--icon-md'], sizes['--icon-lg']]).toEqual(['14px', '16px', 'var(--icon-md)']);
    const base = fs.readFileSync(path.join(root, 'src/renderer/styles/base.css'), 'utf8');
    expect(base).toMatch(/\n\.icon \{[^}]*width: var\(--icon-md\);\s*height: var\(--icon-md\);/);
    expect(base).toMatch(/button\.compact > \.icon \{\s*width: var\(--icon-sm\);\s*height: var\(--icon-sm\);/);
  });

  it('no style sheet outside tokens.css sets a control height to an off-scale or literal size value', () => {
    // 24, 32 and 40 px are the scale: they must come from --control-h-*, so no literal of those either.
    const literalControlHeight = /(?:^|[{;\s])(?:min-)?height\s*:\s*(?:24|28|30|32|40|44)px\b/m;
    const offenders = sheets.filter((f) => literalControlHeight.test(fs.readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

// 023: depth comes from tokens, and gradients only appear where requirement 11 allows them.
describe('shadows and gradients in style sheets', () => {
  const dir = path.join(root, 'src/renderer/styles');
  const rules = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.css') && name !== 'tokens.css')
    .flatMap((name) => [...fs.readFileSync(path.join(dir, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)])
    .map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));

  it('no style sheet outside tokens.css declares a literal box-shadow', () => {
    const literal = rules.filter(({ body }) =>
      [...body.matchAll(/box-shadow\s*:\s*([^;]+)/g)].some((m) => !/^(none|var\(--[\w-]+\)(,\s*var\(--[\w-]+\))*)$/.test(m[1].trim())),
    );
    expect(literal.map((r) => r.selector)).toEqual([]);
  });

  it('no style sheet outside tokens.css declares a literal gradient or a filter', () => {
    const literal = rules.filter(({ body }) => /gradient\(|(?:^|[;\s])(?:backdrop-)?filter\s*:(?!\s*none)/.test(body));
    expect(literal.map((r) => r.selector)).toEqual([]);
  });

  it('gradient tokens are used only on the elements requirement 11 lists', () => {
    // 061: the side pane's chrome (its tab strip and the toolbars under it) takes the sidebar gradient, by the user's decision.
    const allowed = /^(button\.(primary|destructive)(:(hover|active):not\(:disabled\))?|\.segmented__item\[data-selected\]|(\.frame-selected > )?\.frame-header|\.tree-pane|\.pane-splitter|\.settings-sidebar|\.menu|\.modal, dialog|\.side-pane|\.worktree-select, \.changes-panel__head, \.worktrees-panel__head|\.files-panel__head)$/;
    const used = rules.filter(({ body }) => body.includes('var(--gradient-'));
    expect(used.length).toBeGreaterThan(0);
    expect(used.map((r) => r.selector).filter((selector) => !allowed.test(selector))).toEqual([]);
  });
});

// 034: neutral greys and a blue accent. Requirement 1 (channel spread at most 6) and the accent hue band.
function hueOf(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}
function hueGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

const NEUTRAL_TOKENS = Object.keys(light).filter((name) =>
  /^--color-(canvas|sidebar|frame|surface|hover|hover-strong|selected|selected-row|fg|muted|border|border-strong|grid|grid-major|track|neutral-bg|shadow|highlight|backdrop|grad-(selected|header|header-selected|sidebar|surface)-(top|bottom))$/.test(name) ||
  /^--term-(bg|fg|cursor|selection)$/.test(name),
);

describe('neutral greys and blue accent (034)', () => {
  it('requirement 1 covers the neutral token list', () => {
    expect(NEUTRAL_TOKENS.length).toBeGreaterThan(30);
  });

  for (const [theme, set] of [['light', light], ['dark', dark]] as const) {
    it(`${theme}: surface, text, border, hover, selection, track, grid and depth base tokens are neutral (spread at most 6)`, () => {
      for (const name of NEUTRAL_TOKENS) {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(set[name].slice(i, i + 2), 16));
        expect(Math.max(r, g, b) - Math.min(r, g, b), name).toBeLessThanOrEqual(6);
      }
    });

    it(`${theme}: the accent group is blue (hue 200 to 230)`, () => {
      const accentGroup = [
        '--color-accent', '--color-accent-hover', '--color-accent-active',
        '--color-grad-primary-top', '--color-grad-primary-bottom',
        '--color-grad-primary-hover-top', '--color-grad-primary-hover-bottom',
        '--color-grad-primary-active-top', '--color-grad-primary-active-bottom',
      ];
      for (const name of accentGroup) {
        const h = hueOf(set[name]);
        expect(h, name).toBeGreaterThanOrEqual(200);
        expect(h, name).toBeLessThanOrEqual(230);
      }
    });

    it(`${theme}: hover, selected and hover-strong are three different greys`, () => {
      const values = new Set([set['--color-hover'], set['--color-selected'], set['--color-hover-strong']]);
      expect(values.size).toBe(3);
    });
  }

  it('dark: the working status hue is at least 20 degrees from the accent hue', () => {
    expect(hueGap(hueOf(dark['--color-working']), hueOf(dark['--color-accent']))).toBeGreaterThanOrEqual(20);
  });

  it('status hues are the 023 hues (rotation at most 10 degrees)', () => {
    const before: Record<string, [string, string]> = {
      '--color-need': ['#a34d14', '#ffb86c'],
      '--color-error': ['#be3627', '#ff7a7a'],
      '--color-working': ['#036a96', '#8be9fd'],
      '--color-idle': ['#14710a', '#50fa7b'],
      '--color-danger-fill': ['#cb3a2a', '#ff5555'],
    };
    for (const [name, [lv, dv]] of Object.entries(before)) {
      expect(hueGap(hueOf(light[name]), hueOf(lv)), `${name} light`).toBeLessThanOrEqual(10);
      expect(hueGap(hueOf(dark[name]), hueOf(dv)), `${name} dark`).toBeLessThanOrEqual(10);
    }
  });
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
