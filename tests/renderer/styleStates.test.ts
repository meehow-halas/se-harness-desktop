import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAP } from '../../src/shared/canvasLayout';

// 023 review fixes: state looks that only the cascade carries. Each case names the rule that must win and what it sets.
const dir = path.resolve(__dirname, '../../src/renderer/styles');

function declarations(file: string, selector: string): Record<string, string> {
  const css = fs.readFileSync(path.join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const found: Record<string, string> = {};
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const list = selectors.split(/,\s*\n/).map((s) => s.trim());
    if (!list.includes(selector)) continue;
    for (const line of body.split(';')) {
      const at = line.indexOf(':');
      if (at > 0) found[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
  }
  return found;
}

describe('text keeps its contrast under hover and press', () => {
  it.each(['hover', 'active'])('the needs-input button keeps the need fill on %s', (state) => {
    expect(declarations('app.css', `button.needs-input:${state}:not(:disabled)`).background).toBe('var(--color-need-bg)');
  });

  it.each(['.cost-summary__unpriced button', 'button.cost-set-price'])('%s switches to the foreground colour', (button) => {
    for (const state of ['hover', 'active']) {
      expect(declarations('sessions.css', `${button}:${state}:not(:disabled)`).color).toBe('var(--color-fg)');
    }
  });

  it('Set price rests on the surface fill, where accent text passes', () => {
    expect(declarations('sessions.css', 'button.cost-set-price').background).toBe('var(--color-surface)');
  });
});

describe('fields, tabs and menu items', () => {
  it('a disabled text field beats the resting field rule and uses the soft outline', () => {
    const rule = declarations('base.css', "input:not([type='checkbox']):not([type='radio']):disabled");
    expect(rule.background).toBe('var(--color-neutral-bg)');
    expect(rule['border-color']).toBe('var(--color-border)');
  });

  it('a textarea is at least four lines high', () => {
    expect(declarations('base.css', 'textarea')['min-height']).toBe('calc(4lh + 2 * var(--space-2) + 2px)');
  });

  it('tabs have rounded top corners, md padding and body type', () => {
    const tab = declarations('controls.css', '.tabs__tab');
    expect([tab['border-radius'], tab.padding, tab.font]).toEqual(['var(--radius-control) var(--radius-control) 0 0', '0 var(--control-pad-md)', 'var(--text-body)']);
    expect(tab['font-weight']).toBeUndefined();
  });

  it('a menu item with a shortcut lays both on one line', () => {
    const item = declarations('base.css', '.menu__item.menu__item--shortcut');
    expect([item['flex-direction'], item['justify-content']]).toEqual(['row', 'space-between']);
  });

  it('a menu item centres its label in the item', () => {
    const item = declarations('base.css', '.menu__item');
    expect([item['flex-direction'], item['justify-content']]).toEqual(['column', 'center']);
  });
});

describe('selection survives hover, and cards are raised', () => {
  it('hover does not repaint a checked segment', () => {
    expect(declarations('base.css', '.segmented__item[data-hovered]:not([data-disabled]):not([data-selected])').background).toBeDefined();
  });

  it('the button of a tree row stays clear so the row selection shows', () => {
    expect(declarations('app.css', 'button.tree-item:hover:not(:disabled)').background).toBe('transparent');
    expect(declarations('app.css', '.tree-node.selected button.tree-item:active:not(:disabled)').background).toBe('transparent');
  });

  it.each([
    ['app.css', '.centred-card'],
    ['sessions.css', '.project-overview__facts > div'],
  ])('%s %s is a raised card', (file, selector) => {
    const card = declarations(file, selector);
    expect([card.background, card['box-shadow']]).toEqual(['var(--color-frame)', 'var(--elevation-raised)']);
  });
});

describe('selection is shown by the background alone', () => {
  it.each([
    ['app.css', '.tree-node.selected'],
    ['app.css', '.palette__row--active'],
  ])('%s %s uses the selected row fill and draws no bar', (file, selector) => {
    const row = declarations(file, selector);
    expect(row.background).toBe('var(--color-selected-row)');
    expect(row['box-shadow']).toBeUndefined();
  });

  it('a selected tab or segment casts only the raised shadow', () => {
    expect(fs.readFileSync(path.join(dir, 'tokens.css'), 'utf8')).toContain('--selection-tab: var(--elevation-raised);');
  });
});

describe('frame body', () => {
  it('pads the tiles by the tile gap, which the frame size formulas assume', () => {
    expect(declarations('app.css', '.frame-body').padding).toBe('var(--space-4)');
    expect(fs.readFileSync(path.join(dir, 'tokens.css'), 'utf8')).toContain(`--space-4: ${GAP}px;`);
  });
});

describe('archive workspace row', () => {
  it('centres its text and pads it, without the heading margin', () => {
    expect(declarations('sessions.css', '.archive-group').margin).toBe('0');
    const toggle = declarations('sessions.css', '.archive-group__toggle');
    expect([toggle['align-content'], toggle.padding]).toEqual(['center', 'var(--space-1) var(--space-2)']);
    expect(declarations('sessions.css', '.archive-group-row').padding).toBe('0 var(--space-2) 0 0');
  });
});

describe('select chevron', () => {
  it('is drawn inside the trigger, which lays the value and the chevron on one line', () => {
    const trigger = declarations('controls.css', '.select__trigger');
    expect([trigger.display, trigger['justify-content'], trigger.padding]).toEqual(['inline-flex', 'space-between', '0 var(--control-pad-md)']);
    expect(declarations('controls.css', '.select__chevron').color).toBe('var(--color-muted)');
  });
});

describe('focus region lines (096)', () => {
  const body = ".open-view__body[data-focus-region]";
  it.each([
    ['harness', `${body} > .open-view__session::after`, ".open-view__body[data-focus-region='harness'] > .open-view__session::after"],
    ['pane', `${body} > .side-pane::after`, ".open-view__body[data-focus-region='pane'] > .side-pane::after"],
  ])('%s has a non-blocking bottom line that shows only for its own region', (_region, line, active) => {
    // The reduced-motion block is parsed too, and its `transition: none` comes last.
    expect(declarations('sessions.css', line)).toMatchObject({
      position: 'absolute', bottom: '0', height: '2px', background: 'var(--color-accent)', opacity: '0', 'pointer-events': 'none', transition: 'none',
    });
    expect(declarations('sessions.css', line).top).toBeUndefined();
    expect(declarations('sessions.css', active).opacity).toBe('1');
  });
});
