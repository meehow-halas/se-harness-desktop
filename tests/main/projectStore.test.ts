import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/main/db/migrate';
import { ProjectStore, ValidationError } from '../../src/main/projects/projectStore';

// Real in-memory database with the real migrations; only the clock is fixed.
function setup(): { db: Database.Database; store: ProjectStore; dirA: string; dirB: string } {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  db.prepare("INSERT INTO harness_profiles (id, name, command) VALUES ('p-claude', 'Claude', 'claude')").run();
  db.prepare("INSERT INTO harness_profiles (id, name, command) VALUES ('p-cursor', 'Cursor', 'cursor-agent')").run();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-004-'));
  const dirA = path.join(root, 'alpha');
  const dirB = path.join(root, 'beta');
  fs.mkdirSync(dirA);
  fs.mkdirSync(dirB);
  return { db, store: new ProjectStore(db, () => '2026-12-01T00:00:00.000Z'), dirA, dirB };
}

describe('ProjectStore', () => {
  let ctx: ReturnType<typeof setup>;

  beforeEach(() => {
    ctx = setup();
  });

  afterEach(() => {
    ctx.db.close();
  });

  it('refuses a project without a harness profile', () => {
    expect(() => ctx.store.createProject({ name: 'P', harnessProfileId: '', directory: null })).toThrow(ValidationError);
  });

  it('refuses a project without a name', () => {
    expect(() => ctx.store.createProject({ name: '   ', harnessProfileId: 'p-claude', directory: ctx.dirA })).toThrow(
      /name is required/,
    );
  });

  it('refuses a project without a directory on create and on update', () => {
    expect(() => ctx.store.createProject({ name: 'P', harnessProfileId: 'p-claude', directory: null })).toThrow(
      'Project directory is required.',
    );
    const project = ctx.store.createProject({ name: 'P', harnessProfileId: 'p-claude', directory: ctx.dirA });
    expect(() => ctx.store.updateProject(project.id, { name: 'P', harnessProfileId: 'p-claude', directory: null })).toThrow(
      'Project directory is required.',
    );
    expect(ctx.store.getProject(project.id)?.directory).toBe(ctx.dirA);
  });

  it('refuses a directory that does not exist, with the path in the message', () => {
    const missing = path.join(ctx.dirA, 'nope');
    expect(() => ctx.store.createProject({ name: 'P', harnessProfileId: 'p-claude', directory: missing })).toThrow(
      `Directory not found: ${missing}. Choose another folder.`,
    );
  });

  it('keeps a changed project harness away from existing workspaces, and a new workspace takes the value given', () => {
    const project = ctx.store.createProject({ name: 'P', harnessProfileId: 'p-claude', directory: ctx.dirA });
    const first = ctx.store.createWorkspace(project.id, { name: 'W1', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 0 });

    ctx.store.updateProject(project.id, { name: 'P', harnessProfileId: 'p-cursor', directory: ctx.dirA });

    expect(ctx.store.getWorkspace(first.id)?.harnessProfileId).toBe('p-claude');
    const second = ctx.store.createWorkspace(project.id, { name: 'W2', harnessProfileId: 'p-cursor', directory: null }, { x: 0, y: 0 });
    expect(second.harnessProfileId).toBe('p-cursor');
  });

  it('lets a workspace take a harness different from its project', () => {
    const project = ctx.store.createProject({ name: 'P', harnessProfileId: 'p-claude', directory: ctx.dirA });
    const ws = ctx.store.createWorkspace(project.id, { name: 'W', harnessProfileId: 'p-cursor', directory: null }, { x: 0, y: 0 });
    expect(ws.harnessProfileId).toBe('p-cursor');
    expect(ctx.store.getProject(project.id)?.harnessProfileId).toBe('p-claude');
  });

  it('stores frame geometry on the workspace and rejects sizes off the 8 px grid', () => {
    const project = ctx.store.createProject({ name: 'P', harnessProfileId: 'p-claude', directory: ctx.dirA });
    const ws = ctx.store.createWorkspace(project.id, { name: 'W', harnessProfileId: 'p-claude', directory: null }, { x: 16, y: 24 });
    // A new frame is one tile column wide (f2eb4eb): 2·8 + 240 + 16.
    expect(ws.width).toBe(272);
    expect(ws.height).toBe(224);

    ctx.store.setGeometry(ws.id, { x: 64, y: 96, width: 1040, height: 392 });
    const reread = ctx.store.getWorkspace(ws.id);
    expect(reread).toMatchObject({ x: 64, y: 96, width: 1040, height: 392 });

    ctx.store.setGeometry(ws.id, { x: 60, y: 96, width: 1040, height: 392 });
    expect(ctx.store.getWorkspace(ws.id)?.x).toBe(60);
    expect(() => ctx.store.setGeometry(ws.id, { x: 64, y: 96, width: 1044, height: 392 })).toThrow(/multiple of 8/);
  });

  it('reassigns projects and workspaces when a profile is removed (003 hook) and reports them as users', () => {
    const project = ctx.store.createProject({ name: 'P', harnessProfileId: 'p-claude', directory: ctx.dirA });
    ctx.store.createWorkspace(project.id, { name: 'W', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 0 });

    expect(ctx.store.usedBy('p-claude').map((u) => u.kind).sort()).toEqual(['project', 'workspace']);
    ctx.store.reassign('p-claude', 'p-cursor');
    expect(ctx.store.usedBy('p-claude')).toEqual([]);
    expect(ctx.store.getProject(project.id)?.harnessProfileId).toBe('p-cursor');
  });

  it('keeps projects and workspaces across a new store on the same database (restart)', () => {
    const project = ctx.store.createProject({ name: 'P', harnessProfileId: 'p-claude', directory: ctx.dirB });
    ctx.store.createWorkspace(project.id, { name: 'W', harnessProfileId: 'p-claude', directory: null }, { x: 8, y: 16 });

    const afterRestart = new ProjectStore(ctx.db);
    expect(afterRestart.listProjects()).toEqual([expect.objectContaining({ id: project.id, directory: ctx.dirB })]);
    expect(afterRestart.listWorkspaces(project.id)).toEqual([expect.objectContaining({ name: 'W', x: 8, y: 16 })]);
  });
});
