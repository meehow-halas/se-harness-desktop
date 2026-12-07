import type { ReactNode } from 'react';

// A static data table (032 CSV view): header cells are column headers (`th scope="col"`). Not a control, so it
// lives in ui/ where the table element is allowed (026 scan).
export interface DataTableRow {
  key: string | number;
  cells: ReactNode[];
  className?: string;
}

export function DataTable({ headers, rows, className }: { headers: ReactNode[]; rows: DataTableRow[]; className?: string }) {
  return (
    <table className={className}>
      <thead>
        <tr>
          {headers.map((header, i) => (
            <th scope="col" key={i}>
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className={row.className}>
            {row.cells.map((cell, i) => (
              <td key={i}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
