import { describe, expect, it } from 'vitest';
import { CSV_ROW_CAP, csvTableModel, parseCsv } from '../../src/renderer/files/csvTable';

describe('parseCsv (RFC 4180)', () => {
  it('keeps a quoted field with a comma and a line break as one cell', () => {
    expect(parseCsv('a,b\r\n"x, y","line\nbreak"\r\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'line\nbreak'],
    ]);
  });

  it('reads doubled quotes as one quote character', () => {
    expect(parseCsv('"he said ""hi""",2\n')).toEqual([['he said "hi"', '2']]);
  });

  it('accepts LF and CRLF, and does not add an empty record after a trailing line break', () => {
    expect(parseCsv('a\nb\r\nc')).toEqual([['a'], ['b'], ['c']]);
    expect(parseCsv('a\n')).toEqual([['a']]);
  });

  it('keeps empty fields and a record with a trailing comma', () => {
    expect(parseCsv(',x,\n')).toEqual([['', 'x', '']]);
  });

  it('returns no rows for empty text', () => {
    expect(parseCsv('')).toEqual([]);
  });
});

describe('csvTableModel', () => {
  it('uses the first row as header and marks a row with a different field count', () => {
    const model = csvTableModel('name,age\nann,3\nbob\nche,4,extra\n');
    expect(model.header).toEqual(['name', 'age']);
    expect(model.rows.map((r) => [r.number, r.fieldCountDiffers])).toEqual([
      [2, false],
      [3, true],
      [4, true],
    ]);
    expect(model.capped).toBe(false);
  });

  it('skips blank lines in the table and does not mark them as mismatches', () => {
    const model = csvTableModel('a,b\n1,2\n\n3,4\n\n');
    expect(model.rows.map((r) => r.cells)).toEqual([['1', '2'], ['3', '4']]);
    expect(model.rows.some((r) => r.fieldCountDiffers)).toBe(false);
    expect(model.totalRows).toBe(2);
  });

  it('caps the shown body rows and reports the full count', () => {
    const lines = ['h'];
    for (let i = 0; i < CSV_ROW_CAP + 7; i += 1) lines.push(`r${i}`);
    const model = csvTableModel(lines.join('\n'));
    expect(model.rows).toHaveLength(CSV_ROW_CAP);
    expect(model.totalRows).toBe(CSV_ROW_CAP + 7);
    expect(model.capped).toBe(true);
    expect(model.rows[CSV_ROW_CAP - 1]?.cells).toEqual([`r${CSV_ROW_CAP - 1}`]);
  });

  it('has the cap at 5000 rows', () => {
    expect(CSV_ROW_CAP).toBe(5000);
  });
});
