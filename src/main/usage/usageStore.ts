import type { Db } from '../db/database';
import { REPORTED_BY_HARNESS } from './claudeStatusline';
import { priceRecord, type PriceTable } from './pricing';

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

export type UsageScope = { kind: 'session' | 'workspace' | 'project'; id: string };

export interface UsageAggregate {
  records: number;
  tokens: { input: number; output: number; cacheRead: number; cacheWrite5m: number; cacheWrite1h: number; cacheWriteUnknown: number };
  costUsd: number;
  logRecords: number;
  estimateRecords: number;
  unpricedRecords: number;
  unpricedTokens: number;
  costReportedByHarness: boolean;
  unpricedModels: Array<{ provider: string; model: string; records: number }>;
}

export class UsageStore {
  // Called after every write that can change a displayed cost (015 live updates). The caller throttles.
  onChange: (() => void) | null = null;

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
    this.onChange?.();
  }

  // Aggregates for the 015 cost UX (013 Q5): one scope (session, workspace or project). Tokens by type, the cost of priced
  // records only, record counts by source, unpriced records (count and tokens, never a 0 cost), whether a
  // harness-reported cost is in the scope, and the (provider, model) pairs with unpriced records.
  // `archivedSessionIds` are the sessions in the archive (014). With includeArchived false they are left out.
  aggregate(scope: UsageScope, includeArchived = true, archivedSessionIds: ReadonlySet<string> = new Set()): UsageAggregate {
    const excluded = includeArchived ? [] : [...archivedSessionIds];
    const notArchived = excluded.length > 0 ? ` AND session_id NOT IN (${excluded.map(() => '?').join(', ')})` : '';
    const where = `${scope.kind === 'session' ? 'session_id' : scope.kind === 'workspace' ? 'workspace_id' : 'project_id'} = ?${notArchived}`;
    const params = [scope.id, ...excluded];
    const t = this.db
      .prepare(
        `SELECT COUNT(*) AS records,
                COALESCE(SUM(input_tokens), 0) AS input,
                COALESCE(SUM(output_tokens), 0) AS output,
                COALESCE(SUM(cache_read_tokens), 0) AS cacheRead,
                COALESCE(SUM(cache_write_5m_tokens), 0) AS cacheWrite5m,
                COALESCE(SUM(cache_write_1h_tokens), 0) AS cacheWrite1h,
                COALESCE(SUM(cache_write_unknown_tokens), 0) AS cacheWriteUnknown,
                COALESCE(SUM(cost_usd_equiv), 0) AS costUsd,
                SUM(CASE WHEN source = 'log' THEN 1 ELSE 0 END) AS logRecords,
                SUM(CASE WHEN source = 'estimate' THEN 1 ELSE 0 END) AS estimateRecords,
                SUM(CASE WHEN cost_usd_equiv IS NULL THEN 1 ELSE 0 END) AS unpricedRecords,
                COALESCE(SUM(CASE WHEN cost_usd_equiv IS NULL THEN input_tokens + output_tokens + cache_read_tokens
                                    + cache_write_5m_tokens + cache_write_1h_tokens + cache_write_unknown_tokens ELSE 0 END), 0) AS unpricedTokens,
                SUM(CASE WHEN harness = 'claude-code' OR price_version = '${REPORTED_BY_HARNESS}' THEN 1 ELSE 0 END) AS reportedRecords
           FROM usage_records WHERE ${where}`,
      )
      .get(...params) as {
      records: number;
      input: number;
      output: number;
      cacheRead: number;
      cacheWrite5m: number;
      cacheWrite1h: number;
      cacheWriteUnknown: number;
      costUsd: number;
      logRecords: number | null;
      estimateRecords: number | null;
      unpricedRecords: number | null;
      unpricedTokens: number;
      reportedRecords: number | null;
    };
    const pairs = this.db
      .prepare(
        `SELECT provider, model, COUNT(*) AS records FROM usage_records
          WHERE ${where} AND cost_usd_equiv IS NULL GROUP BY provider, model ORDER BY provider, model`,
      )
      .all(...params) as Array<{ provider: string; model: string; records: number }>;
    return {
      records: t.records,
      tokens: {
        input: t.input,
        output: t.output,
        cacheRead: t.cacheRead,
        cacheWrite5m: t.cacheWrite5m,
        cacheWrite1h: t.cacheWrite1h,
        cacheWriteUnknown: t.cacheWriteUnknown,
      },
      costUsd: t.costUsd,
      logRecords: t.logRecords ?? 0,
      estimateRecords: t.estimateRecords ?? 0,
      unpricedRecords: t.unpricedRecords ?? 0,
      unpricedTokens: t.unpricedTokens,
      costReportedByHarness: (t.reportedRecords ?? 0) > 0,
      unpricedModels: pairs,
    };
  }

  // "Save price override and reprice" (013 Q5): sets the cost of the unpriced records of (provider, model) from `table`
  // (the table with the override in front). Records that already have a cost keep it. One transaction: all or nothing.
  // Returns the number of records repriced.
  repriceUnpriced(table: PriceTable, provider: string, model: string): number {
    const rows = this.db
      .prepare(
        `SELECT id, input_tokens AS input, output_tokens AS output, cache_read_tokens AS cacheRead,
                cache_write_5m_tokens AS cacheWrite5m, cache_write_1h_tokens AS cacheWrite1h,
                cache_write_unknown_tokens AS cacheWriteUnknown, context_tier AS tier
           FROM usage_records WHERE provider = ? AND model = ? AND cost_usd_equiv IS NULL`,
      )
      .all(provider, model) as Array<{
      id: number;
      input: number;
      output: number;
      cacheRead: number;
      cacheWrite5m: number;
      cacheWrite1h: number;
      cacheWriteUnknown: number;
      tier: 'base' | 'over_100k';
    }>;
    const update = this.db.prepare('UPDATE usage_records SET cost_usd_equiv = ?, price_version = ? WHERE id = ?');
    const run = this.db.transaction(() => {
      let count = 0;
      for (const r of rows) {
        const priced = priceRecord(table, provider, model, r, r.tier);
        if (priced === null) continue;
        update.run(priced.costUsd, table.version, r.id);
        count += 1;
      }
      return count;
    });
    const count = run();
    if (count > 0) this.onChange?.();
    return count;
  }

  // Every (provider, model) with unpriced records, with the count (015 Settings > Prices list).
  unpricedPairs(): Array<{ provider: string; model: string; records: number }> {
    return this.db
      .prepare(
        `SELECT provider, model, COUNT(*) AS records FROM usage_records
          WHERE cost_usd_equiv IS NULL GROUP BY provider, model ORDER BY provider, model`,
      )
      .all() as Array<{ provider: string; model: string; records: number }>;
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
