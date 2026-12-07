// CSV parsing for the Files previewer (032). A pure function: no DOM, no I/O. RFC 4180: quoted fields, doubled quotes,
// embedded commas and line breaks; CRLF and LF both end a record.

export const CSV_ROW_CAP = 5000;

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
        } else {
          inQuotes = false;
          i += 1;
        }
      } else {
        field += c;
        i += 1;
      }
      continue;
    }
    if (c === '"' && field === '') {
      inQuotes = true;
      i += 1;
    } else if (c === ',') {
      row.push(field);
      field = '';
      i += 1;
    } else if (c === '\r' || c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1;
    } else {
      field += c;
      i += 1;
    }
  }
  // The last record has no terminator: keep it unless the text ended right after a line break.
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export interface CsvTableModel {
  header: string[];
  // Body rows shown (at most CSV_ROW_CAP). `fieldCountDiffers` marks a row whose field count differs from the header.
  rows: { cells: string[]; fieldCountDiffers: boolean; number: number }[];
  // Body rows in the file, before the cap.
  totalRows: number;
  capped: boolean;
}

export function csvTableModel(text: string): CsvTableModel {
  const parsed = parseCsv(text);
  const header = parsed[0] ?? [];
  // A blank line is a record with one empty field: it is not a data row, so it is skipped in the table.
  const body = parsed.slice(1).filter((cells) => !(cells.length === 1 && cells[0] === ''));
  const shown = body.slice(0, CSV_ROW_CAP).map((cells, index) => ({
    cells,
    fieldCountDiffers: cells.length !== header.length,
    number: index + 2,
  }));
  return { header, rows: shown, totalRows: body.length, capped: body.length > CSV_ROW_CAP };
}
