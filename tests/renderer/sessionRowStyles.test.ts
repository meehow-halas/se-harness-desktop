import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Stylesheet test (132): a session row sits one indent step below its workspace row and keeps the shared columns.

const styles = path.resolve(__dirname, '../../src/renderer/styles');
const sheet = (file: string): string => fs.readFileSync(path.join(styles, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// What the cascade gives `selector`: rules of one selector, in file order.
function declarations(selector: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const [, selectors, body] of sheet('app.css').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(/,\s*\n/).some((s) => s.trim() === selector)) continue;
    for (const line of body.split(';')) {
      const at = line.indexOf(':');
      if (at > 0) found[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
  }
  return found;
}

const token = (name: string): number => Number(new RegExp(`${name}:\\s*(\\d+)px`).exec(sheet('tokens.css'))?.[1]);

function indentPx(selector: string): number {
  const value = declarations(selector)['--tree-indent'];
  if (value === '0px') return 0;
  if (value === 'var(--space-4)') return token('--space-4');
  const times = /^calc\(var\(--space-4\) \* (\d+)\)$/.exec(value ?? '');
  if (!times) throw new Error(`unreadable indent of ${selector}: ${value}`);
  return token('--space-4') * Number(times[1]);
}

describe('session rows sit one level below their workspace (132)', () => {
  it('indents project, workspace and session rows by 0, 1 and 2 steps', () => {
    const step = token('--space-4');
    expect([indentPx('.tree-node'), indentPx('.workspace-node'), indentPx('.session-node')]).toEqual([0, step, 2 * step]);
    expect(indentPx('.session-node')).toBeGreaterThan(indentPx('.workspace-node'));
  });

  it('gives the session name the count track, which is at least as wide as the extra indent', () => {
    expect(declarations('.session-node > button.tree-item')['grid-column']).toBe('3 / 5');
    const chip = Number.parseInt(declarations('.tree-node')['--tree-chip-slot'], 10);
    expect(chip).toBeGreaterThanOrEqual(indentPx('.session-node') - indentPx('.workspace-node'));
    // The session rule wins over the shared one only by coming after it.
    const css = sheet('app.css');
    expect(css.indexOf('.session-node > button.tree-item')).toBeGreaterThan(css.indexOf('.tree-node > button.tree-item'));
  });

  it('keeps the status and "..." tracks shared with the workspace row, and project and workspace names in place', () => {
    expect(declarations('.session-node > .tree-status__visual')['grid-column']).toBe('5');
    expect(declarations('.tree-node > .tree-slot-status')['grid-column']).toBe('5');
    expect(declarations('.tree-node > .node-menu')['grid-column']).toBe('6');
    expect(declarations('.tree-node > button.tree-item')['grid-column']).toBe('3');
    expect(declarations('.tree-node:not(.workspace-node):not(.session-node) > button.tree-item')['grid-column']).toBe('2 / 4');
    expect(declarations('.tree-node > .tree-chevron')['grid-column']).toBe('2');
  });

  it('keeps the muted mark at 3:1 or more on the hover and selected rows of both themes', () => {
    // Each colour is declared once per theme, light first.
    const values = (name: string): string[] => [...sheet('tokens.css').matchAll(new RegExp(`${name}:\\s*#([0-9a-f]{6})`, 'g'))].map((m) => m[1]);
    const luminance = (hex: string): number => {
      const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const muted = values('--color-muted');
    expect(muted.length).toBeGreaterThanOrEqual(2);
    expect(declarations('.tree-chevron-slot').color).toBe('var(--color-muted)');
    for (const background of ['--color-hover', '--color-selected-row']) {
      const behind = values(background);
      expect(behind).toHaveLength(muted.length);
      muted.forEach((fg, theme) => {
        const [light, dark] = [luminance(fg), luminance(behind[theme])].sort((a, b) => b - a);
        expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(3);
      });
    }
  });
});
