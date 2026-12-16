import { describe, expect, it } from 'vitest';
import { chordFor, copyChordText, copyHintText, enterSequenceFor, selectionModifierText, type KeyLike } from '../../src/renderer/terminal/chords';
import { decodeOsc52 } from '../../src/renderer/terminal/osc52';
import { focusOnAttach } from '../../src/renderer/terminal/TerminalView';

const key = (k: string, mods: Partial<Omit<KeyLike, 'key'>> = {}): KeyLike => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  ...mods,
});

// D9: the chords the app takes; everything else reaches the harness. Ctrl+C never does.
describe('chordFor', () => {
  it.each([
    ['macOS Cmd+C', key('c', { metaKey: true }), true, 'copy'],
    ['macOS Cmd+V', key('v', { metaKey: true }), true, 'paste'],
    ['macOS Cmd+Shift+W is archive, not back (048)', key('W', { metaKey: true, shiftKey: true }), true, null],
    ['macOS Cmd+Shift+B', key('B', { metaKey: true, shiftKey: true }), true, 'focusBar'],
    ['macOS Cmd+Shift+F is the Files chord, not search (031)', key('F', { metaKey: true, shiftKey: true }), true, null],
    ['macOS Cmd+W (018)', key('w', { metaKey: true }), true, 'back'],
    ['macOS Cmd+F (018)', key('f', { metaKey: true }), true, 'search'],
    ['Windows Ctrl+Shift+C', key('C', { ctrlKey: true, shiftKey: true }), false, 'copy'],
    ['Windows Ctrl+Shift+V', key('V', { ctrlKey: true, shiftKey: true }), false, 'paste'],
    ['Linux Ctrl+W is back to canvas (048)', key('w', { ctrlKey: true }), false, 'back'],
    ['Linux Ctrl+Shift+W is archive, not back (048)', key('W', { ctrlKey: true, shiftKey: true }), false, null],
  ])('%s is %s', (_label, event, isMac, expected) => {
    expect(chordFor(event, isMac)).toBe(expected);
  });

  it.each([
    ['Ctrl+C on Windows/Linux reaches the harness', key('c', { ctrlKey: true }), false],
    ['Ctrl+V on Windows/Linux reaches the harness', key('v', { ctrlKey: true }), false],
    ['plain Cmd+C without the Shift rule is not a chord on Windows', key('c', { metaKey: true }), false],
    ['Cmd+Shift+C on macOS is copy, but Ctrl+Shift+C is not', key('C', { ctrlKey: true, shiftKey: true }), true],
    ['a plain letter is never a chord', key('w'), true],
    ['Cmd+Ctrl+Shift+C is not a chord on macOS', key('C', { metaKey: true, ctrlKey: true, shiftKey: true }), true],
  ])('%s', (_label, event, isMac) => {
    expect(chordFor(event, isMac)).toBeNull();
  });
});

// Cmd+Enter on macOS is Alt+Enter (ESC CR) for omp; plain Enter and other Enter modifiers are left to xterm.js.
describe('enterSequenceFor', () => {
  it.each([
    ['macOS Cmd+Enter sends ESC CR', key('Enter', { metaKey: true }), true, '\x1b\r'],
    ['macOS Shift+Enter sends ESC CR', key('Enter', { shiftKey: true }), true, '\x1b\r'],
    ['Windows Shift+Enter sends ESC CR', key('Enter', { shiftKey: true }), false, '\x1b\r'],
    ['plain Enter is left to xterm', key('Enter'), true, null],
    ['Cmd+Shift+Enter is not this chord', key('Enter', { metaKey: true, shiftKey: true }), true, null],
    ['Ctrl+Shift+Enter is not this chord', key('Enter', { ctrlKey: true, shiftKey: true }), false, null],
    ['Cmd+Ctrl+Enter is not this chord', key('Enter', { metaKey: true, ctrlKey: true }), true, null],
    ['Windows Ctrl+Enter is not this chord', key('Enter', { ctrlKey: true }), false, null],
    ['Windows Meta+Enter is not this chord', key('Enter', { metaKey: true }), false, null],
  ])('%s', (_label, event, isMac, expected) => {
    expect(enterSequenceFor(event, isMac)).toBe(expected);
  });
});

describe('decodeOsc52', () => {
  it('decodes the base64 payload to text', () => {
    expect(decodeOsc52('c;aGVsbG8=')).toBe('hello');
  });

  it('keeps non-ASCII text intact (UTF-8)', () => {
    const text = 'zażółć — 漢字 ✓';
    const encoded = Buffer.from(text, 'utf8').toString('base64');
    expect(decodeOsc52(`c;${encoded}`)).toBe(text);
  });

  it('treats a query as no copy', () => {
    expect(decodeOsc52('c;?')).toBeNull();
  });

  it('returns null for invalid base64 and for a missing payload separator', () => {
    expect(decodeOsc52('c;!!!not-base64')).toBeNull();
    expect(decodeOsc52('c')).toBeNull();
  });

  it('an empty payload is an empty copy', () => {
    expect(decodeOsc52('c;')).toBe('');
  });
});

describe('selection hint per platform', () => {
  it('macOS selects with Option and copies with Cmd+C', () => {
    expect(selectionModifierText(true)).toBe('Option');
    expect(copyChordText(true)).toBe('Cmd+C');
    expect(copyHintText(true)).toContain('Hold Option to select');
    expect(copyHintText(true)).toContain('copy with Cmd+C.');
    expect(copyHintText(true)).not.toContain('Shift');
  });

  it('other platforms select with Shift and copy with Ctrl+Shift+C', () => {
    expect(selectionModifierText(false)).toBe('Shift');
    expect(copyChordText(false)).toBe('Ctrl+Shift+C');
    expect(copyHintText(false)).toContain('Hold Shift to select');
    expect(copyHintText(false)).toContain('copy with Ctrl+Shift+C.');
    expect(copyHintText(false)).not.toContain('Option');
  });
});

// D7: opening moves focus into the terminal, unless something holds it on purpose.
describe('focusOnAttach', () => {
  // Stands in for the focused element: matches when the selector names one of its ancestors.
  const inside = (ancestor: string) => ({ closest: (selector: string) => (selector.split(', ').includes(ancestor) ? ({} as Element) : null) });

  it('takes focus when nothing is focused or the focus is on the opener', () => {
    expect(focusOnAttach(false, null)).toBe(true);
    expect(focusOnAttach(false, inside('.sidebar'))).toBe(true);
  });

  it('does not take focus in a read-only view', () => {
    expect(focusOnAttach(true, null)).toBe(false);
  });

  it.each(['.history-panel', '[role="dialog"]'])('leaves focus inside %s', (ancestor) => {
    expect(focusOnAttach(false, inside(ancestor))).toBe(false);
  });
});
