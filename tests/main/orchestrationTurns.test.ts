import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { claudeLastReply, ompLastReply, TurnStore } from '../../src/main/orchestration/turns';

// 016 last reply: taken from the turn-end hook payload, never from a transcript.
describe('claudeLastReply (Stop.last_assistant_message)', () => {
  it('returns the message text of the Stop payload', () => {
    expect(claudeLastReply({ session_id: 'x', last_assistant_message: 'all done' })).toBe('all done');
  });

  it.each([
    ['no field', { session_id: 'x' }],
    ['a non-string field', { last_assistant_message: 3 }],
    ['not an object', 'text'],
  ])('returns null for %s', (_label, payload) => {
    expect(claudeLastReply(payload)).toBeNull();
  });
});

describe('ompLastReply (agent_end.messages)', () => {
  it('returns the text of the last assistant message, not an earlier one', () => {
    const payload = {
      messages: [
        { role: 'assistant', content: 'first' },
        { role: 'user', content: 'question' },
        { role: 'assistant', content: 'second' },
        { role: 'user', content: 'thanks' },
      ],
    };
    expect(ompLastReply(payload)).toBe('second');
  });

  it('joins the text parts of a structured assistant message and skips other parts', () => {
    const payload = {
      messages: [
        {
          role: 'assistant',
          content: [
            { type: 'text', text: 'part one. ' },
            { type: 'tool_call', name: 'bash' },
            { type: 'text', text: 'part two.' },
          ],
        },
      ],
    };
    expect(ompLastReply(payload)).toBe('part one. part two.');
  });

  it('returns null when there is no assistant message', () => {
    expect(ompLastReply({ messages: [{ role: 'user', content: 'hi' }] })).toBeNull();
    expect(ompLastReply({})).toBeNull();
  });
});

describe('TurnStore (016 last_turn_end)', () => {
  let dir: string;
  let db: Db;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-turns-'));
    db = openDatabase(path.join(dir, 'test.db'));
    runMigrations(db);
    db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('p', 'H', 'h')`).run();
    db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'p', '2026-12-01T00:00:00.000Z')`).run();
    db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w1', 'p1', 'W', 'p', '2026-12-01T00:00:00.000Z')`).run();
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at)
                VALUES ('s1', 'w1', 'p', 'S1', 'seh-s1', 'running', 0, '2026-12-01T10:00:00.000Z')`).run();
  });

  afterEach(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('is null before any turn end, and keeps the latest turn end and reply', () => {
    const turns = new TurnStore(db);
    expect(turns.get('s1')).toBeNull();
    turns.record('s1', '2026-12-02T10:00:00.000Z', 'first reply');
    turns.record('s1', '2026-12-02T11:00:00.000Z', null);
    expect(turns.get('s1')).toEqual({ endedAt: '2026-12-02T11:00:00.000Z', lastReply: null });
  });

  it('keeps the turn end after the database is reopened (app restart)', () => {
    new TurnStore(db).record('s1', '2026-12-02T10:00:00.000Z', 'kept');
    db.close();
    db = openDatabase(path.join(dir, 'test.db'));
    runMigrations(db);
    expect(new TurnStore(db).get('s1')).toEqual({ endedAt: '2026-12-02T10:00:00.000Z', lastReply: 'kept' });
  });
});
