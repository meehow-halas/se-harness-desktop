import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const tokensFile = path.join(root, 'src/renderer/styles/tokens.css');

// Returns the declarations inside the block whose selector list is exactly `selector`.
function blockFor(css: string, selector: string): Record<string, string> {
  const re = new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'g');
  const out: Record<string, string> = {};
  for (const m of css.matchAll(re)) {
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
});
