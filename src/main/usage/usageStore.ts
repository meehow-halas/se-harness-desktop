import type { Db } from '../db/database';

// One usage record as stored (013). cost is null when no price matched: an unpriced record never counts as 0.
export interface UsageRecord {
  ts: string;
  projectId: string;
  projectName: string;
  workspaceId: string;
  workspaceName: string;
  sessionId: string;
  sessionName: string;
  harness: string;
  provider: string;
  model: string;
  modelSource: 'log' | 'config';
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWrite5mTokens: number;
  cacheWrite1hTokens: number;
  cacheWriteUnknownTokens: number;
  contextTier: 'base' | 'over_100k';
  mode: string;
  source: 'log' | 'estimate';
  costUsdEquiv: number | null;
  priceVersion: string | null;
}

export interface SessionTotals {
  records: number;
  costUsd: number;
  unpricedRecords: number;
  inputTokens: number;
  outputTokens: number;
}

export class UsageStore {
  constructor(private readonly db: Db) {}

  insert(r: UsageRecord): void {
    this.db
      .prepare(
        `INSERT INTO usage_records (ts, project_id, project_name, workspace_id, workspace_name, session_id, session_name,
           harness, provider, model, model_source, input_tokens, output_tokens, cache_read_tokens, cache_write_5m_tokens,
           cache_write_1h_tokens, cache_write_unknown_tokens, context_tier, mode, source, cost_usd_equiv, price_version)
         VALUES (@ts, @projectId, @projectName, @workspaceId, @workspaceName, @sessionId, @sessionName,
           @harness, @provider, @model, @modelSource, @inputTokens, @outputTokens, @cacheReadTokens, @cacheWrite5mTokens,
           @cacheWrite1hTokens, @cacheWriteUnknownTokens, @contextTier, @mode, @source, @costUsdEquiv, @priceVersion)`,
      )
      .run(r);
  }

  // Totals of one session. Priced records add to the cost; unpriced ones only count (013: never as 0 cost).
  totalsForSession(sessionId: string): SessionTotals {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS records,
                COALESCE(SUM(cost_usd_equiv), 0) AS costUsd,
                SUM(CASE WHEN cost_usd_equiv IS NULL THEN 1 ELSE 0 END) AS unpriced,
                COALESCE(SUM(input_tokens), 0) AS inputTokens,
                COALESCE(SUM(output_tokens), 0) AS outputTokens
           FROM usage_records WHERE session_id = ?`,
      )
      .get(sessionId) as { records: number; costUsd: number; unpriced: number | null; inputTokens: number; outputTokens: number };
    return {
      records: row.records,
      costUsd: row.costUsd,
      unpricedRecords: row.unpriced ?? 0,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
    };
  }
}
