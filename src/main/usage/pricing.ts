// Price table and cost of one usage record (013). Pure: the caller loads resources/pricing/<version>.json.
// A missing price is never zero: cost is null (NULL in the store, 013 "unpriced").

export const OVER_100K_THRESHOLD = 100_000;

export type ContextTier = 'base' | 'over_100k';

// A null price means the row has no price for that token type (an override with only some prices, 015 D13). A record
// that uses such a token type is unpriced, never priced at 0.
export interface PriceRow {
  provider: string;
  model: string;
  contextTier: ContextTier;
  input: number | null;
  cacheWrite5m: number | null;
  cacheWrite1h: number | null;
  cacheRead: number | null;
  output: number | null;
}

export interface PriceTable {
  version: string;
  rows: PriceRow[];
}

// The tokens of one turn record. `cacheWriteUnknown` is cache creation the harness did not split by TTL.
export interface UsageTokens {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  cacheWriteUnknown: number;
}

export interface PricedCost {
  costUsd: number;
  // true when cache_write_unknown_tokens were priced at the 5-minute price: a lower bound (013).
  estimated: boolean;
}

// Parses resources/pricing/<version>.json. Throws on a malformed table; a model absent from it is simply unpriced.
export function parsePriceTable(text: string): PriceTable {
  const raw: unknown = JSON.parse(text);
  if (typeof raw !== 'object' || raw === null) throw new Error('pricing file must be a JSON object');
  const { version, rows } = raw as Record<string, unknown>;
  if (typeof version !== 'string') throw new Error('pricing file needs a version string');
  if (!Array.isArray(rows)) throw new Error('pricing file needs a rows array');
  const out: PriceRow[] = [];
  for (const row of rows as unknown[]) out.push(...expandRow(row));
  return { version, rows: out };
}

// One JSON row lists several model ids; each becomes its own price row.
function expandRow(row: unknown): PriceRow[] {
  if (typeof row !== 'object' || row === null) throw new Error('price row must be an object');
  const r = row as Record<string, unknown>;
  const num = (key: string): number => {
    const v = r[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`${key} must be a non-negative number`);
    return v;
  };
  if (typeof r.provider !== 'string') throw new Error('provider must be a string');
  if (r.context_tier !== 'base' && r.context_tier !== 'over_100k') throw new Error('context_tier must be base or over_100k');
  if (!Array.isArray(r.models) || !r.models.every((m) => typeof m === 'string')) throw new Error('models must be strings');
  return (r.models as string[]).map((model) => ({
    provider: r.provider as string,
    model,
    contextTier: r.context_tier as ContextTier,
    input: num('input'),
    cacheWrite5m: num('cache_write_5m'),
    cacheWrite1h: num('cache_write_1h'),
    cacheRead: num('cache_read'),
    output: num('output'),
  }));
}

// The context tier of a turn from its prompt size: input + cache read + cache write (all of them, 013).
// Only Haiku 5.5 has a threshold: over 100,000 prompt tokens it pays the over_100k row for all its tokens.
// A null prompt size means the tier is unknown: the caller prices at base and marks the record as an estimate (013).
export function contextTierOf(model: string, promptTokens: number | null): ContextTier | null {
  if (promptTokens === null) return null;
  return model === 'claude-haiku-5-5' && promptTokens > OVER_100K_THRESHOLD ? 'over_100k' : 'base';
}

// Cost of one record: Σ tokens × price / 1,000,000. Returns null when no row matches (provider, model, tier).
// Tier fallback: a record whose tier has no row uses `base` (013: unknown tier → base, source estimate); the caller
// decides how to mark that.
export function priceRecord(
  table: PriceTable,
  provider: string,
  model: string,
  tokens: UsageTokens,
  tier: ContextTier | null,
): PricedCost | null {
  // An unknown tier (null) uses the base row (013).
  const row =
    (tier === null ? undefined : table.rows.find((r) => r.provider === provider && r.model === model && r.contextTier === tier)) ??
    table.rows.find((r) => r.provider === provider && r.model === model && r.contextTier === 'base');
  if (!row) return null;
  // Unknown-TTL cache writes are priced at the 5-minute price (013, the cheaper TTL).
  const parts = [
    priced(tokens.input, row.input),
    priced(tokens.output, row.output),
    priced(tokens.cacheRead, row.cacheRead),
    priced(tokens.cacheWrite5m + tokens.cacheWriteUnknown, row.cacheWrite5m),
    priced(tokens.cacheWrite1h, row.cacheWrite1h),
  ];
  if (parts.some((p) => p === null)) return null;
  const costUsd = parts.reduce<number>((sum, p) => sum + (p ?? 0), 0) / 1_000_000;
  return { costUsd, estimated: tier === null || tokens.cacheWriteUnknown > 0 };
}

// Tokens × price for one token type. No tokens: 0 even without a price. Tokens with no price: null (unpriced).
function priced(count: number, price: number | null): number | null {
  if (count === 0) return 0;
  return price === null ? null : count * price;
}

// Estimate for a harness that reports no usage (omp, 013): stripped terminal characters divided by 4.
export function estimateTokens(strippedChars: number): number {
  return Math.floor(strippedChars / 4);
}
