import { createHash } from 'node:crypto';
import type { Db } from '../db/database';

// Where status tokens live (008, 016 restart). Only the SHA-256 of a token is ever passed in: a database copy does not
// yield a working token.
export interface TokenStore {
  save(tokenHash: string, sessionId: string): void;
  sessionOf(tokenHash: string): string | null;
  deleteSession(sessionId: string): void;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

// Tokens in memory only: the default when no database is given (tests, and the app before its database is open).
export class MemoryTokenStore implements TokenStore {
  private readonly sessions = new Map<string, string>();

  save(tokenHash: string, sessionId: string): void {
    this.sessions.set(tokenHash, sessionId);
  }

  sessionOf(tokenHash: string): string | null {
    return this.sessions.get(tokenHash) ?? null;
  }

  deleteSession(sessionId: string): void {
    for (const [hash, owner] of this.sessions) {
      if (owner === sessionId) this.sessions.delete(hash);
    }
  }
}

// Tokens in the `status_tokens` table (migration 11): a token issued before an app restart still resolves after it.
export class SqliteTokenStore implements TokenStore {
  constructor(private readonly db: Db) {}

  save(tokenHash: string, sessionId: string): void {
    this.db
      .prepare('INSERT INTO status_tokens (token_hash, session_id) VALUES (?, ?)')
      .run(tokenHash, sessionId);
  }

  sessionOf(tokenHash: string): string | null {
    const row = this.db.prepare('SELECT session_id FROM status_tokens WHERE token_hash = ?').get(tokenHash) as
      | { session_id: string }
      | undefined;
    return row?.session_id ?? null;
  }

  deleteSession(sessionId: string): void {
    this.db.prepare('DELETE FROM status_tokens WHERE session_id = ?').run(sessionId);
  }
}
