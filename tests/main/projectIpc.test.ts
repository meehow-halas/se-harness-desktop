import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterAll, describe, expect, it } from 'vitest';
import { IPC } from '../../src/shared/api';
import { runMigrations } from '../../src/main/db/migrate';
import { hugStoredFrames, registerProjectIpc, type IpcHandleTarget } from '../../src/main/projects/ipc';
import { ProjectStore } from '../../src/main/projects/projectStore';
import { findFreePosition, frameHeightForRows, frameWidthForColumns, NEW_FRAME_COLUMNS } from '../../src/shared/canvasLayout';

type Listener = (event: unknown, ...args: unknown[]) => unknown;

// A project requires an existing directory (b0ef7ba); one temp folder serves every project in this file.
const PROJECT_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-063-project-'));
afterAll(() => fs.rmSync(PROJECT_DIR, { recursive: true, force: true }));

// Captures handlers so the test calls the real channel functions, as the renderer's bridge would.
function harness(
  tiles: Record<string, number> = {},
  collapsed: Record<string, string[]> = {},
): { call: (channel: string, ...args: unknown[]) => unknown; store: ProjectStore } {
  const db = new Database(':memory:');
  runMigrations(db);
  db.prepare("INSERT INTO harness_profiles (id, name, command) VALUES ('p-claude', 'Claude', 'claude')").run();
  const store = new ProjectStore(db, () => '2026-12-01T00:00:00.000Z');
  const handlers = new Map<string, Listener>();
  const target: IpcHandleTarget = { handle: (channel, listener) => handlers.set(channel, listener) };
  registerProjectIpc(
    target,
    store,
    (workspaceId) => tiles[workspaceId] ?? 0,
    (projectId) => collapsed[projectId] ?? [],
  );
  return {
    store,
    call: (channel, ...args) => {
      const listener = handlers.get(channel);
      if (!listener) throw new Error(`no handler for ${channel}`);
      return listener(undefined, ...args);
    },
  };
}

