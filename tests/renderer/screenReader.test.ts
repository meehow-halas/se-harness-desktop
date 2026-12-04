import { describe, expect, it } from 'vitest';
import { SCREEN_READER_KEY, screenReaderModeOn } from '../../src/renderer/terminal/screenReader';

describe('screen reader mode (006 D11)', () => {
  it('is on when the OS reports assistive technology, whatever the toggle says', () => {
    expect(screenReaderModeOn(true, false)).toBe(true);
    expect(screenReaderModeOn(true, true)).toBe(true);
  });

  it('is on when only the Settings toggle is on (fallback without an OS report)', () => {
    expect(screenReaderModeOn(false, true)).toBe(true);
  });

  it('is off when neither the OS nor the toggle asks for it', () => {
    expect(screenReaderModeOn(false, false)).toBe(false);
  });

  it('stores the toggle under its own settings key', () => {
    expect(SCREEN_READER_KEY).toBe('terminal.screenReaderMode');
  });
});
