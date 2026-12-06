import { describe, expect, it } from 'vitest';
import { hasVisibleText } from '../../src/renderer/terminal/visibleText';

// What ends "Starting <harness>…" (025): only a printed character counts, never a control sequence or a blank redraw.
describe('hasVisibleText (025)', () => {
  it.each([
    ['a blank attach redraw', '\x1b[2J\x1b[H'],
    ['spaces and newlines', '   \r\n  '],
    ['a cursor move and colour only', '\x1b[?25l\x1b[38;5;208m\x1b[0m'],
    ['an OSC title with no text', '\x1b]0;agent\x07'],
    ['a bare bell', '\x07'],
  ])('%s does not count', (_label, data) => {
    expect(hasVisibleText(data)).toBe(false);
  });

  it.each([
    ['a letter', 'a'],
    ['a letter after a colour sequence', '\x1b[32mready\x1b[0m'],
    ['a prompt glyph after a cursor move', '\x1b[1;1H>'],
    ['a digit inside an OSC-free line', '\r\n1'],
  ])('%s counts', (_label, data) => {
    expect(hasVisibleText(data)).toBe(true);
  });
});
