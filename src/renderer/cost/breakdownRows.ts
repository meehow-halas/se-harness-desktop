import type { CostAggregateDto, CostBreakdownRowDto } from '../../shared/api';
import { cacheTokens, hasPrice } from './costFormat';

// Breakdown table rows (015 D8, D9): order, sort activation and the source column. Pure.

export type SortKey = 'name' | 'input' | 'output' | 'cache' | 'cost';
export type SortDir = 'asc' | 'desc';
export interface SortState {
  key: SortKey;
  dir: SortDir;
}

// D9: default cost descending with unpriced rows last.
export const DEFAULT_SORT: SortState = { key: 'cost', dir: 'desc' };

// Source column (D8): "Log", "Log (reported by harness)", "Estimate", "Partly estimated"; "—" without records.
export function sourceOf(a: CostAggregateDto): string {
  if (a.records === 0) return '—';
  const estimated = a.estimateRecords > 0;
  const logged = a.logRecords > 0;
  if (estimated && logged) return 'Partly estimated';
  if (estimated) return 'Estimate';
  return a.costReportedByHarness ? 'Log (reported by harness)' : 'Log';
}

// Activating a column header (D9): the same column flips direction; a new one starts at its natural direction
// (name ascending, numbers and cost descending).
export function nextSort(current: SortState, key: SortKey): SortState {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: key === 'name' ? 'asc' : 'desc' };
}

export function rowKey(r: CostBreakdownRowDto): string {
  return `${r.kind}:${r.id}`;
}

function compareRows(a: CostBreakdownRowDto, b: CostBreakdownRowDto, sort: SortState): number {
  const sign = sort.dir === 'asc' ? 1 : -1;
  if (sort.key === 'name') return sign * a.name.localeCompare(b.name);
  if (sort.key === 'cost') {
    // Unpriced rows stay last whatever the direction.
    const pa = hasPrice(a.aggregate);
    const pb = hasPrice(b.aggregate);
    if (pa !== pb) return pa ? -1 : 1;
    if (!pa) return a.name.localeCompare(b.name);
    return sign * (a.aggregate.costUsd - b.aggregate.costUsd);
  }
  const value = (r: CostBreakdownRowDto): number => {
    if (sort.key === 'input') return r.aggregate.tokens.input;
    if (sort.key === 'output') return r.aggregate.tokens.output;
    return cacheTokens(r.aggregate);
  };
  return sign * (value(a) - value(b));
}

// Workspaces are sorted among themselves; each workspace's sessions follow it, sorted within the workspace (D9).
// A session whose workspace row is not in `rows` is left out (the same rule as applyOrder).
export function sortBreakdown(rows: readonly CostBreakdownRowDto[], sort: SortState): CostBreakdownRowDto[] {
  const workspaces = rows.filter((r) => r.kind === 'workspace').sort((a, b) => compareRows(a, b, sort));
  const out: CostBreakdownRowDto[] = [];
  for (const w of workspaces) {
    out.push(w);
    const sessions = rows.filter((r) => r.kind === 'session' && r.workspaceId === w.id).sort((a, b) => compareRows(a, b, sort));
    out.push(...sessions);
  }
  return out;
}

// The order a sort produced, as row keys. The table keeps it so live refreshes do not reorder rows (D9).
export function orderOf(rows: readonly CostBreakdownRowDto[], sort: SortState): string[] {
  return sortBreakdown(rows, sort).map(rowKey);
}

// The order the table holds: taken from the first rows that arrive with the default sort. Empty rows keep it open,
// so the first rows that do arrive are sorted (a later load must not freeze an empty order).
export function takeOrder(current: readonly string[] | null, rows: readonly CostBreakdownRowDto[]): string[] | null {
  if (current !== null) return [...current];
  return rows.length > 0 ? orderOf(rows, DEFAULT_SORT) : null;
}

// Rows in the kept order. Rows that are gone are dropped; a row new since the order was taken goes at the end of
// its group (a new workspace at the end, a new session after the last row of its workspace) until the next sort.
// A session without its workspace row is left out, as in sortBreakdown.
export function applyOrder(rows: readonly CostBreakdownRowDto[], order: readonly string[]): CostBreakdownRowDto[] {
  const byKey = new Map(rows.map((r) => [rowKey(r), r] as const));
  const seen = new Set<string>();
  const out: CostBreakdownRowDto[] = [];
  for (const k of order) {
    const r = byKey.get(k);
    if (r !== undefined) {
      out.push(r);
      seen.add(k);
    }
  }
  for (const r of rows) {
    if (r.kind === 'workspace' && !seen.has(rowKey(r))) {
      out.push(r);
      seen.add(rowKey(r));
    }
  }
  for (const r of rows) {
    if (r.kind !== 'session' || seen.has(rowKey(r))) continue;
    let last = -1;
    out.forEach((o, i) => {
      if (o.workspaceId === r.workspaceId) last = i;
    });
    if (last === -1) continue;
    out.splice(last + 1, 0, r);
    seen.add(rowKey(r));
  }
  const workspaceIds = new Set(rows.filter((r) => r.kind === 'workspace').map((r) => r.id));
  return out.filter((r) => r.kind === 'workspace' || workspaceIds.has(r.workspaceId));
}
