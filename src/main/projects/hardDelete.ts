import type { Db } from '../db/database';

// Hard delete of a project (014): every row of the project in one transaction. Returns what was removed; any failure
// rolls the whole transaction back, so nothing is removed.
export interface ProjectCounts {
  workspaces: number;
  sessions: number;
  archived: number;
  running: number;
}

export function projectCounts(db: Db, projectId: string): ProjectCounts {
  const row = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM workspaces WHERE project_id = @p) AS workspaces,
              (SELECT COUNT(*) FROM sessions s JOIN workspaces w ON w.id = s.workspace_id WHERE w.project_id = @p) AS sessions,
              (SELECT COUNT(*) FROM sessions s JOIN workspaces w ON w.id = s.workspace_id WHERE w.project_id = @p AND s.deleted_at IS NOT NULL) AS archived,
              (SELECT COUNT(*) FROM sessions s JOIN workspaces w ON w.id = s.workspace_id WHERE w.project_id = @p AND s.status = 'running') AS running`,
    )
    .get({ p: projectId }) as ProjectCounts;
  return row;
}

export function hardDeleteProject(db: Db, projectId: string): ProjectCounts {
  const counts = projectCounts(db, projectId);
  const sessionIds = `SELECT s.id FROM sessions s JOIN workspaces w ON w.id = s.workspace_id WHERE w.project_id = @p`;
  const run = db.transaction(() => {
    db.prepare(`DELETE FROM session_output WHERE session_id IN (${sessionIds})`).run({ p: projectId });
    db.prepare(`DELETE FROM session_thumbnails WHERE session_id IN (${sessionIds})`).run({ p: projectId });
    db.prepare(`DELETE FROM session_turns WHERE session_id IN (${sessionIds})`).run({ p: projectId });
    db.prepare('DELETE FROM usage_records WHERE project_id = ?').run(projectId);
    // The project's artifact tree (074) goes with it.
    db.prepare('DELETE FROM artifacts WHERE project_id = ?').run(projectId);
    // Orchestrator links (016) reference sessions on both sides; they go before the sessions.
    db.prepare(`DELETE FROM agent_links WHERE child_id IN (${sessionIds}) OR orchestrator_id IN (${sessionIds})`).run({ p: projectId });
    db.prepare(`DELETE FROM sessions WHERE id IN (${sessionIds})`).run({ p: projectId });
    db.prepare('DELETE FROM workspaces WHERE project_id = ?').run(projectId);
    const removed = db.prepare('DELETE FROM projects WHERE id = ?').run(projectId).changes;
    if (removed !== 1) throw new Error(`Project ${projectId} does not exist`);
  });
  run();
  return counts;
}
