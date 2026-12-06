import { describe, expect, it } from 'vitest';
import { isMenuKey, nextMenuIndex } from '../../src/renderer/ui/menuKeys';

// The keys that open an object's menu, and the list movement of the result lists (017). Movement inside an open
// menu is React Aria's (026 D7): menu.dom.test.ts covers it.
describe('the keys that open an object menu', () => {
  it('the ContextMenu key and Shift+F10, not F10 alone', () => {
    expect(isMenuKey({ key: 'ContextMenu', shiftKey: false })).toBe(true);
    expect(isMenuKey({ key: 'F10', shiftKey: true })).toBe(true);
    expect(isMenuKey({ key: 'F10', shiftKey: false })).toBe(false);
    expect(isMenuKey({ key: 'Enter', shiftKey: true })).toBe(false);
  });
});

describe('list movement keys (017)', () => {
  it.each([
    ['ArrowDown', 0, 1],
    ['ArrowDown', 3, 0],
    ['ArrowUp', 0, 3],
    ['ArrowUp', 2, 1],
    ['Home', 2, 0],
    ['End', 1, 3],
  ])('%s from item %i focuses item %i of 4', (key, from, to) => {
    expect(nextMenuIndex(from, key, 4)).toBe(to);
  });

  it('other keys and an empty list do nothing', () => {
    expect(nextMenuIndex(1, 'a', 4)).toBeNull();
    expect(nextMenuIndex(0, 'ArrowDown', 0)).toBeNull();
  });
});
