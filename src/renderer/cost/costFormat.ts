import type { CostAggregateDto } from '../../shared/api';

// Cost text for every 56 px cost slot (015 D2–D5). Pure: the numbers come from the main process aggregates.

export type CostState = 'loading' | 'none' | 'noPrice' | 'value' | 'error';

export interface CostText {
  state: CostState;
  // Visible slot text: marks and amount. Empty while loading.
  text: string;
  // Accessible description: the cost sentence with marks, tokens and records without a price.
  description: string;
  // Short form for a tooltip line, e.g. "Cost $0.08 (at least, partly estimated)". Empty while loading.
  summary: string;
}

const USD_FULL = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const COUNT = new Intl.NumberFormat('en-US');

// Slot amount (D2): below $10 two decimals; $10–$999 whole dollars; from $1,000 one decimal and "k" ($1.2k, $12k).
export function slotAmount(usd: number): string {
  if (usd === 0) return '$0.00';
  if (usd < 0.01) return '<$0.01';
  if (usd < 10) return `$${usd.toFixed(2)}`;
  // 999.5 and up rounds to $1,000 as whole dollars, so it takes the "k" form instead.
  if (usd < 999.5) return `$${Math.round(usd)}`;
  const thousands = usd / 1000;
  return thousands < 10 ? `$${thousands.toFixed(1)}k` : `$${Math.round(thousands)}k`;
}

// Tooltips and details: two decimals with thousands separators ("$1,234.56").
export function fullUsd(usd: number): string {
  return USD_FULL.format(usd);
}

// Compact tokens for tight places (D2): "845", "12.3k", "1.2M".
export function compactTokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

// A zero aggregate: an id that a loaded summary does not list has no usage yet, so its slot shows "—", not "loading".
export const NO_USAGE: CostAggregateDto = {
  records: 0,
  tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0, cacheWriteUnknown: 0 },
  costUsd: 0,
  logRecords: 0,
  estimateRecords: 0,
  unpricedRecords: 0,
  unpricedTokens: 0,
  costReportedByHarness: false,
  unpricedModels: [],
};

// Cache tokens: reads and all writes.
export function cacheTokens(a: CostAggregateDto): number {
  const t = a.tokens;
  return t.cacheRead + t.cacheWrite5m + t.cacheWrite1h + t.cacheWriteUnknown;
}

// At least one record has a price, so the cost is a real value (not "No price").
export function hasPrice(a: CostAggregateDto): boolean {
  return a.records - a.unpricedRecords > 0;
}

export function totalTokens(a: CostAggregateDto): number {
  return a.tokens.input + a.tokens.output + cacheTokens(a);
}

// Full counts with separators for the details table.
export function fullCount(n: number): string {
  return COUNT.format(n);
}

// Full token counts for tooltips and details.
export function fullTokenSentence(a: CostAggregateDto): string {
  const t = a.tokens;
  return `${COUNT.format(totalTokens(a))} tokens (input ${COUNT.format(t.input)}, output ${COUNT.format(t.output)}, cache ${COUNT.format(cacheTokens(a))})`;
}

// Marks (D3): "~" estimated, "~…*" partly estimated, "≥" some records have no price (replaces "~").
// The state words are the hidden text and the tooltip wording.
export function costMarks(a: CostAggregateDto): { prefix: string; suffix: string; words: string[] } {
  const estimated = a.estimateRecords > 0;
  const logged = a.logRecords > 0;
  const partly = estimated && logged;
  const unpriced = a.unpricedRecords > 0;
  const words: string[] = [];
  if (unpriced) words.push('at least');
  if (partly) words.push('partly estimated');
  else if (estimated) words.push('estimated');
  return {
    prefix: unpriced ? '≥' : estimated ? '~' : '',
    suffix: partly ? '*' : '',
    words,
  };
}

export function formatCost(a: CostAggregateDto | null | undefined, opts: { error?: boolean } = {}): CostText {
  if (opts.error) {
    return { state: 'error', text: '—', description: 'Cost unavailable. Open project details to retry.', summary: 'Cost unavailable' };
  }
  if (a === null || a === undefined) return { state: 'loading', text: '', description: '', summary: '' };
  if (a.records === 0) return { state: 'none', text: '—', description: 'No usage recorded yet', summary: 'No usage yet' };
  if (!hasPrice(a)) {
    return {
      state: 'noPrice',
      text: 'No price',
      description: `No price for ${a.unpricedRecords} records. Set a price in Settings > Prices. ${fullTokenSentence(a)}; API price equivalent.`,
      summary: `No price set for ${a.unpricedRecords} ${a.unpricedRecords === 1 ? 'record' : 'records'}`,
    };
  }
  const marks = costMarks(a);
  const amount = slotAmount(a.costUsd);
  const sentence = [
    `Cost ${fullUsd(a.costUsd)}`,
    ...(marks.words.length > 0 ? [marks.words.join(', ')] : []),
    'API price equivalent',
  ].join(', ');
  const extras = [
    a.unpricedRecords > 0
      ? `${a.unpricedRecords} ${a.unpricedRecords === 1 ? 'record has' : 'records have'} no price`
      : null,
    a.costReportedByHarness ? 'Reported by harness' : null,
  ].filter((x): x is string => x !== null);
  const description = [`${sentence}; ${fullTokenSentence(a)}`, ...extras].join('. ');
  const summary = [`Cost ${fullUsd(a.costUsd)}`, ...(marks.words.length > 0 ? [`(${marks.words.join(', ')})`] : [])].join(' ');
  return { state: 'value', text: `${marks.prefix}${amount}${marks.suffix}`, description, summary };
}
