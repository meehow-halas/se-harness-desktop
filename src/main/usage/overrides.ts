// User price overrides (013 Q5, Q7). An override is a price for one (provider, model) that the shipped table does not
// have (or a correction). It applies at every context tier, standard mode, with an open date range (015 price dialog).
// Pure: the store persists the list; this file only builds and merges it.

import type { ContextTier, PriceRow, PriceTable } from './pricing';

export interface PriceOverride {
  provider: string;
  model: string;
  input: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  cacheRead: number;
  output: number;
}

const FIELDS = ['input', 'cacheWrite5m', 'cacheWrite1h', 'cacheRead', 'output'] as const;

// Reads the stored list. Entries that do not have the right shape are dropped, never guessed.
export function parseOverrides(value: unknown): PriceOverride[] {
  if (!Array.isArray(value)) return [];
  const out: PriceOverride[] = [];
  for (const v of value as unknown[]) {
    if (typeof v !== 'object' || v === null) continue;
    const r = v as Record<string, unknown>;
    if (typeof r.provider !== 'string' || typeof r.model !== 'string' || r.provider === '' || r.model === '') continue;
    const nums = FIELDS.map((f) => r[f]);
    if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)) continue;
    out.push({
      provider: r.provider,
      model: r.model,
      input: nums[0] as number,
      cacheWrite5m: nums[1] as number,
      cacheWrite1h: nums[2] as number,
      cacheRead: nums[3] as number,
      output: nums[4] as number,
    });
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

// The shipped table with the overrides in front, so an override wins over a shipped row for the same model.
export function tableWithOverrides(shipped: PriceTable, overrides: readonly PriceOverride[]): PriceTable {
  return { version: shipped.version, rows: [...overrides.flatMap(overrideRows), ...shipped.rows] };
}

// Adds or replaces the override for (provider, model).
export function upsertOverride(list: readonly PriceOverride[], o: PriceOverride): PriceOverride[] {
  return [...list.filter((x) => !(x.provider === o.provider && x.model === o.model)), o];
}

// "Remove…" (015 D14): deletes the override for (provider, model); other overrides stay.
export function removeOverride(list: readonly PriceOverride[], provider: string, model: string): PriceOverride[] {
  return list.filter((x) => !(x.provider === provider && x.model === model));
}
