import { describe, expect, it } from 'vitest';
import { followTheme, terminalLook } from '../../src/renderer/terminal/terminalTheme';

// Each token answers with its own name, padded as computed style pads custom properties.
const read = (token: string) => ` value of ${token} `;

describe('open terminal look (017)', () => {
  it('takes every colour and the font from the tokens, at 13 px', () => {
    const look = terminalLook(read);
    expect(look.fontSize).toBe(13);
    expect(look.minimumContrastRatio).toBe(4.5);
    expect(look.fontFamily).toBe('value of --font-mono');
    const expected: Record<string, string> = {
      background: 'bg', foreground: 'fg', cursor: 'cursor', cursorAccent: 'bg', selectionBackground: 'selection',
    };
    for (const name of ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']) {
      expected[name] = name;
      expected[`bright${name[0].toUpperCase()}${name.slice(1)}`] = `bright-${name}`;
    }
    expect(look.theme).toEqual(Object.fromEntries(Object.entries(expected).map(([k, v]) => [k, `value of --term-${v}`])));
  });

  it('follows changes of the theme attribute until stopped', () => {
    const seen: unknown[] = [];
    let fire = (): void => undefined;
    class Fake {
      constructor(callback: () => void) {
        fire = callback;
      }
      observe(target: Node, options: MutationObserverInit) {
        seen.push(target, options);
      }
      disconnect() {
        fire = () => undefined;
      }
    }
    const root = {} as Node;
    let changes = 0;
    const stop = followTheme(root, () => changes++, Fake);
    fire();
    expect(seen).toEqual([root, { attributes: true, attributeFilter: ['data-theme'] }]);
    expect(changes).toBe(1);
    stop();
    fire();
    expect(changes).toBe(1);
  });
});
