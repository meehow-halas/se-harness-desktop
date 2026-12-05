// User price overrides (013 Q5, Q7). An override is a price for one (provider, model) that the shipped table does not
// have (or a correction). It applies at every context tier, standard mode, with an open date range (015 price dialog).
// Pure: the store persists the list; this file only builds and merges it.

import type { ContextTier, PriceRow, PriceTable } from './pricing';

// A user price for one (provider, model). Each token type may have no price (null): it then takes the shipped price
// of that model and tier, and when there is none it stays unpriced (015 D13: at least one price is required).
export interface PriceOverride {
  provider: string;
  model: string;
  input: number | null;
  cacheWrite5m: number | null;
  cacheWrite1h: number | null;
  cacheRead: number | null;
  output: number | null;
}

const FIELDS = ['input', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'output'] as const;

function priceOf(v: unknown): number | null | undefined {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  return undefined;
}

// Reads the stored list. Entries that do not have the right shape are dropped, never guessed. An entry needs at least
// one price; old entries with all five prices read as before.
export function parseOverrides(value: unknown): PriceOverride[] {
  if (!Array.isArray(value)) return [];
  const out: PriceOverride[] = [];
  for (const v of value as unknown[]) {
    if (typeof v !== 'object' || v === null) continue;
    const r = v as Record<string, unknown>;
    if (typeof r.provider !== 'string' || typeof r.model !== 'string' || r.provider === '' || r.model === '') continue;
    const prices = FIELDS.map((f) => priceOf(r[f]));
    if (prices.some((p) => p === undefined)) continue;
    const [input, cacheWrite5m, cacheWrite1h, cacheRead, output] = prices as Array<number | null>;
    if ([input, cacheWrite5m, cacheWrite1h, cacheRead, output].every((p) => p === null)) continue;
    out.push({ provider: r.provider, model: r.model, input, cacheWrite5m, cacheWrite1h, cacheRead, output });
  }
  return out;
}

// One override as price rows for both tiers (context_tier any).
export function overrideRows(o: PriceOverride): PriceRow[] {
  const tiers: ContextTier[] = ['base', 'over_100k'];
  return tiers.map((contextTier) => ({
    provider: o.provider,
    model: o.model,
    contextTier,
    input: o.input,
    cacheWrite5m: o.cacheWrite5m,
    cacheWrite1h: o.cacheWrite1h,
    cacheRead: o.cacheRead,
    output: o.output,
  }));
}

// A row with its null prices filled from the shipped row of the same model and tier. Prices with no shipped source stay
// null, so a record that uses them is unpriced.
function filledFromShipped(row: PriceRow, shipped: PriceTable): PriceRow {
  const base = shipped.rows.find((r) => r.provider === row.provider && r.model === row.model && r.contextTier === row.contextTier);
  if (!base) return row;
  return {
    ...row,
    input: row.input ?? base.input,
    cacheWrite5m: row.cacheWrite5m ?? base.cacheWrite5m,
    cacheWrite1h: row.cacheWrite1h ?? base.cacheWrite1h,
    cacheRead: row.cacheRead ?? base.cacheRead,
    output: row.output ?? base.output,
  };
}

// The shipped table with the overrides in front, so an override wins over a shipped row for the same model.
export function tableWithOverrides(shipped: PriceTable, overrides: readonly PriceOverride[]): PriceTable {
  const rows = overrides.flatMap(overrideRows).map((r) => filledFromShipped(r, shipped));
  return { version: shipped.version, rows: [...rows, ...shipped.rows] };
}

// Adds or replaces the override for (provider, model).
export function upsertOverride(list: readonly PriceOverride[], o: PriceOverride): PriceOverride[] {
  return [...list.filter((x) => !(x.provider === o.provider && x.model === o.model)), o];
}

// "Remove…" (015 D14): deletes the override for (provider, model); other overrides stay.
export function removeOverride(list: readonly PriceOverride[], provider: string, model: string): PriceOverride[] {
  return list.filter((x) => !(x.provider === provider && x.model === model));
}
