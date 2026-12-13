import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CostBreakdownDto, CostBreakdownRowDto } from '../../shared/api';
import { CostValue } from '../cost/CostValue';
import { applyOrder, DEFAULT_SORT, nextSort, orderOf, rowKey, sourceOf, sortBreakdown, takeOrder, type SortKey, type SortState } from '../cost/breakdownRows';
import { cacheTokens, formatCost, fullCount, fullTokenSentence } from '../cost/costFormat';
import { PriceDialog, type PriceDialogStart } from '../settings/PriceDialog';
import { priceDialogStart } from '../settings/priceDialogStart';
import { saveToastText } from '../settings/priceForm';
import { Banner } from '../ui/Banner';
import { Checkbox } from '../ui/Forms';
import { DataTable } from '../ui/Table';
import { EmptyState } from '../ui/EmptyState';
import { pageOf } from './archiveFilter';
import { Button } from '../ui/Button';

// Project details "Cost" section (015 D7, D8, D9, D15): summary, legend, "Include archived" (off on every open), and the
// breakdown table. Values come from the main process; this component only orders and shows them.

export const COST_LEGEND =
  '~ estimated from terminal output · * partly estimated · ≥ at least, some records have no price. Costs are API price equivalent, not what you were billed.';

interface View {
  data: CostBreakdownDto | null;
  error: string | null;
  // With the filter off and no rows: whether archived items have data (picks the empty message, D15).
  archivedRows: boolean | null;
  busy: boolean;
}

// A stable empty list, so memoised rows are not recomputed on every render while nothing has loaded.
const NO_ROWS: CostBreakdownDto['rows'] = [];

// Rows of the cost table per page (019 review: a project with many sessions made the table too long).
const COST_PAGE_SIZE = 25;

type CostTableRow = { id: string; row: CostBreakdownRowDto | null };

const COLUMNS: Array<{ key: SortKey; label: string }> = [
  { key: 'name', label: 'Name' },
  { key: 'input', label: 'Input' },
  { key: 'output', label: 'Output' },
  { key: 'cache', label: 'Cache' },
  { key: 'cost', label: 'Cost (API price equivalent)' },
];

function ariaSortOf(sort: SortState, key: SortKey): 'ascending' | 'descending' | 'none' {
  if (sort.key !== key) return 'none';
  return sort.dir === 'asc' ? 'ascending' : 'descending';
}

// Under the summary when some records have no price (015 D10), with the way to set one.
export function UnpricedNote({ records }: { records: number }) {
  return (
    <p className="cost-summary__unpriced">
      <span>{`${records} ${records === 1 ? 'record has' : 'records have'} no price.`}</span>{' '}
      <Button
        type="button"
        onPress={() => {
          window.location.hash = '#settings/prices';
        }}
      >
        Settings &gt; Prices
      </Button>
    </p>
  );
}

