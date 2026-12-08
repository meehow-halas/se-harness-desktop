// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';

// 038 R4, D1: every enabled clickable element shows the pointer over its whole area, children included. Disabled items,
// resize handles and text inputs keep their cursor. The app's real stylesheets are applied.
beforeAll(() => {
  for (const file of ['tokens.css', 'base.css', 'controls.css', 'app.css', 'sessions.css']) {
    const style = document.createElement('style');
    style.textContent = readFileSync(`src/renderer/styles/${file}`, 'utf8');
    document.head.appendChild(style);
  }
});

function cursorOf(html: string, selector: string): string {
  document.body.innerHTML = html;
  const el = document.querySelector(selector);
  if (!el) throw new Error(`no ${selector}`);
  return getComputedStyle(el).cursor;
}

describe('pointer cursor (038 R4)', () => {
  it.each([
    ['a menu item and the text inside it', '<div role="menu"><div role="menuitem" class="menu__item"><span class="t">Rename…</span></div></div>'],
    ['a menu item shortcut', '<div role="menuitem" class="menu__item menu__item--shortcut"><span>Zoom in</span><kbd class="t">⌘=</kbd></div>'],
    ['the icon inside a button', '<button type="button" class="icon-button"><svg class="t"></svg></button>'],
    ['the name inside a tree row', '<button type="button" role="treeitem" class="tree-item"><span class="tree-name t">api</span></button>'],
    ['a files tree row', '<div role="treeitem" tabindex="0"><span class="t">src</span></div>'],
    ['a tab', '<div role="tab" class="tabs__tab"><span class="t">General</span></div>'],
    ['a palette row', '<div role="option" class="palette__row"><span class="palette__name t">Fix bug</span></div>'],
    ['a link', '<a href="#settings"><span class="t">Settings</span></a>'],
    ['a segmented option', '<div class="segmented"><div role="radio" class="segmented__item"><span class="t">Split view</span></div></div>'],
  ])('shows the pointer over %s', (_label, html) => {
    expect(cursorOf(html, '.t')).toBe('pointer');
    const item = document.querySelector('.t')?.closest('[role="menuitem"], [role="treeitem"], [role="tab"], [role="option"], [role="radio"], button, a');
    expect(item).not.toBeNull();
    expect(getComputedStyle(item ?? document.body).cursor).toBe('pointer');
  });

  it('keeps the cursor of disabled items', () => {
    expect(cursorOf('<div role="menuitem" class="menu__item" data-disabled aria-disabled="true"><span class="t">Open shell</span></div>', '.t')).toBe('default');
    expect(cursorOf('<button type="button" disabled><span class="t">Add</span></button>', 'button')).toBe('not-allowed');
    expect(cursorOf('<div role="option" class="palette__row" aria-disabled="true"><span class="t">x</span></div>', '.t')).toBe('default');
  });

  it('keeps the cursor of text inputs inside a clickable item and of resize handles', () => {
    expect(cursorOf('<div role="treeitem"><input class="t" type="text" /></div>', '.t')).toBe('text');
    expect(cursorOf('<div class="resize-handle resize-e t"></div>', '.t')).toBe('ew-resize');
    expect(cursorOf('<div class="pane-splitter t"></div>', '.t')).toBe('col-resize');
  });
});
