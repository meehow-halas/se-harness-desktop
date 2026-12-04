// omp usage (013). The hook sends the numbers omp reports for each model response; they are stored as `log` records and
// work for sessions that are not on screen. A hook without them (a session started by an older app version) falls back
// to an estimate from the terminal text:
// Turn = omp `agent_start` … `agent_end`. Input = characters the user sent to the session during the turn; output =
// characters the session printed during the turn. Both have ANSI sequences removed first; tokens = characters / 4
// (rounded down). Pure: the caller feeds the events and the clock.

import { REPORTED_BY_HARNESS } from './claudeStatusline';
import { contextTierOf, priceRecord, type PriceTable } from './pricing';
import type { UsageRecord } from './usageStore';

export const OMP_HARNESS = 'omp';
export const CHARS_PER_TOKEN = 4;

// CSI, OSC (BEL or ST terminated) and single-character escapes. Good enough for the terminal text a harness prints.
const ANSI = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-Z\\-_]/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI, '');
}

export function charsToTokens(chars: number): number {
  return Math.floor(chars / CHARS_PER_TOKEN);
}

export interface OmpSessionInfo {
  sessionId: string;
  sessionName: string;
  workspaceId: string;
  workspaceName: string;
  projectId: string;
  projectName: string;
  // The 003 profile's provider and default model (013: provider from the profile; model from config).
  provider: string | null;
  configModel: string | null;
  mode: string;
}

export interface OmpEstimatePorts {
  lookup(sessionId: string): OmpSessionInfo | null;
  // The table in effect now (shipped prices with overrides). Read for every turn.
  table(): PriceTable;
  store: { insert(record: UsageRecord): void };
  now(): Date;
}

interface OpenTurn {
  inputChars: number;
  outputChars: number;
}

function fieldsOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

export class OmpTurnEstimator {
  private readonly open = new Map<string, OpenTurn>();

  constructor(private readonly ports: OmpEstimatePorts) {}

  onAgentStart(sessionId: string): void {
    if (!this.open.has(sessionId)) this.open.set(sessionId, { inputChars: 0, outputChars: 0 });
  }

  // Text the user sent to the session (the input stream). Counted only inside a turn.
  onInput(sessionId: string, data: string): void {
    const turn = this.open.get(sessionId);
    if (turn) turn.inputChars += stripAnsi(data).length;
  }

  // Text the session printed. Counted only inside a turn.
  onOutput(sessionId: string, data: string): void {
    const turn = this.open.get(sessionId);
    if (turn) turn.outputChars += stripAnsi(data).length;
  }

  // agent_end closes the turn. With usage from the hook: one `log` record per model response. Without it: one estimate
  // record (no record for a turn with no text at all). Returns the stored records.
  onAgentEnd(sessionId: string, payload?: unknown): UsageRecord[] {
    const turn = this.open.get(sessionId);
    this.open.delete(sessionId);
    const reported = fieldsOf(payload).usage;
    if (Array.isArray(reported)) return this.recordReported(sessionId, reported);
    const estimate = this.estimate(sessionId, turn);
    return estimate === null ? [] : [estimate];
  }

  // Usage of a subagent (its own event, so the session's turn and status stay as they are).
  onSubagentUsage(sessionId: string, payload: unknown): UsageRecord[] {
    const reported = fieldsOf(payload).usage;
    return Array.isArray(reported) ? this.recordReported(sessionId, reported) : [];
  }

