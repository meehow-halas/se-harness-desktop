// omp usage estimate (013): omp reports no usage, so a turn's tokens are estimated from the terminal text.
// Turn = omp `agent_start` … `agent_end`. Input = characters the user sent to the session during the turn; output =
// characters the session printed during the turn. Both have ANSI sequences removed first; tokens = characters / 4
// (rounded down). Pure: the caller feeds the events and the clock.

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

  // agent_end closes the turn and writes one estimate record (no record for a turn with no text at all).
  onAgentEnd(sessionId: string): UsageRecord | null {
    const turn = this.open.get(sessionId);
    this.open.delete(sessionId);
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
      ts: this.ports.now().toISOString(),
      projectId: info.projectId,
      projectName: info.projectName,
      workspaceId: info.workspaceId,
      workspaceName: info.workspaceName,
      sessionId: info.sessionId,
      sessionName: info.sessionName,
      harness: OMP_HARNESS,
      provider,
      model,
      // omp reports no model in the hook; the model is the profile's configured one.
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
