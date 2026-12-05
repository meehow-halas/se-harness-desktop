import type { Db } from '../db/database';
import { capScrollback } from './scrollbackCap';

// Stored scrollback per session (014): written when a session ends or is archived, read-only afterwards.
export interface StoredOutput {
  body: string;
  truncated: boolean;
  capturedAt: string;
}

export class SessionOutputStore {
  constructor(private readonly db: Db) {}

  // Stores the capped text (the oldest lines beyond the limit are dropped). Replaces an earlier copy of the session.
  save(sessionId: string, text: string, at: string): StoredOutput {
    const capped = capScrollback(text);
    this.db
      .prepare(
        `INSERT INTO session_output (session_id, body, truncated, captured_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET body = excluded.body, truncated = excluded.truncated, captured_at = excluded.captured_at`,
      )
      .run(sessionId, capped.body, capped.truncated ? 1 : 0, at);
    return { body: capped.body, truncated: capped.truncated, capturedAt: at };
  }

  get(sessionId: string): StoredOutput | null {
    const row = this.db
      .prepare('SELECT body, truncated, captured_at AS capturedAt FROM session_output WHERE session_id = ?')
      .get(sessionId) as { body: string; truncated: number; capturedAt: string } | undefined;
    return row ? { body: row.body, truncated: row.truncated === 1, capturedAt: row.capturedAt } : null;
  }
}
