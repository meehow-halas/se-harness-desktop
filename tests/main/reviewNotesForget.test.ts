import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { KeyValueStore } from '../../src/main/db/keyValueStore';
import { runMigrations } from '../../src/main/db/migrate';
import { forgetSessionUiState } from '../../src/main/sessions/sessionUiState';
import { registerSessionRestoreIpc } from '../../src/main/sessions/archiveIpc';
import { IPC } from '../../src/shared/api';
import { comparisonsKey } from '../../src/shared/changes';
import { reviewNotesKey } from '../../src/shared/reviewNotes';

// 058: a permanently deleted session takes its review notes with it; an archived session that is still live refuses
// the delete and keeps them. Fixture: session "gone" is archived, "live" is not, "kept" is archived but not deleted.
let dir: string;
let db: Db;
let handlers: Record<string, (event: unknown, ...args: unknown[]) => unknown>;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-notes-forget-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('h', 'H', 'h')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P1', 'h', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at, deleted_at) VALUES ('w1', 'p1', 'w1', 'h', '2026-12-01T00:00:00.000Z', NULL)`).run();
  const sess = (id: string, status: string, deleted: string | null) =>
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at, deleted_at)
                VALUES (?, 'w1', 'h', ?, ?, ?, 0, '2026-12-01T00:00:00.000Z', ?)`).run(id, id, `seh-${id}`, status, deleted);
  sess('gone', 'exited', '2026-12-02T00:00:00.000Z');
  sess('live', 'exited', null);
  sess('kept', 'exited', '2026-12-02T00:00:00.000Z');
  handlers = {};
  registerSessionRestoreIpc(
    { handle: (channel, listener) => { handlers[channel] = listener; } },
    { db, forgetSession: (id) => forgetSessionUiState(uiState, id) },
  );
});

let uiState: KeyValueStore;

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function storeNotes(ids: string[]): void {
  uiState = new KeyValueStore(db, 'ui_state');
  for (const id of ids) uiState.set(reviewNotesKey(id), [{ id: 'n', text: 't', refs: [] }]);
}

describe('review notes of a deleted session (058)', () => {
  it('removes the notes of a session that is deleted permanently, and keeps the others', async () => {
    storeNotes(['gone', 'kept']);
    await handlers[IPC.sessionDeleteHard](null, 'gone');
    expect(uiState.get(reviewNotesKey('gone'))).toBeUndefined();
    expect(uiState.get(reviewNotesKey('kept'))).toEqual([{ id: 'n', text: 't', refs: [] }]);
  });

  it('deleting a key that was never written leaves the others alone', () => {
    storeNotes(['kept']);
    expect(() => uiState.delete(reviewNotesKey('never'))).not.toThrow();
    expect(uiState.get(reviewNotesKey('kept'))).toEqual([{ id: 'n', text: 't', refs: [] }]);
  });

  it('keeps the notes when the delete is refused (the session is still live)', async () => {
    storeNotes(['live']);
    await expect(handlers[IPC.sessionDeleteHard](null, 'live')).rejects.toThrow();
    expect(uiState.get(reviewNotesKey('live'))).toEqual([{ id: 'n', text: 't', refs: [] }]);
  });

  it('removes the Changes comparisons of every worktree with the session, and keeps the others (104)', async () => {
    storeNotes(['gone', 'kept']);
    const stored = { '': { view: 'all', base: null, commit: null }, '/wt/a': { view: 'uncommitted', base: 'refs/heads/dev', commit: null } };
    uiState.set(comparisonsKey('gone'), stored);
    uiState.set(comparisonsKey('kept'), stored);
    await handlers[IPC.sessionDeleteHard](null, 'gone');
    expect(uiState.get(comparisonsKey('gone'))).toBeUndefined();
    expect(uiState.get(comparisonsKey('kept'))).toEqual(stored);
  });
});
