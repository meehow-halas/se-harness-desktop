import { describe, expect, it } from 'vitest';
import { createMenuClaim, isMenuKey, menuKeyAction, nextMenuIndex, placeMenu } from '../../src/renderer/ui/menuKeys';

const view = { width: 800, height: 600 };
const size = { width: 200, height: 150 };
const anchor = (left: number, top: number) => ({ left, top, right: left + 28, bottom: top + 28 });

describe('menu placement (017: never clipped by the window edge)', () => {
  it('opens under the anchor, right edges aligned or at its left edge', () => {
    expect(placeMenu(anchor(400, 100), size, view, 'end')).toEqual({ left: 228, top: 132 });
    expect(placeMenu(anchor(400, 100), size, view, 'start')).toEqual({ left: 400, top: 132 });
  });

  it('opens above when there is no room below', () => {
    expect(placeMenu(anchor(400, 560), size, view, 'start').top).toBe(406);
  });

  it.each([
    [anchor(0, 0), 'end' as const],
    [anchor(790, 590), 'start' as const],
    [anchor(-300, 900), 'start' as const],
  ])('stays inside the window for anchor %j', (box, align) => {
    const place = placeMenu(box, size, view, align);
    expect(place.left).toBeGreaterThanOrEqual(8);
    expect(place.top).toBeGreaterThanOrEqual(8);
    expect(place.left + size.width).toBeLessThanOrEqual(view.width - 8);
    expect(place.top + size.height).toBeLessThanOrEqual(view.height - 8);
  });
});

describe('the keys that open an object menu', () => {
  it('the ContextMenu key and Shift+F10, not F10 alone', () => {
    expect(isMenuKey({ key: 'ContextMenu', shiftKey: false })).toBe(true);
    expect(isMenuKey({ key: 'F10', shiftKey: true })).toBe(true);
    expect(isMenuKey({ key: 'F10', shiftKey: false })).toBe(false);
    expect(isMenuKey({ key: 'Enter', shiftKey: true })).toBe(false);
  });
});

describe('keys in an open menu (017)', () => {
  it.each([
    ['ArrowDown', 0, 1],
    ['ArrowDown', 3, 0],
    ['ArrowUp', 0, 3],
    ['ArrowUp', 2, 1],
    ['Home', 2, 0],
    ['End', 1, 3],
  ])('%s from item %i focuses item %i of 4', (key, from, to) => {
    expect(nextMenuIndex(from, key, 4)).toBe(to);
    expect(menuKeyAction(key, from, 4)).toEqual({ kind: 'focus', index: to });
  });

  it('with no item focused, Down starts from the first one', () => {
    expect(menuKeyAction('ArrowDown', -1, 4)).toEqual({ kind: 'focus', index: 1 });
  });

  it('Escape closes and is consumed; Tab closes and is left to move on from the object', () => {
    expect(menuKeyAction('Escape', 1, 4)).toEqual({ kind: 'close', preventDefault: true });
    expect(menuKeyAction('Tab', 1, 4)).toEqual({ kind: 'close', preventDefault: false });
  });

  it('other keys do nothing', () => {
    expect(menuKeyAction('a', 1, 4)).toBeNull();
    expect(menuKeyAction('Enter', 1, 4)).toBeNull();
    expect(menuKeyAction('ArrowDown', 0, 0)).toBeNull();
  });
});

describe('one menu open at a time (017)', () => {
  it('opening a second menu closes the first; a released menu is not closed again', () => {
    const claim = createMenuClaim();
    const closed: string[] = [];
    const releaseA = claim(() => closed.push('a'));
    claim(() => closed.push('b'));
    expect(closed).toEqual(['a']);
    // The first menu's late release must not free the second one's claim.
    releaseA();
    const releaseC = claim(() => closed.push('c'));
    expect(closed).toEqual(['a', 'b']);
    releaseC();
    claim(() => closed.push('d'));
    expect(closed).toEqual(['a', 'b']);
  });
});