describe('project IPC', () => {
  it('refuses a geometry that overlaps another frame of the same project, naming it', () => {
    const { call } = harness();
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    const a = call(IPC.workspaceCreate, project.id, { name: 'Alpha', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 0 }) as {
      id: string;
    };
    const b = call(IPC.workspaceCreate, project.id, { name: 'Beta', harnessProfileId: 'p-claude', directory: null }, { x: 1000, y: 0 }) as {
      id: string;
    };

    expect(() => call(IPC.workspaceSetGeometry, b.id, { x: 200, y: 0, width: 784, height: 224 })).toThrow(
      'Beta cannot move there: overlaps Alpha.',
    );
    expect(() => call(IPC.workspaceSetGeometry, a.id, { x: 0, y: 0, width: 200, height: 224 })).toThrow(
      'Alpha cannot be smaller than its content.',
    );
    const moved = call(IPC.workspaceSetGeometry, b.id, { x: 1024, y: 0, width: 784, height: 224 }) as { x: number };
    expect(moved.x).toBe(1024);
  });

  it('refuses a new frame that would overlap, before anything is stored', () => {
    const { call, store } = harness();
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    call(IPC.workspaceCreate, project.id, { name: 'Alpha', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 0 });
    expect(() => call(IPC.workspaceCreate, project.id, { name: 'Gamma', harnessProfileId: 'p-claude', directory: null }, { x: 200, y: 0 })).toThrow(
      'Gamma cannot move there: overlaps Alpha.',
    );
    expect(store.listWorkspaces(project.id).map((w) => w.name)).toEqual(['Alpha']);
  });

  it('places a new frame at the given spot, with the default one-column size', () => {
    const { call } = harness();
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    const created = call(IPC.workspaceCreate, project.id, { name: 'W', harnessProfileId: 'p-claude', directory: null }, { x: 808, y: 240 }) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    expect(created).toMatchObject({ x: 808, y: 240, width: 272, height: 224 });
  });

  it('accepts a spot found from the listed frames even when a frame grew to hold its tiles', () => {
    const tiles: Record<string, number> = {};
    const { call } = harness(tiles);
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    const alpha = call(IPC.workspaceCreate, project.id, { name: 'Alpha', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 0 }) as {
      id: string;
    };
    tiles[alpha.id] = 12;
    const listed = call(IPC.workspaceList, project.id) as Array<{ id: string; x: number; y: number; width: number; height: number }>;
    const size = { width: frameWidthForColumns(NEW_FRAME_COLUMNS), height: frameHeightForRows(1) };
    const place = findFreePosition(listed, size, { x: 0, y: 0, width: 800, height: 600 });
    expect(() =>
      call(IPC.workspaceCreate, project.id, { name: 'Beta', harnessProfileId: 'p-claude', directory: null }, place),
    ).not.toThrow();
  });

  it('checks a new frame against a collapsed frame at its header height, not its stored height', () => {
    const tiles: Record<string, number> = {};
    const collapsed: Record<string, string[]> = {};
    const { call } = harness(tiles, collapsed);
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    const alpha = call(IPC.workspaceCreate, project.id, { name: 'Alpha', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 0 }) as {
      id: string;
    };
    tiles[alpha.id] = 12;
    const below = { x: 0, y: 300 };
    expect(() => call(IPC.workspaceCreate, project.id, { name: 'Beta', harnessProfileId: 'p-claude', directory: null }, below)).toThrow(
      'Beta cannot move there: overlaps Alpha.',
    );
    collapsed[project.id] = [alpha.id];
    expect(() => call(IPC.workspaceCreate, project.id, { name: 'Beta', harnessProfileId: 'p-claude', directory: null }, below)).not.toThrow();
  });

  it('pushes the frames below a frame down when it expands, and keeps its stored height while collapsed', () => {
    const tiles: Record<string, number> = {};
    const collapsed: Record<string, string[]> = {};
    const { call } = harness(tiles, collapsed);
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    const alpha = call(IPC.workspaceCreate, project.id, { name: 'Alpha', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 0 }) as {
      id: string;
    };
    const beta = call(IPC.workspaceCreate, project.id, { name: 'Beta', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 300 }) as {
      id: string;
    };
    tiles[alpha.id] = 12;
    collapsed[project.id] = [alpha.id];
    const listedCollapsed = call(IPC.workspaceList, project.id) as Array<{ id: string; y: number; height: number }>;
    const collapsedAlpha = listedCollapsed.find((w) => w.id === alpha.id) as { height: number };
    expect(collapsedAlpha.height).toBe(224);
    expect(listedCollapsed.find((w) => w.id === beta.id)?.y).toBe(300);

    collapsed[project.id] = [];
    const listed = call(IPC.workspaceList, project.id) as Array<{ id: string; y: number; height: number }>;
    const expandedAlpha = listed.find((w) => w.id === alpha.id) as { y: number; height: number };
    const movedBeta = listed.find((w) => w.id === beta.id) as { y: number };
    expect(expandedAlpha.height).toBeGreaterThan(224);
    expect(movedBeta.y).toBeGreaterThanOrEqual(expandedAlpha.y + expandedAlpha.height);
  });

  it('refuses non-finite coordinates on create and geometry, and wrong types instead of coercing them', () => {
    const { call } = harness();
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    expect(() => call(IPC.workspaceCreate, project.id, { name: 'W', harnessProfileId: 'p-claude', directory: null }, { x: Number.NaN, y: 0 })).toThrow(
      'X must be a number.',
    );
    const ws = call(IPC.workspaceCreate, project.id, { name: 'W', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 0 }) as { id: string };
    expect(() => call(IPC.workspaceSetGeometry, ws.id, { x: Infinity, y: 0, width: 784, height: 224 })).toThrow('X must be a number.');
    expect(() => call(IPC.projectCreate, { name: 42, harnessProfileId: 'p-claude', directory: null })).toThrow('Name must be text.');
  });

  it('updates a project and a workspace and lists them back', () => {
    const { call } = harness();
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    const renamed = call(IPC.projectUpdate, project.id, { name: 'Renamed', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { name: string };
    expect(renamed.name).toBe('Renamed');
    const ws = call(IPC.workspaceCreate, project.id, { name: 'W', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 0 }) as { id: string };
    call(IPC.workspaceUpdate, ws.id, { name: 'W2', harnessProfileId: 'p-claude', directory: null });
    expect(call(IPC.workspaceList, project.id)).toEqual([expect.objectContaining({ id: ws.id, name: 'W2' })]);
  });

  it('reports a saved directory that no longer exists, without blocking edits', () => {
    const { call } = harness();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-004-missing-'));
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: dir }) as { id: string; directoryMissing: boolean };
    expect(project.directoryMissing).toBe(false);
    fs.rmSync(dir, { recursive: true });
    const listed = call(IPC.projectList) as Array<{ id: string; directoryMissing: boolean }>;
    expect(listed.find((p) => p.id === project.id)?.directoryMissing).toBe(true);
    const renamed = call(IPC.projectUpdate, project.id, { name: 'Still editable', harnessProfileId: 'p-claude', directory: dir }) as { name: string };
    expect(renamed.name).toBe('Still editable');
  });

  it('rejects a project saved without a harness profile', () => {
    const { call } = harness();
    expect(() => call(IPC.projectCreate, { name: 'P', harnessProfileId: '', directory: null })).toThrow(
      'Choose a harness profile.',
    );
  });
});

