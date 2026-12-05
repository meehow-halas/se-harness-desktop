import { describe, expect, it } from 'vitest';
import { lastLines, parseAnsi, parseAnsiLine, plainText } from '../../src/shared/ansiRender';

const ESC = '\x1b';

describe('parseAnsiLine', () => {
  it('keeps text and colour from SGR, and resets with 0', () => {
    const spans = parseAnsiLine(`plain ${ESC}[31mred${ESC}[0m end`);
    expect(spans).toEqual([
      expect.objectContaining({ text: 'plain ', fg: null }),
      expect.objectContaining({ text: 'red', fg: 'red' }),
      expect.objectContaining({ text: ' end', fg: null }),
    ]);
  });

  it('maps bright, background and 256-colour and truecolour operands', () => {
    const spans = parseAnsiLine(`${ESC}[92;44mA${ESC}[38;5;196mB${ESC}[48;2;1;2;3mC`);
    expect(spans.map((s) => [s.text, s.fg, s.bg])).toEqual([
      ['A', 'bright-green', 'blue'],
      ['B', '#ff0000', 'blue'],
      ['C', '#ff0000', '#010203'],
    ]);
  });

  it('walks the 256-colour cube and grey ramp with non-zero levels', () => {
    const colour = (n: number): string | null => parseAnsiLine(`${ESC}[38;5;${n}mX`)[0].fg;
    expect(colour(16)).toBe('#000000');
    expect(colour(67)).toBe('#5f87af'); // i=51: r=1 g=2 b=3 → 95, 135, 175
    expect(colour(231)).toBe('#ffffff');
    expect(colour(232)).toBe('#080808');
    expect(colour(255)).toBe('#eeeeee');
  });

  it('reads colon sub-parameter forms of extended colours', () => {
    expect(parseAnsiLine(`${ESC}[38:5:196mX`)[0].fg).toBe('#ff0000');
    expect(parseAnsiLine(`${ESC}[38:2::1:2:3mX`)[0].fg).toBe('#010203');
    expect(parseAnsiLine(`${ESC}[38:2:0:1:2:3mX`)[0].fg).toBe('#010203');
  });

  it('reads an underline style sub-parameter as underline only, not as italic', () => {
    const spans = parseAnsiLine(`${ESC}[4:3mX`);
    expect(spans).toEqual([expect.objectContaining({ text: 'X', underline: true, italic: false })]);
  });

  it('clamps out-of-range operands to a valid colour', () => {
    expect(parseAnsiLine(`${ESC}[48;2;300;0;999mX`)[0].bg).toBe('#ff00ff');
  });

  it('ignores private-marker SGR instead of treating it as a reset', () => {
    const spans = parseAnsiLine(`${ESC}[31mA${ESC}[?1mB`);
    expect(spans).toEqual([expect.objectContaining({ text: 'AB', fg: 'red' })]);
  });

  it('turns attributes on and off with their own codes, not with 0', () => {
    const spans = parseAnsiLine(`${ESC}[1;4mA${ESC}[22mB${ESC}[24mC`);
    expect(spans.map((s) => [s.text, s.bold, s.underline])).toEqual([
      ['A', true, true],
      ['B', false, true],
      ['C', false, false],
    ]);
  });

  it('drops non-SGR CSI sequences and does not interpret cursor moves', () => {
    expect(plainText(parseAnsi(`a${ESC}[2Kb${ESC}[1;5Hc${ESC}[?25l`))).toBe('abc');
  });

  it('keeps wide characters and non-ASCII text intact', () => {
    expect(plainText(parseAnsi(`${ESC}[33m漢字 ✓ é${ESC}[0m`))).toBe('漢字 ✓ é');
  });

  it('treats an empty SGR as reset', () => {
    const spans = parseAnsiLine(`${ESC}[31mA${ESC}[mB`);
    expect(spans[1]).toEqual(expect.objectContaining({ text: 'B', fg: null }));
  });
});

describe('OSC sequences', () => {
  const BEL = '\x07';
  const ST = `${ESC}\\`;

  it.each([
    ['BEL', BEL],
    ['ESC backslash', ST],
  ])('strips an OSC 8 hyperlink ended by %s, keeping the link text', (_name, end) => {
    const line = `see ${ESC}]8;id=1;https://example.com/a${end}the docs${ESC}]8;;${end} now`;
    expect(plainText(parseAnsi(line))).toBe('see the docs now');
  });

  it('keeps the style across a hyperlink and applies SGR inside it', () => {
    const spans = parseAnsiLine(`${ESC}[31mA${ESC}]8;;https://x.test${ST}B${ESC}[32mC${ESC}]8;;${ST}D`);
    expect(spans.map((s) => [s.text, s.fg])).toEqual([
      ['AB', 'red'],
      ['CD', 'green'],
    ]);
  });

  it('drops an unterminated sequence to the end of its line only', () => {
    expect(plainText(parseAnsi(`a${ESC}]8;;https://x.test/cut\nb`))).toBe('a\nb');
  });

  it('ends an unterminated sequence at the next escape, which is still read', () => {
    const spans = parseAnsiLine(`a${ESC}]0;title${ESC}[31mb`);
    expect(spans.map((s) => [s.text, s.fg])).toEqual([
      ['a', null],
      ['b', 'red'],
    ]);
  });
});

describe('parseAnsi and lastLines', () => {
  it('shows the bottom lines of the screen, skipping trailing blank lines', () => {
    const capture = ['one', 'two', 'three', 'four', '', ''].join('\n');
    const lines = lastLines(parseAnsi(capture), 2);
    expect(plainText(lines)).toBe('three\nfour');
  });

  it('keeps lines when the screen is shorter than the count', () => {
    expect(plainText(lastLines(parseAnsi('only'), 5))).toBe('only');
  });

  it('removes a trailing carriage return from each line', () => {
    expect(plainText(parseAnsi('a\r\nb\r'))).toBe('a\nb');
  });
});
