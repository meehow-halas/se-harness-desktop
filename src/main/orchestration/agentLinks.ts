import type { Db } from '../db/database';

// The orchestrator relation (016): which session started a child. Stored with the child, so it survives a restart.
// Scope and limits are checked by the caller (the socket command handler), not here.
export class AgentLinks {
  constructor(private readonly db: Db) {}

  link(childId: string, orchestratorId: string, pendingPrompt: string | null): void {
    this.db
      .prepare('INSERT INTO agent_links (child_id, orchestrator_id, pending_prompt) VALUES (?, ?, ?)')
      .run(childId, orchestratorId, pendingPrompt);
  }

  orchestratorOf(childId: string): string | null {
    const row = this.db.prepare('SELECT orchestrator_id AS id FROM agent_links WHERE child_id = ?').get(childId) as
      | { id: string }
      | undefined;
    return row?.id ?? null;
  }

  // Orchestrators that have at least one live child (016 restart wake, checked after reconciliation at app start).
  orchestratorsWithLiveChildren(): string[] {
    const rows = this.db
      .prepare(
        `SELECT DISTINCT l.orchestrator_id AS id FROM agent_links l
         JOIN sessions s ON s.id = l.child_id
         JOIN sessions o ON o.id = l.orchestrator_id
         WHERE s.status = 'running' AND s.deleted_at IS NULL AND o.status = 'running' AND o.deleted_at IS NULL`,
      )
      .all() as { id: string }[];
    return rows.map((row) => row.id);
  }

  // The child's first prompt, kept until the child first gets `idle` (016: empty initial prompt template). Taken once.
  takePendingPrompt(childId: string): string | null {
    const row = this.db.prepare('SELECT pending_prompt AS prompt FROM agent_links WHERE child_id = ?').get(childId) as
      | { prompt: string | null }
      | undefined;
    if (row === undefined || row.prompt === null) return null;
    this.db.prepare('UPDATE agent_links SET pending_prompt = NULL WHERE child_id = ?').run(childId);
    return row.prompt;
  }

  restorePendingPrompt(childId: string, prompt: string): void {
    this.db.prepare('UPDATE agent_links SET pending_prompt = ? WHERE child_id = ?').run(prompt, childId);
  }

  // Live children of an orchestrator: linked sessions that are running and not deleted (the cap counts these, 016).
  liveChildCount(orchestratorId: string): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS n FROM agent_links l JOIN sessions s ON s.id = l.child_id
         WHERE l.orchestrator_id = ? AND s.status = 'running' AND s.deleted_at IS NULL`,
      )
      .get(orchestratorId) as { n: number };
    return row.n;
  }
}
