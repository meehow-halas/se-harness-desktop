import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../src/main/db/migrate';
import { ProjectStore } from '../../src/main/projects/projectStore';
import { GAP, frameHeightForRows, frameWidthForColumns } from '../../src/shared/canvasLayout';

// 047: the store widens a frame for a new tile with the real database. Frames are read as drawn, and only the same
// project's frames count as neighbours.

let db: Database.Database;
let store: ProjectStore;

beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  db.prepare("INSERT INTO harness_profiles (id, name, command) VALUES ('stub', 'Stub', 'stub')").run();
  db.prepare("INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'stub', '2026-12-01T00:00:00.000Z')").run();
  db.prepare("INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p2', 'Q', 'stub', '2026-12-01T00:00:00.000Z')").run();
  store = new ProjectStore(db, () => '2026-12-01T00:00:00.000Z');
});

afterEach(() => {
  db.close();
});

function place(id: string, projectId: string, x: number, y: number, columns: number, rows = 1): void {
  db.prepare(
    `INSERT INTO workspaces (id, project_id, name, harness_profile_id, x, y, width, height, created_at)
     VALUES (?, ?, ?, 'stub', ?, ?, ?, ?, '2026-12-01T00:00:00.000Z')`,
  ).run(id, projectId, id, x, y, frameWidthForColumns(columns), frameHeightForRows(rows));
}

const widthOf = (id: string): number => store.getWorkspace(id)?.width ?? -1;
const noTiles = (): number => 0;

describe('ProjectStore.widenForNewTile (047)', () => {
  it('widens a one-row full frame by one column when N allows and nothing blocks it', () => {
    place('self', 'p1', 0, 0, 1);
    store.widenForNewTile('self', 1, 3, noTiles, new Set());
    expect(widthOf('self')).toBe(frameWidthForColumns(2));
    expect(store.getWorkspace('self')?.x).toBe(0);
    expect(store.getWorkspace('self')?.height).toBe(frameHeightForRows(1));
  });

  it('leaves the frame alone when the tile count is not a full row', () => {
    place('self', 'p1', 0, 0, 2);
    store.widenForNewTile('self', 1, 3, noTiles, new Set());
    expect(widthOf('self')).toBe(frameWidthForColumns(2));
  });

  it('leaves the frame alone when it is already N columns wide', () => {
    place('self', 'p1', 0, 0, 2);
    store.widenForNewTile('self', 2, 2, noTiles, new Set());
    expect(widthOf('self')).toBe(frameWidthForColumns(2));
  });

  it('never widens a collapsed frame', () => {
    place('self', 'p1', 0, 0, 1);
    store.widenForNewTile('self', 1, 3, noTiles, new Set(['self']));
    expect(widthOf('self')).toBe(frameWidthForColumns(1));
  });

  it('does not widen into a neighbour, and reads that neighbour as drawn (its tiles grow its height)', () => {
    place('self', 'p1', 0, 0, 1);
    // A neighbour inside the area the widened frame would take (its second column), tall because it holds many tiles.
    place('near', 'p1', frameWidthForColumns(1) + GAP, 0, 1, 1);
    store.widenForNewTile('self', 1, 3, (id) => (id === 'near' ? 6 : 0), new Set());
    expect(widthOf('self')).toBe(frameWidthForColumns(1));
  });

  it('ignores frames of another project', () => {
    place('self', 'p1', 0, 0, 1);
    // Inside the area the widened frame would take: only the project filter lets the widening through.
    place('other', 'p2', frameWidthForColumns(1) + GAP, 0, 1, 1);
    store.widenForNewTile('self', 1, 3, noTiles, new Set());
    expect(widthOf('self')).toBe(frameWidthForColumns(2));
  });
});
