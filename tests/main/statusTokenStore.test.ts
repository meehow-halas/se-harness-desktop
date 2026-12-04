import { createHash } from 'node:crypto';
import Database from 'better-sqlite3';
import { describe, expect, it, vi } from 'vitest';
import { runMigrations } from '../../src/main/db/migrate';
import { StatusRouter, type EventDelivery } from '../../src/main/status/router';
import { SqliteTokenStore } from '../../src/main/status/tokenStore';

// A token issued before an app restart must keep working after it: a second router on the same database stands in for
// the restarted app. Only the hash of a token is in the database.

function setup(): Database.Database {
  const db = new Database(':memory:');
  runMigrations(db);
  return db;
}

function eventLine(token: string, harness = 'claude-code', event = 'Stop'): string {
  return JSON.stringify({ token, kind: 'event', harness, event, payload: {} });
}

describe('status tokens across a restart (008, 016)', () => {
  it('a token issued before a restart still delivers events after it', () => {
    const db = setup();
    const before = new StatusRouter({ tokens: new SqliteTokenStore(db) });
    const token = before.issueToken('session-a');

    const after = new StatusRouter({ tokens: new SqliteTokenStore(db) });
    const listener = vi.fn<(delivery: EventDelivery) => void>();
    after.subscribe('claude-code', 'Stop', listener);

    expect(after.handle(eventLine(token))).toEqual({ status: 200 });
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 'session-a', event: 'Stop' }));
  });

  it('the restarted router resolves each token to its own session', () => {
    const db = setup();
    const before = new StatusRouter({ tokens: new SqliteTokenStore(db) });
    const tokenA = before.issueToken('session-a');
    const tokenB = before.issueToken('session-b');

    const after = new StatusRouter({ tokens: new SqliteTokenStore(db) });
    const seen: string[] = [];
    after.subscribe('omp', 'agent_end', (delivery) => seen.push(delivery.sessionId));

    after.handle(eventLine(tokenB, 'omp', 'agent_end'));
    after.handle(eventLine(tokenA, 'omp', 'agent_end'));
    expect(seen).toEqual(['session-b', 'session-a']);
  });

  it('the database holds the SHA-256 of a token, never the token', () => {
    const db = setup();
    const router = new StatusRouter({ tokens: new SqliteTokenStore(db) });
    const token = router.issueToken('session-a');

    const rows = db.prepare('SELECT token_hash, session_id FROM status_tokens').all() as Array<{
      token_hash: string;
      session_id: string;
    }>;
    expect(rows).toEqual([{ token_hash: createHash('sha256').update(token).digest('hex'), session_id: 'session-a' }]);
    expect(JSON.stringify(db.prepare('SELECT * FROM status_tokens').all())).not.toContain(token);
  });

  it('an ended session stays ended after a restart: its token gets 401', () => {
    const db = setup();
    const before = new StatusRouter({ tokens: new SqliteTokenStore(db) });
    const token = before.issueToken('session-a');
    before.invalidateSession('session-a');

    const after = new StatusRouter({ tokens: new SqliteTokenStore(db) });
    expect(after.handle(eventLine(token)).status).toBe(401);
    expect(db.prepare('SELECT COUNT(*) AS n FROM status_tokens').get()).toEqual({ n: 0 });
  });

  it('an unknown token gets 401 with the database store', () => {
    const db = setup();
    const router = new StatusRouter({ tokens: new SqliteTokenStore(db) });
    router.issueToken('session-a');
    expect(router.handle(eventLine('f'.repeat(64))).status).toBe(401);
  });
});
