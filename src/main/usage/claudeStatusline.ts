// Claude Code usage from the statusline JSON (013, decision 1): a turn record is the difference between two cumulative
// snapshots (UserPromptSubmit and Stop). Input = total_input_tokens delta (cache split not cumulative, so it stays in
// input), output = total_output_tokens delta, cost = total_cost_usd delta ("reported by harness"). Pure functions.

import { contextTierOf } from './pricing';
import type { UsageRecord } from './usageStore';

export const CLAUDE_HARNESS = 'claude-code';
// Marks a cost taken from the harness, not from the price table (013: "reported by harness").
export const REPORTED_BY_HARNESS = 'reported by harness';

export interface StatuslineSnapshot {
  sessionId: string;
  modelId: string;
  costUsd: number;
  totalInputTokens: number;
  totalOutputTokens: number;
}

// Reads the fields the statusline JSON carries (Claude Code 2.1.326). Returns null when any of them is missing or not
// a non-negative number: such a snapshot is never turned into a record with guessed values.
export function parseStatuslineSnapshot(payload: unknown): StatuslineSnapshot | null {
  const sessionId = str(payload, ['session_id']);
  const modelId = str(payload, ['model', 'id']);
  const costUsd = num(payload, ['cost', 'total_cost_usd']);
  const totalInputTokens = num(payload, ['context_window', 'total_input_tokens']);
  const totalOutputTokens = num(payload, ['context_window', 'total_output_tokens']);
  if (sessionId === null || modelId === null || costUsd === null || totalInputTokens === null || totalOutputTokens === null) {
    return null;
  }
  if (!Number.isInteger(totalInputTokens) || !Number.isInteger(totalOutputTokens)) return null;
  return { sessionId, modelId, costUsd, totalInputTokens, totalOutputTokens };
}

export interface TurnDelta {
  modelId: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

// The turn between two snapshots of one session. A decrease in any counter means a new session or a reset: no record.
export function turnDelta(before: StatuslineSnapshot, after: StatuslineSnapshot): TurnDelta | null {
  if (before.sessionId !== after.sessionId) return null;
  const inputTokens = after.totalInputTokens - before.totalInputTokens;
  const outputTokens = after.totalOutputTokens - before.totalOutputTokens;
  const costUsd = after.costUsd - before.costUsd;
  if (inputTokens < 0 || outputTokens < 0 || costUsd < 0) return null;
  return { modelId: after.modelId, inputTokens, outputTokens, costUsd };
}

export interface ClaudeRecordContext {
  ts: string;
  projectId: string;
  projectName: string;
  workspaceId: string;
  workspaceName: string;
  sessionId: string;
  sessionName: string;
  mode: string;
}

// The usage record of one turn. Cache counters are zero: the cumulative input total includes cache, but its split is
// not reported cumulatively (013 decision 1). Cost is the harness-reported delta.
export function claudeTurnRecord(ctx: ClaudeRecordContext, delta: TurnDelta): UsageRecord {
  return {
    ts: ctx.ts,
    projectId: ctx.projectId,
    projectName: ctx.projectName,
    workspaceId: ctx.workspaceId,
    workspaceName: ctx.workspaceName,
    sessionId: ctx.sessionId,
    sessionName: ctx.sessionName,
    harness: CLAUDE_HARNESS,
    provider: 'anthropic',
    model: delta.modelId,
    modelSource: 'log',
    inputTokens: delta.inputTokens,
    outputTokens: delta.outputTokens,
    cacheReadTokens: 0,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    cacheWriteUnknownTokens: 0,
    contextTier: contextTierOf(delta.modelId, delta.inputTokens) ?? 'base',
    mode: ctx.mode,
    source: 'log',
    costUsdEquiv: delta.costUsd,
    priceVersion: REPORTED_BY_HARNESS,
  };
}

function field(payload: unknown, path: string[]): unknown {
  let cur: unknown = payload;
  for (const key of path) {
    if (typeof cur !== 'object' || cur === null || Array.isArray(cur)) return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

function str(payload: unknown, path: string[]): string | null {
  const v = field(payload, path);
  return typeof v === 'string' && v !== '' ? v : null;
}

function num(payload: unknown, path: string[]): number | null {
  const v = field(payload, path);
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}
