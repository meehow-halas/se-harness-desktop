import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { AgentLinks } from '../../src/main/orchestration/agentLinks';
import { hardDeleteProject } from '../../src/main/projects/hardDelete';

// 016: the relation is stored with the child, counts only live children, and survives a restart (reopen the file).
let dir: string;
let file: string;
let db: Db;

function addSession(id: string, status: string, deletedAt: string | null = null): void {
  db.prepare(
    `INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at, deleted_at)
     VALUES (?, 'w1', 'p', ?, ?, ?, 0, '2026-12-01T10:00:00.000Z', ?)`,
  ).run(id, id, `seh-${id}`, status, deletedAt);
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-links-'));
  file = path.join(dir, 'test.db');
  db = openDatabase(file);
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('p', 'H', 'h')`).run();
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'p', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w1', 'p1', 'W', 'p', '2026-12-01T00:00:00.000Z')`).run();
  addSession('orch', 'running');
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('agent links (016)', () => {
  it('stores the orchestrator of a child and returns null for a session that is not a child', () => {
    addSession('kid', 'running');
    const links = new AgentLinks(db);
    links.link('kid', 'orch', null);
    expect(links.orchestratorOf('kid')).toBe('orch');
    expect(links.orchestratorOf('orch')).toBeNull();
  });

  it('counts only running, not deleted children of that orchestrator', () => {
    addSession('a', 'running');
    addSession('b', 'exited');
    addSession('c', 'running', '2026-12-01T11:00:00.000Z');
    addSession('d', 'running');
    addSession('other', 'running');
    const links = new AgentLinks(db);
    for (const id of ['a', 'b', 'c']) links.link(id, 'orch', null);
    links.link('d', 'other', null);
    expect(links.liveChildCount('orch')).toBe(1);
    expect(links.liveChildCount('other')).toBe(1);
  });

  it('refuses a second link for the same child (a child has one orchestrator)', () => {
    addSession('kid', 'running');
    const links = new AgentLinks(db);
    links.link('kid', 'orch', null);
    expect(() => links.link('kid', 'orch', null)).toThrow();
  });

  it('a hard-deleted project takes its links with it', () => {
    addSession('kid', 'running');
    new AgentLinks(db).link('kid', 'orch', null);
    hardDeleteProject(db, 'p1');
    expect(new AgentLinks(db).orchestratorOf('kid')).toBeNull();
  });

  it('keeps the relation after the database is reopened (app restart)', () => {
    addSession('kid', 'running');
    new AgentLinks(db).link('kid', 'orch', 'hello');
    db.close();
    db = openDatabase(file);
    runMigrations(db);
    expect(new AgentLinks(db).orchestratorOf('kid')).toBe('orch');
  });

  it('lists only orchestrators that are running and have a running, not deleted child (restart wake)', () => {
    addSession('dead-orch', 'exited');
    addSession('live-child-of-dead', 'running');
    addSession('child-a', 'running');
    addSession('child-b', 'running', '2026-12-01T11:00:00.000Z');
    const links = new AgentLinks(db);
    links.link('live-child-of-dead', 'dead-orch', null);
    links.link('child-a', 'orch', null);
    links.link('child-b', 'orch', null);
    expect(links.orchestratorsWithLiveChildren()).toEqual(['orch']);
  });

  it('takes a pending prompt once and restores it on request', () => {
    addSession('child-p', 'running');
    const links = new AgentLinks(db);
    links.link('child-p', 'orch', 'first prompt');
    expect(links.takePendingPrompt('child-p')).toBe('first prompt');
    expect(links.takePendingPrompt('child-p')).toBeNull();
    links.restorePendingPrompt('child-p', 'first prompt');
    expect(links.takePendingPrompt('child-p')).toBe('first prompt');
  });
});
