// Turns a Cursor `stop` payload into one usage record (013). The payload's tokens are the harness's own numbers (log).
// Pure apart from the injected store and clock: no file or socket access.

import { cursorProvider } from '../status/adapters';
import { contextTierOf, priceRecord, type PriceTable, type UsageTokens } from './pricing';
import type { UsageRecord, UsageStore } from './usageStore';

export interface RecorderSession {
  sessionId: string;
  sessionName: string;
  workspaceId: string;
  workspaceName: string;
  projectId: string;
  projectName: string;
  // The model the session was started with (config), used only when the payload names none.
  configModel: string | null;
  mode: string;
}

export interface RecorderPorts {
  store: Pick<UsageStore, 'insert'>;
  // The table in effect now: shipped prices with the user's overrides in front. Read for every record.
  table(): PriceTable;
  lookup(sessionId: string): RecorderSession | null;
  now(): Date;
  log(line: string): void;
}

export const CURSOR_HARNESS = 'cursor-agent';

// Returns the stored record, or null when the payload has no usable token counts (logged, nothing stored).
export function recordCursorStop(ports: RecorderPorts, sessionId: string, payload: unknown): UsageRecord | null {
  const session = ports.lookup(sessionId);
  if (!session) return null;
  const tokens = readTokens(payload);
  if (tokens === null) {
    ports.log(`usage: stop payload of ${sessionId} has no token counts; no record written`);
    return null;
  }
  const payloadModel = field(payload, 'model');
  const model = typeof payloadModel === 'string' && payloadModel !== '' ? payloadModel : session.configModel ?? 'unknown';
  const modelSource: 'log' | 'config' = typeof payloadModel === 'string' && payloadModel !== '' ? 'log' : 'config';

  // Provider from the model through the price table's model-to-provider mapping (013 Q8); absent → `unknown`.
  const mapping: Record<string, string> = {};
  const table = ports.table();
  for (const row of table.rows) mapping[row.model] = row.provider;
  const provider = cursorProvider({ model }, mapping);

  const contextTier = contextTierOf(model, tokens.input + tokens.cacheRead + tokens.cacheWriteUnknown);
  // Cursor's payload has no cache TTL: every cache write is "unknown" (priced at the 5-minute price).
  const usage: UsageTokens = {
    input: tokens.input,
    output: tokens.output,
    cacheRead: tokens.cacheRead,
    cacheWrite5m: 0,
    cacheWrite1h: 0,
    cacheWriteUnknown: tokens.cacheWriteUnknown,
  };
  const priced = priceRecord(table, provider, model, usage, contextTier);
  const record: UsageRecord = {
    ts: ports.now().toISOString(),
    projectId: session.projectId,
    projectName: session.projectName,
    workspaceId: session.workspaceId,
    workspaceName: session.workspaceName,
    sessionId: session.sessionId,
    sessionName: session.sessionName,
    harness: CURSOR_HARNESS,
    provider,
    model,
    modelSource,
    inputTokens: tokens.input,
    outputTokens: tokens.output,
    cacheReadTokens: tokens.cacheRead,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    cacheWriteUnknownTokens: tokens.cacheWriteUnknown,
    contextTier: contextTier ?? 'base',
    mode: session.mode,
    // Cursor reports its own usage (log). Only an unknown-TTL cache write that was priced makes it an estimate.
    source: contextTier === null || (priced !== null && priced.estimated) ? 'estimate' : 'log',
    costUsdEquiv: priced === null ? null : priced.costUsd,
    priceVersion: priced === null ? null : table.version,
  };
  ports.store.insert(record);
  return record;
}

interface Tokens {
  input: number;
  output: number;
  cacheRead: number;
  cacheWriteUnknown: number;
}

// The Cursor payload names: input_tokens, output_tokens, cache_read_tokens, cache_write_tokens (013). Cache writes
// have no TTL in the payload, so they go to cache_write_unknown.
function readTokens(payload: unknown): Tokens | null {
  const input = count(payload, 'input_tokens');
  const output = count(payload, 'output_tokens');
  const cacheRead = count(payload, 'cache_read_tokens', 0);
  const cacheWrite = count(payload, 'cache_write_tokens', 0);
  if (input === null || output === null || cacheRead === null || cacheWrite === null) return null;
  return { input, output, cacheRead, cacheWriteUnknown: cacheWrite };
}

function count(payload: unknown, key: string, fallback?: number): number | null {
  const v = field(payload, key);
  if (v === undefined && fallback !== undefined) return fallback;
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null;
}

function field(payload: unknown, key: string): unknown {
  return typeof payload === 'object' && payload !== null && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)[key]
    : undefined;
}
