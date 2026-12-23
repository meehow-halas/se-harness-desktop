// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { highlightCode } from '../../src/renderer/files/codeHighlight';
import { renderMarkdown } from '../../src/renderer/files/markdownPreview';
import { highlightMarkdownSource } from '../../src/renderer/files/markdownSource';

// The colours of Markdown (103), read through the real stylesheets: which token each part takes, and its contrast.
const styles = path.resolve(__dirname, '../../src/renderer/styles');
const read = (file: string): string => fs.readFileSync(path.join(styles, file), 'utf8');

beforeAll(() => {
  const style = document.createElement('style');
  style.textContent = read('tokens.css') + read('sessions.css');
  document.head.append(style);
});
afterEach(() => {
  document.body.innerHTML = '';
});

function formatted(source: string): HTMLElement {
  document.body.innerHTML = `<div class="files-preview__content files-preview__markdown"><div class="files-preview__markdown-body">${renderMarkdown(source)}</div></div>`;
  return document.body;
}

const THEMES = ['light', 'dark'] as const;
const theme = (name: string): void => {
  document.documentElement.dataset.theme = name;
};
// The value of a token in the theme now set, as getComputedStyle writes a colour.
function token(name: string): string {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`${name} is not a #rrggbb colour: ${hex}`);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}
function pick(root: ParentNode, selector: string, text?: string): HTMLElement {
  const found = [...root.querySelectorAll<HTMLElement>(selector)].find((el) => text === undefined || el.textContent === text);
  if (found === undefined) throw new Error(`no ${selector} ${text ?? ''}`);
  return found;
}
const colour = (el: Element): string => getComputedStyle(el).color;

function contrast(a: string, b: string): number {
  const luminance = (rgb: string): number => {
    const [r, g, bl] = (rgb.match(/\d+/g) ?? []).map((n) => {
      const v = Number(n) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const DOC = '---\nid: abc\nn: 3\n---\n\n# Head [in](x)\n\nbody [link](y)\n\n> quote [far](z)\n>\n> ```\n> plain\n> ```\n\n```ts\nconst s = "x";\n```\n\n```\nnone\n```\n';

describe.each(THEMES)('formatted Markdown colours, %s theme (103)', (name) => {
  it('headings, links and quotes take their own tokens, body text the foreground', () => {
    theme(name);
    const root = formatted(DOC);
    expect(colour(pick(root, 'h1'))).toBe(token('--syntax-keyword'));
    expect(colour(pick(root, 'p', 'body link'))).toBe(token('--color-fg'));
    const quote = getComputedStyle(pick(root, 'blockquote'));
    expect(quote.color).toBe(token('--syntax-comment'));
    expect(quote.borderLeft).toBe(`3px solid ${token('--color-border-strong')}`);
    // Also inside a heading and a quote.
    for (const text of ['in', 'link', 'far']) {
      const link = pick(root, '.md-link', text);
      expect(colour(link)).toBe(token('--color-accent'));
      expect(getComputedStyle(link).textDecoration).toContain('underline');
    }
    const body = colour(pick(root, 'p', 'body link'));
    for (const el of [pick(root, 'h1'), pick(root, '.md-link', 'link'), pick(root, 'blockquote')]) expect(colour(el)).not.toBe(body);
  });

  it('tokens are coloured in front matter and fences; a fence without a language keeps the foreground, also in a quote', () => {
    theme(name);
    const root = formatted(DOC);
    const front = pick(root, '.md-frontmatter');
    expect(colour(pick(front, '.hljs-attr'))).toBe(token('--syntax-builtin'));
    expect(colour(pick(front, '.hljs-string'))).toBe(token('--syntax-string'));
    expect(colour(pick(front, '.hljs-number'))).toBe(token('--syntax-number'));
    expect(getComputedStyle(front).borderTopWidth).toBe('1px');
    expect(colour(pick(root, 'code .hljs-keyword'))).toBe(token('--syntax-keyword'));
    expect(colour(pick(root, 'code .hljs-string'))).toBe(token('--syntax-string'));
    for (const text of ['none\n', 'plain\n']) expect(colour(pick(root, 'pre code', text))).toBe(token('--color-fg'));
  });

  it('every colour used has at least 4.5:1 on each background of the previews', () => {
    theme(name);
    const texts = ['keyword', 'string', 'comment', 'number', 'function', 'type', 'builtin', 'variable'].map((n) => `--syntax-${n}`);
    for (const text of [...texts, '--color-accent', '--color-fg']) {
      for (const back of ['--color-canvas', '--color-surface', '--color-side-pane-bg', '--color-side-pane-body-bg']) {
        expect(contrast(token(text), token(back)), `${text} on ${back}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

// The source view as Files draws it, and as the Tasks tab does (no line numbers, so no code class around it).
function sourceView(html: string, files: boolean): HTMLElement {
  document.body.innerHTML = `<div class="files-preview__content${files ? ' files-preview__code' : ''}"><pre class="files-preview__text">${html}</pre></div>`;
  return document.body;
}

describe.each(THEMES)('Markdown source colours, %s theme (103)', (name) => {
  it.each([['Files and Artifacts', true], ['the Tasks tab', false]])('each part takes its token in %s', (_place, files) => {
    theme(name);
    const root = sourceView(highlightMarkdownSource('---\nid: abc\nlist:\n  - x\n---\n\n# Head\n\nplain\n\n- **b** *i* `c` [t](http://u)\n\n> quote\n\n```ts\nconst a = 1;\n```\n'), files);
    const heading = getComputedStyle(pick(root, '.hljs-section'));
    expect(heading.color).toBe(token('--syntax-keyword'));
    expect(heading.fontWeight).toBe('600');
    expect(getComputedStyle(pick(root, '.hljs-strong')).fontWeight).toBe('700');
    expect(getComputedStyle(pick(root, '.hljs-emphasis')).fontStyle).toBe('italic');
    const body = token('--color-fg');
    for (const plain of ['.hljs-strong', '.hljs-emphasis', '.md-source']) expect(colour(pick(root, plain))).toBe(body);
    expect(colour(pick(root, '.md-source .hljs-bullet'))).toBe(token('--syntax-type'));
    for (const code of root.querySelectorAll('.hljs-code')) expect(colour(code)).toBe(token('--syntax-builtin'));
    expect(colour(pick(root, '.md-source .hljs-string'))).toBe(token('--syntax-string'));
    expect(colour(pick(root, '.hljs-link'))).toBe(token('--color-accent'));
    expect(colour(pick(root, '.hljs-quote'))).toBe(token('--syntax-comment'));
    // Front matter: the YAML colours of the formatted view and of a .yaml file, where a list dash has none.
    expect(colour(pick(root, '.hljs-attr'))).toBe(token('--syntax-builtin'));
    expect(colour(pick(root, '.hljs-string', 'abc'))).toBe(token('--syntax-string'));
    expect(colour(pick(root, '.hljs-meta'))).toBe(token('--syntax-comment'));
    expect(colour(pick(root, ':not(.md-source) > .hljs-bullet'))).toBe(body);
  });

  it('a .yaml and an .ini-like file keep their colours', () => {
    theme(name);
    const yaml = sourceView(highlightCode('a:\n  - x\n', 'a.yaml'), true);
    expect(colour(pick(yaml, '.hljs-bullet'))).toBe(token('--color-fg'));
    const ini = sourceView(highlightCode('[part]\nk = 1\n', 'a.toml'), true);
    const section = getComputedStyle(pick(ini, '.hljs-section'));
    expect(section.color).toBe(token('--syntax-function'));
    expect(section.fontWeight).toBe('400');
  });
});