// 004 frame height: growth is persisted, pushes frames below, and does not shrink back.
describe('project IPC frame growth', () => {
  type Ws = { id: string; x: number; y: number; width: number; height: number };

  function column() {
    const tiles: Record<string, number> = {};
    const { call, store } = harness(tiles);
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    const make = (name: string, y: number) =>
      (call(IPC.workspaceCreate, project.id, { name, harnessProfileId: 'p-claude', directory: null }, { x: 0, y }) as Ws).id;
    // Created out of spatial order: the push must follow positions, not rows in the table.
    const a = make('Alpha', 0);
    const c = make('Gamma', 480);
    const b = make('Beta', 240);
    // The growth cases below are written for 3-column frames; the new-frame default is one column now.
    for (const w of call(IPC.workspaceList, project.id) as Ws[]) {
      call(IPC.workspaceSetGeometry, w.id, { x: 0, y: w.y, width: 784, height: w.height });
    }
    const list = () => call(IPC.workspaceList, project.id) as Ws[];
    const geometry = (rows: Ws[]) => Object.fromEntries(rows.map((w) => [w.id, [w.y, w.height]]));
    return { tiles, call, store, project, a, b, c, list, geometry };
  }

  it('stores a grown height and pushes the frames below down in order', () => {
    const { tiles, store, a, b, c, list, geometry } = column();
    tiles[a] = 7; // 3 columns, 3 rows: 560
    // Pushed frames keep the 16 px gap: b starts 16 px below a, c 16 px below b.
    const expected = { [a]: [0, 560], [b]: [576, 224], [c]: [816, 224] };
    expect(geometry(list())).toEqual(expected);
    expect(store.getWorkspace(a)).toMatchObject({ y: 0, height: 560 });
    expect(store.getWorkspace(c)).toMatchObject({ y: 816, height: 224 });
  });

  it('does not shrink or move back when tiles are removed', () => {
    const { tiles, a, b, c, list, geometry } = column();
    tiles[a] = 4;
    list();
    tiles[a] = 0;
    expect(geometry(list())).toEqual({ [a]: [0, 392], [b]: [408, 224], [c]: [648, 224] });
  });

  it('grows a saved frame to its tiles and checks overlap against grown neighbours', () => {
    const { tiles, call, a, b } = column();
    tiles[a] = 4;
    expect(() => call(IPC.workspaceSetGeometry, b, { x: 0, y: 240, width: 784, height: 224 })).toThrow('Beta cannot move there: overlaps Alpha.');
    const moved = call(IPC.workspaceSetGeometry, a, { x: 2000, y: 0, width: 784, height: 224 }) as Ws;
    expect(moved.height).toBe(392);
  });

  it('narrowing a frame pushes the frames below down', () => {
    const { tiles, call, a, b, c, list, geometry } = column();
    tiles[a] = 3;
    list();
    call(IPC.workspaceSetGeometry, a, { x: 0, y: 0, width: 272, height: 560 }); // 1 column, 3 rows
    expect(geometry(list())).toEqual({ [a]: [0, 560], [b]: [576, 224], [c]: [816, 224] });
  });

  it('refuses a height beyond the tiles that reaches a frame below', () => {
    const { tiles, call, a } = column();
    tiles[a] = 3;
    expect(() => call(IPC.workspaceSetGeometry, a, { x: 0, y: 0, width: 528, height: 440 })).toThrow('Alpha cannot move there: overlaps Beta.');
    expect(() => call(IPC.workspaceSetGeometry, a, { x: 0, y: 0, width: 784, height: 392 })).toThrow('Alpha cannot move there: overlaps Beta.');
  });

  it('places a new frame only where the grown frames leave room', () => {
    const { tiles, call, project, c } = column();
    tiles[c] = 4; // 480 + 392 = 872
    expect(() => call(IPC.workspaceCreate, project.id, { name: 'Delta', harnessProfileId: 'p-claude', directory: null }, { x: 0, y: 720 })).toThrow(
      'Delta cannot move there: overlaps Gamma.',
    );
  });
});

describe('stored frames at start', () => {
  const frames = (store: ProjectStore, id: string) => store.listWorkspaces(id).map(({ x, y, width, height }) => ({ x, y, width, height }));

  it('close around their tiles, keep their place and stay put on the next start', () => {
    const tiles: Record<string, number> = {};
    const collapsed: Record<string, string[]> = {};
    const { call, store } = harness(tiles, collapsed);
    const project = call(IPC.projectCreate, { name: 'P', harnessProfileId: 'p-claude', directory: PROJECT_DIR }) as { id: string };
    const make = (name: string, y: number) =>
      (call(IPC.workspaceCreate, project.id, { name, harnessProfileId: 'p-claude', directory: null }, { x: 0, y }) as { id: string }).id;
    const two = make('Two', 0);
    const shut = make('Shut', 1000);
    tiles[two] = 2;
    tiles[shut] = 1;
    store.setGeometry(two, { x: 0, y: 0, width: 1040, height: 600 });
    store.setGeometry(shut, { x: 0, y: 1000, width: 784, height: 600 });
    collapsed[project.id] = [shut];
    const start = () => hugStoredFrames(store, (id) => tiles[id] ?? 0, (id) => collapsed[id] ?? []);

    start();
    const expected = [
      { x: 0, y: 0, width: 528, height: 224 },
      { x: 0, y: 1000, width: 272, height: 224 },
    ];
    expect(frames(store, project.id)).toEqual(expected);
    start();
    expect(frames(store, project.id)).toEqual(expected);
  });
});