  private recordReported(sessionId: string, reported: unknown[]): UsageRecord[] {
    const info = this.ports.lookup(sessionId);
    if (!info) return [];
    const table = this.ports.table();
    const records: UsageRecord[] = [];
    for (const item of reported) {
      const u = fieldsOf(item);
      const input = count(u.input);
      const output = count(u.output);
      const cacheRead = count(u.cacheRead);
      const cacheWrite1h = count(u.cacheWrite1h);
      const cacheWrite5m = count(u.cacheWrite5m);
      // Cache writes omp did not split by TTL.
      const cacheWriteUnknown = Math.max(0, count(u.cacheWrite) - cacheWrite1h - cacheWrite5m);
      const prompt = input + cacheRead + cacheWrite5m + cacheWrite1h + cacheWriteUnknown;
      // A failed or aborted response with no tokens is not a record.
      if (prompt + output === 0) continue;
      const loggedModel = text(u.model);
      const model = loggedModel ?? info.configModel ?? 'unknown';
      const provider = text(u.provider) ?? info.provider ?? 'unknown';
      const tier = contextTierOf(model, prompt);
      const usage = { input, output, cacheRead, cacheWrite5m, cacheWrite1h, cacheWriteUnknown };
      // omp's own cost when it has one. omp gives 0 for a model it has no price for: then our table, never a 0 cost.
      const ownCost = typeof u.costUsd === 'number' && Number.isFinite(u.costUsd) && u.costUsd > 0 ? u.costUsd : null;
      const priced = ownCost === null ? priceRecord(table, provider, model, usage, tier) : null;
      const record: UsageRecord = {
        ...this.identity(info),
        provider,
        model,
        modelSource: loggedModel === null ? 'config' : 'log',
        inputTokens: input,
        outputTokens: output,
        cacheReadTokens: cacheRead,
        cacheWrite5mTokens: cacheWrite5m,
        cacheWrite1hTokens: cacheWrite1h,
        cacheWriteUnknownTokens: cacheWriteUnknown,
        contextTier: tier ?? 'base',
        mode: info.mode,
        source: priced?.estimated ? 'estimate' : 'log',
        costUsdEquiv: ownCost ?? priced?.costUsd ?? null,
        priceVersion: ownCost !== null ? REPORTED_BY_HARNESS : priced === null ? null : table.version,
      };
      this.ports.store.insert(record);
      records.push(record);
    }
    return records;
  }

  private identity(info: OmpSessionInfo) {
    return {
      ts: this.ports.now().toISOString(),
      projectId: info.projectId,
      projectName: info.projectName,
      workspaceId: info.workspaceId,
      workspaceName: info.workspaceName,
      sessionId: info.sessionId,
      sessionName: info.sessionName,
      harness: OMP_HARNESS,
    };
  }

  private estimate(sessionId: string, turn: OpenTurn | undefined): UsageRecord | null {
    if (!turn || turn.inputChars + turn.outputChars === 0) return null;
    const info = this.ports.lookup(sessionId);
    if (!info) return null;
    const model = info.configModel ?? 'unknown';
    // The provider comes from the omp profile (013 Q9); no profile provider means `unknown`.
    const provider = info.provider ?? 'unknown';
    const usage = {
      input: charsToTokens(turn.inputChars),
      output: charsToTokens(turn.outputChars),
      cacheRead: 0,
      cacheWrite5m: 0,
      cacheWrite1h: 0,
      cacheWriteUnknown: 0,
    };
    const tier = contextTierOf(model, usage.input);
    const table = this.ports.table();
    const priced = priceRecord(table, provider, model, usage, tier);
    const record: UsageRecord = {
      ...this.identity(info),
      provider,
      model,
      // No usage from the hook: the model is the profile's configured one.
      modelSource: 'config',
      inputTokens: usage.input,
      outputTokens: usage.output,
      cacheReadTokens: 0,
      cacheWrite5mTokens: 0,
      cacheWrite1hTokens: 0,
      cacheWriteUnknownTokens: 0,
      contextTier: tier ?? 'base',
      mode: info.mode,
      // An estimate is always marked as one (013), priced or not.
      source: 'estimate',
      costUsdEquiv: priced === null ? null : priced.costUsd,
      priceVersion: priced === null ? null : table.version,
    };
    this.ports.store.insert(record);
    return record;
  }
}
