// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

// The side pane takes the sidebar's tone in both themes; its terminal reads --term-bg where it sits.
beforeAll(() => {
  for (const file of ['tokens.css', 'base.css', 'app.css', 'sessions.css']) {
    const style = document.createElement('style');
    style.textContent = readFileSync(`src/renderer/styles/${file}`, 'utf8');
    document.head.appendChild(style);
  }
});

function tokens(theme: 'light' | 'dark'): { pane: string; term: string; outside: string } {
  document.documentElement.setAttribute('data-theme', theme);
  document.body.innerHTML = '<section class="side-pane"><div class="terminal-view" id="in"></div></section><div class="terminal-view" id="out"></div>';
  const inside = document.getElementById('in');
  const outside = document.getElementById('out');
  if (!inside || !outside) throw new Error('no fixture');
  const root = getComputedStyle(document.documentElement);
  return {
    pane: root.getPropertyValue('--color-side-pane-bg').trim(),
    term: getComputedStyle(inside).getPropertyValue('--term-bg').trim(),
    outside: getComputedStyle(outside).getPropertyValue('--term-bg').trim(),
  };
}

describe('side pane tone', () => {
  it.each(['light', 'dark'] as const)('the %s theme gives the pane terminal the side-pane colour, other terminals keep theirs', (theme) => {
    const { pane, term, outside } = tokens(theme);
    expect(pane).toMatch(/^#[0-9a-f]{6}$/i);
    expect(term).toBe(pane);
    expect(outside).not.toBe(pane);
  });

  it('differs between the light and dark themes', () => {
    expect(tokens('light').pane).not.toBe(tokens('dark').pane);
  });
});

describe('full-body side pane', () => {
  it('fills the viewport height like the session view', () => {
    document.body.innerHTML = '<section class="viewport-pane"><section class="side-pane side-pane--full" id="pane"></section></section>';
    const pane = document.getElementById('pane');
    if (!pane) throw new Error('no fixture');
    expect(getComputedStyle(pane).height).toBe('100%');
  });
});
