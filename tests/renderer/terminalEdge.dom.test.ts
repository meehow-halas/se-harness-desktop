// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

// tmux's scrollbar is the terminal's last column: nothing may sit between it and the right edge of the view.
beforeAll(() => {
  for (const file of ['tokens.css', 'base.css', 'app.css', 'sessions.css']) {
    const style = document.createElement('style');
    style.textContent = readFileSync(`src/renderer/styles/${file}`, 'utf8');
    document.head.appendChild(style);
  }
});

describe('terminal right edge', () => {
  it('keeps no right padding and pushes the leftover width to the left of the screen', () => {
    document.body.innerHTML =
      '<div class="terminal-view"><div class="terminal-view__screen" id="screen">' +
      '<div class="terminal-view__xterm"><div class="xterm"><div class="xterm-screen" id="xs"></div></div></div></div></div>';
    const screen = document.getElementById('screen');
    const xs = document.getElementById('xs');
    if (!screen || !xs) throw new Error('no fixture');
    const style = getComputedStyle(screen);
    expect(style.paddingRight).toBe('0px');
    expect(style.paddingLeft).not.toBe('0px');
    // Half of the 12 px it used to be.
    expect(style.paddingLeft).toMatch(/^(6px|calc\(12px \/ 2\)|calc\(var\(--space-3\) \/ 2\))$/);
    expect(getComputedStyle(xs).marginLeft).toBe('auto');
  });
});