export function CostSection({ projectId }: { projectId: string }) {
  // Archived rows are included by default (019 review): the archive is part of the project's cost.
  const [includeArchived, setIncludeArchived] = useState(true);
  // The table shows its rows in pages; the total always covers all rows.
  const [costShown, setCostShown] = useState(COST_PAGE_SIZE);
  const [view, setView] = useState<View>({ data: null, error: null, archivedRows: null, busy: false });
  // The row order the table shows: taken on sort activation, kept across live refreshes (D9).
  const [order, setOrder] = useState<string[] | null>(null);
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT);
  // The text and a counter: the same text said twice is announced twice (the element is replaced on each change).
  const [announcement, setAnnouncement] = useState<{ text: string; n: number }>({ text: '', n: 0 });
  // The price dialog opened from a session row with unpriced records (D8).
  const [priceFor, setPriceFor] = useState<PriceDialogStart | null>(null);
  const latest = useRef(0);
  // The filter as the live refresh sees it, so a push refetches with the current setting.
  const archivedRef = useRef<HTMLInputElement | null>(null);
  const includeRef = useRef(includeArchived);
  useEffect(() => {
    includeRef.current = includeArchived;
  });
  // Set when the user toggles the filter: the result is announced once it arrives (D7).
  const announceNext = useRef(false);

  const load = useCallback(
    (withArchived: boolean, announce: boolean) => {
      const seq = ++latest.current;
      setView((v) => ({ ...v, busy: true }));
      const run = async (): Promise<{ data: CostBreakdownDto; archivedRows: boolean | null }> => {
        const data = await window.seh.costs.breakdown(projectId, withArchived);
        // Only when the filter is off and nothing shows: is there archived data to point the user at?
        const archivedRows =
          !withArchived && data.rows.length === 0
            ? (await window.seh.costs.breakdown(projectId, true)).rows.length > 0
            : null;
        return { data, archivedRows };
      };
      run().then(
        ({ data, archivedRows }) => {
          if (seq !== latest.current) return;
          setView({ data, error: null, archivedRows, busy: false });
          setOrder((prev) => takeOrder(prev, data.rows));
          if (announce) {
            setAnnouncement((prev) => ({ text: `Showing ${data.rows.length} rows, total ${totalText(data)}`, n: prev.n + 1 }));
          }
        },
        (err: unknown) => {
          if (seq !== latest.current) return;
          setView((v) => ({ ...v, error: err instanceof Error ? err.message : String(err), busy: false }));
        },
      );
    },
    [projectId],
  );

  useEffect(() => {
    load(includeArchived, announceNext.current);
    announceNext.current = false;
  }, [includeArchived, load]);

  useEffect(() => window.seh.costs.onChanged(() => load(includeRef.current, false)), [load]);

  const rows = view.data?.rows ?? NO_ROWS;
  const sortedRows = useMemo(
    () => (order === null ? sortBreakdown(rows, DEFAULT_SORT) : applyOrder(rows, order)),
    [rows, order],
  );
  const page = pageOf(sortedRows, costShown);

  function activate(key: SortKey) {
    const next = nextSort(sort, key);
    setSort(next);
    setOrder(orderOf(rows, next));
  }

  async function openPrice(model: { provider: string; model: string }) {
    try {
      setPriceFor(await priceDialogStart(model.provider, model.model));
    } catch (err) {
      setAnnouncement((prev) => ({ text: `Could not open the price. ${err instanceof Error ? err.message : String(err)}`, n: prev.n + 1 }));
    }
  }

  function toggleArchived(checked: boolean) {
    announceNext.current = true;
    setIncludeArchived(checked);
  }

  const data = view.data;
  const total = data?.total;
  const loading = data === null && view.error === null;
  // Only archived data: the empty state offers "Show archived costs" (025), which checks Include archived and focuses it.
  const archivedOnly = data !== null && data.rows.length === 0 && !includeArchived && view.archivedRows === true;
  const emptyMessage =
    data !== null && data.rows.length === 0
      ? archivedOnly
        ? 'No cost data in active sessions. Turn on Include archived to see archived items.'
        : 'No cost data yet. Usage appears here after a session finishes a model turn.'
      : null;
  function showArchivedCosts() {
    toggleArchived(true);
    archivedRef.current?.focus();
  }

  return (
    <section aria-labelledby="cost-heading" className="project-details__cost-section">
      {/* 024: the filter sits at the right end of the heading line, as the Archive filters do. */}
      <div className="details-panel__head">
        <h2 id="cost-heading">Cost</h2>
        <Checkbox isSelected={includeArchived} onChange={toggleArchived} className="cost-filter" inputRef={archivedRef}>
          Include archived
        </Checkbox>
      </div>
      {total !== undefined ? (
        <div className="cost-summary">
          <span className="cost-summary__label">Total</span>
          <CostValue className="cost-summary__value" agg={total} />
          <span className="cost-summary__tokens">
            <span className="visually-hidden"> · </span>
            {fullTokenSentence(total)}
          </span>
        </div>
      ) : null}
      <div className="cost-notes">
        {total !== undefined && total.unpricedRecords > 0 ? (
          <UnpricedNote records={total.unpricedRecords} />
        ) : null}
        <p className="cost-legend">{COST_LEGEND}</p>
      </div>
      <p key={announcement.n} className="visually-hidden" aria-live="polite">
        {announcement.text}
      </p>

      {loading ? (
        <ul aria-busy="true" aria-label="Loading costs" className="cost-skeleton">
          {[0, 1, 2].map((i) => (
            <li key={i} className="archive-skeleton" />
          ))}
        </ul>
      ) : null}
      {view.error !== null ? (
        <Banner tone="error" role="alert">
          <p>{`Could not load costs. ${view.error}`}</p>
          <Button type="button" onPress={() => load(includeArchived, false)}>
            Retry
          </Button>
        </Banner>
      ) : null}
      {emptyMessage !== null ? (
        <EmptyState
          icon={archivedOnly ? 'archive' : 'info'}
          text={emptyMessage}
          action={
            archivedOnly ? (
              <Button type="button" onPress={showArchivedCosts}>
                Show archived costs
              </Button>
            ) : undefined
          }
        />
      ) : null}

      {data !== null && data.rows.length > 0 && total !== undefined ? (
        <div role="region" aria-label="Cost breakdown" tabIndex={0} className="cost-table-wrap" aria-busy={view.busy}>
          <DataTable<CostTableRow>
            label="Cost by workspace and session"
            className="cost-table"
            columns={[
              { id: 'name', label: 'Name', sortable: true, isRowHeader: true },
              { id: 'input', label: 'Input', sortable: true, align: 'end' },
              { id: 'output', label: 'Output', sortable: true, align: 'end' },
              { id: 'cache', label: 'Cache', sortable: true, align: 'end' },
              { id: 'cost', label: 'Cost (API price equivalent)', sortable: true, align: 'end' },
              { id: 'source', label: 'Source' },
            ]}
            sortDescriptor={{ column: sort.key, direction: sort.dir === 'asc' ? 'ascending' : 'descending' }}
            onSortChange={(descriptor) => activate(descriptor.column as SortKey)}
            rows={[...page.visible.map((r): CostTableRow => ({ id: rowKey(r), row: r })), { id: 'total', row: null }]}
            rowClassName={(item) => (item.row === null ? 'cost-total-row' : item.row.kind === 'workspace' ? 'cost-row cost-row--workspace' : 'cost-row cost-row--session')}
            emptyState={null}
            renderCell={(item, column) => {
              if (item.row === null) {
                if (column === 'name') return 'Total';
                if (column === 'input') return fullCount(total.tokens.input);
                if (column === 'output') return fullCount(total.tokens.output);
                if (column === 'cache') return fullCount(cacheTokens(total));
                if (column === 'cost') return <CostValue className="cost-cell" agg={total} />;
                return sourceOf(total);
              }
              const r = item.row;
              const a = r.aggregate;
              const isWorkspace = r.kind === 'workspace';
              if (column === 'name') {
                return (
                  <span className={isWorkspace ? undefined : 'cost-indent'}>
                    <span>{r.name}</span>
                    {r.archived ? <span className="cost-badge">{isWorkspace ? ' (archived workspace)' : ' Archived'}</span> : null}
                  </span>
                );
              }
              if (column === 'input') return fullCount(a.tokens.input);
              if (column === 'output') return fullCount(a.tokens.output);
              if (column === 'cache') return fullCount(cacheTokens(a));
              if (column === 'cost') return <CostValue className="cost-cell" agg={a} />;
              // 024: Set price… sits in the row's last cell, at its right end, centred on the row.
              return (
                <div className="cost-source-cell">
                  <span>{sourceOf(a)}</span>
                  {!isWorkspace
                    ? a.unpricedModels.map((m) => (
                        <Button key={`${m.provider}/${m.model}`} className="ghost compact cost-set-price" onPress={() => void openPrice(m)}>
                          Set price…<span className="visually-hidden"> for {m.model} on {r.name}</span>
                        </Button>
                      ))
                    : null}
                </div>
              );
            }}
          />
          {page.remaining > 0 ? (
            <Button type="button" className="archive-more" onPress={() => setCostShown((n) => n + page.next)}>
              {`Show ${page.next} more (${page.remaining} left)`}
            </Button>
          ) : null}
        </div>
      ) : null}
      {priceFor !== null ? (
        <PriceDialog
          start={priceFor}
          suggestions={rows.flatMap((r) => r.aggregate.unpricedModels)}
          onClose={() => setPriceFor(null)}
          onSaved={(repriced) => {
            setPriceFor(null);
            setAnnouncement((prev) => ({ text: saveToastText(repriced), n: prev.n + 1 }));
          }}
        />
      ) : null}
    </section>
  );
}

// The total for the live announcement: the same slot text the summary shows.
function totalText(data: CostBreakdownDto): string {
  return formatCost(data.total).text;
}
