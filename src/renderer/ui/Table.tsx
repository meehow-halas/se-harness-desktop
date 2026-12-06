import type { ReactNode } from 'react';
import { Cell, Column, Row, Table as AriaTable, TableBody, TableHeader, type SortDescriptor } from 'react-aria-components';
import { Icon } from './Icon';

// The one table of the app (026 D8): React Aria Table (grid). Sortable columns use the sort descriptor and expose
// aria-sort; the sorted column alone shows a direction arrow. Arrow keys move between cells; Tab leaves the table.
// Buttons inside a cell stay operable with Enter / Space. The empty state is the caller's (today's text).
export interface TableColumnDef {
  id: string;
  label: string;
  // Text alignment of the column (numbers align end).
  align?: 'start' | 'end';
  // A column whose header sorts the rows.
  sortable?: boolean;
  // Column class for widths (set in the table style sheet).
  className?: string;
  // The row's name cell (a row header for screen readers).
  isRowHeader?: boolean;
  // The header text is for screen readers only (an icon-like column such as Actions).
  hiddenLabel?: boolean;
}

export interface DataTableProps<T extends { id: string }> {
  label: string;
  columns: readonly TableColumnDef[];
  rows: readonly T[];
  renderCell(row: T, columnId: string): ReactNode;
  sortDescriptor?: SortDescriptor;
  onSortChange?(descriptor: SortDescriptor): void;
  emptyState: ReactNode;
  className?: string;
  // Class of each row (the table's own style hook); a function gives a class per row.
  rowClassName?: string | ((row: T) => string);
}

export function DataTable<T extends { id: string }>(props: DataTableProps<T>) {
  const { label, columns, rows, renderCell, sortDescriptor, onSortChange, emptyState, className, rowClassName } = props;
  return (
    <AriaTable aria-label={label} className={['data-table', className].filter(Boolean).join(' ')} sortDescriptor={sortDescriptor} onSortChange={onSortChange}>
      <TableHeader>
        {columns.map((column) => (
          <Column key={column.id} id={column.id} isRowHeader={column.isRowHeader} allowsSorting={column.sortable} className={['data-table__column', column.align === 'end' ? 'data-table__column--end' : null, column.className ?? null].filter(Boolean).join(' ')}>
            {({ sortDirection }) => (
              <>
                <span className={column.hiddenLabel ? 'visually-hidden' : undefined}>{column.label}</span>
                {sortDirection ? <Icon name="chevron-down" className={sortDirection === 'ascending' ? 'data-table__sort data-table__sort--asc' : 'data-table__sort'} /> : null}
              </>
            )}
          </Column>
        ))}
      </TableHeader>
      <TableBody renderEmptyState={() => emptyState} items={rows}>
        {(row: T) => (
          <Row id={row.id} className={typeof rowClassName === 'function' ? rowClassName(row) : (rowClassName ?? 'data-table__row')}>
            {columns.map((column) => (
              <Cell key={column.id} className={column.align === 'end' ? 'data-table__cell data-table__cell--end' : 'data-table__cell'}>
                {renderCell(row, column.id)}
              </Cell>
            ))}
          </Row>
        )}
      </TableBody>
    </AriaTable>
  );
}
