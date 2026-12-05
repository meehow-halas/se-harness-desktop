import { describe, expect, it } from 'vitest';
import { trackPointerFocus } from '../../src/renderer/ui/pointerFocus';

describe('focus ring after a pointer click', () => {
  const setup = () => {
    const target = new EventTarget();
    const root = { dataset: {} as Record<string, string | undefined> };
    const stop = trackPointerFocus(target, root);
    return {
      stop,
      click: () => target.dispatchEvent(new Event('pointerdown')),
      key: (key: string) => target.dispatchEvent(Object.assign(new Event('keydown'), { key })),
      byPointer: () => 'pointerFocus' in root.dataset,
    };
  };

  it('stays pointer focus while only modifiers go down', () => {
    const s = setup();
    expect(s.byPointer()).toBe(false);
    s.click();
    for (const k of ['Shift', 'Control', 'Alt', 'Meta']) s.key(k);
    expect(s.byPointer()).toBe(true);
  });

  it('any other key means the keyboard is in use; a new click goes back', () => {
    const s = setup();
    for (const k of ['Tab', 'ArrowLeft', 'Enter', 'a']) {
      s.click();
      s.key(k);
      expect(s.byPointer()).toBe(false);
    }
    s.click();
    expect(s.byPointer()).toBe(true);
  });

  it('stopping removes the mark and the listeners', () => {
    const s = setup();
    s.click();
    s.stop();
    expect(s.byPointer()).toBe(false);
    s.click();
    expect(s.byPointer()).toBe(false);
  });
});
