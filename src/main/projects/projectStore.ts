import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import type { Db } from '../db/database';
import type { ProfileReferences } from '../harness/profiles';
import { fitLayout, hugLayout, minFrameHeight, NEW_FRAME_COLUMNS, frameWidthForColumns, SNAP, widthForNewTile, workspaceFrame } from '../../shared/canvasLayout';

export interface Project {
  id: string;
  name: string;
  harnessProfileId: string;
  directory: string | null;
  createdAt: string;
  deletedAt: string | null;
}

export interface Workspace {
  id: string;
  projectId: string;
  name: string;
  harnessProfileId: string;
  directory: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  createdAt: string;
  deletedAt: string | null;
}

export interface ProjectInput {
  name: string;
  harnessProfileId: string;
  directory: string | null;
}

export interface WorkspaceInput {
  name: string;
  harnessProfileId: string;
  directory: string | null;
}

export interface FrameGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

interface ProjectRow {
  id: string;
  name: string;
  harness_profile_id: string;
  directory: string | null;
  created_at: string;
  deleted_at: string | null;
}

interface WorkspaceRow {
  id: string;
  project_id: string;
  name: string;
  harness_profile_id: string;
  directory: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  created_at: string;
  deleted_at: string | null;
}

const fromProject = (r: ProjectRow): Project => ({
  id: r.id,
  name: r.name,
  harnessProfileId: r.harness_profile_id,
  directory: r.directory,
  createdAt: r.created_at,
  deletedAt: r.deleted_at,
});

const fromWorkspace = (r: WorkspaceRow): Workspace => ({
  id: r.id,
  projectId: r.project_id,
  name: r.name,
  harnessProfileId: r.harness_profile_id,
  directory: r.directory,
  x: r.x,
  y: r.y,
  width: r.width,
  height: r.height,
  createdAt: r.created_at,
  deletedAt: r.deleted_at,
});

// Required text is trimmed and must be non-empty. A directory is optional but must exist when given.
function cleanName(name: unknown, what: string): string {
  if (typeof name !== 'string' || name.trim().length === 0) throw new ValidationError(`${what} name is required.`);
  return name.trim();
}

function cleanDirectory(directory: unknown): string | null {
  if (directory === null || directory === undefined || directory === '') return null;
  if (typeof directory !== 'string') throw new ValidationError('Directory must be a path.');
  if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) {
    throw new ValidationError(`Directory not found: ${directory}. Choose another folder.`);
  }
  return directory;
}

// A project always has a directory: workspaces and sessions without their own inherit it.
function cleanProjectDirectory(directory: unknown): string {
  if (directory === null || directory === undefined || directory === '') throw new ValidationError('Project directory is required.');
  return cleanDirectory(directory) as string;
}

function cleanHarness(id: unknown): string {
  if (typeof id !== 'string' || id.length === 0) throw new ValidationError('Choose a harness profile.');
  return id;
}

// Projects and workspaces (004). Harness is mandatory and copied into children at creation; later changes
// to a project harness never touch existing workspaces, and a workspace harness never touches sessions.
export class ProjectStore implements ProfileReferences {
  constructor(
    private readonly db: Db,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  listProjects(): Project[] {
    const rows = this.db
      .prepare('SELECT * FROM projects WHERE deleted_at IS NULL ORDER BY rowid')
      .all() as ProjectRow[];
    return rows.map(fromProject);
  }

  getProject(id: string): Project | null {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL').get(id) as
      | ProjectRow
      | undefined;
    return row ? fromProject(row) : null;
  }

  // Live or archived (019): hard delete and the restore paths reach archived projects too.
  findProject(id: string): Project | null {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as ProjectRow | undefined;
    return row ? fromProject(row) : null;
  }

  createProject(input: ProjectInput): Project {
    const project: Project = {
      id: randomUUID(),
      name: cleanName(input.name, 'Project'),
      harnessProfileId: cleanHarness(input.harnessProfileId),
      directory: cleanProjectDirectory(input.directory),
      createdAt: this.now(),
      deletedAt: null,
    };
    this.db
      .prepare('INSERT INTO projects (id, name, harness_profile_id, directory, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(project.id, project.name, project.harnessProfileId, project.directory, project.createdAt);
    return project;
  }

  updateProject(id: string, input: ProjectInput): Project {
    const current = this.getProject(id);
    if (!current) throw new ValidationError('This project no longer exists.');
    const next: Project = {
      ...current,
      name: cleanName(input.name, 'Project'),
      harnessProfileId: cleanHarness(input.harnessProfileId),
      // An unchanged saved directory is kept even if its folder is gone: a missing folder does not block editing (004).
      directory: current.directory !== null && input.directory === current.directory ? current.directory : cleanProjectDirectory(input.directory),
    };
    this.db
      .prepare('UPDATE projects SET name = ?, harness_profile_id = ?, directory = ? WHERE id = ?')
      .run(next.name, next.harnessProfileId, next.directory, id);
    return next;
  }

  listWorkspaces(projectId: string): Workspace[] {
    const rows = this.db
      .prepare('SELECT * FROM workspaces WHERE project_id = ? AND deleted_at IS NULL ORDER BY rowid')
      .all(projectId) as WorkspaceRow[];
    return rows.map(fromWorkspace);
  }

  // Live and archived workspaces of a project (019: hard delete and cursor cleanup cover archived ones).
  listAllWorkspaces(projectId: string): Workspace[] {
    const rows = this.db
      .prepare('SELECT * FROM workspaces WHERE project_id = ? ORDER BY rowid')
      .all(projectId) as WorkspaceRow[];
    return rows.map(fromWorkspace);
  }

  // Frame growth (004): heights grown to the tiles and the frames pushed down are stored, so they do not shrink back.
  fitFrames(projectId: string, tileCount: (workspaceId: string) => number, collapsed: ReadonlySet<string>): Workspace[] {
    return this.db.transaction(() => {
      const workspaces = this.listWorkspaces(projectId);
      const fitted = fitLayout(workspaces, tileCount, collapsed);
      return workspaces.map((w, i) => {
        const { x, y, width, height } = fitted[i];
        return y === w.y && height === w.height ? w : this.setGeometry(w.id, { x, y, width, height });
      });
    })();
  }

  // Stored frames closed around their tiles (run once at start), so no saved empty column or row stays.
  hugFrames(projectId: string, tileCount: (workspaceId: string) => number, collapsed: ReadonlySet<string>): void {
    this.db.transaction(() => {
      const workspaces = this.listWorkspaces(projectId);
      const hugged = hugLayout(workspaces, tileCount, collapsed);
      workspaces.forEach((w, i) => {
        const { x, y, width, height } = hugged[i];
        if (y !== w.y || width !== w.width || height !== w.height) this.setGeometry(w.id, { x, y, width, height });
      });
    })();
  }

  // A new session tile in a frame (047): the frame widens one column when it is one full row below `tilesPerRow`.
  // `tilesBefore` is the frame's tiles before the new one; `tilesOf` gives every frame's tiles, and other frames are read as drawn.
  widenForNewTile(
    workspaceId: string,
    tilesBefore: number,
    tilesPerRow: number,
    tilesOf: (workspaceId: string) => number,
    collapsed: ReadonlySet<string>,
  ): void {
    const self = this.getWorkspace(workspaceId);
    if (!self || collapsed.has(self.id)) return;
    const others = this.listWorkspaces(self.projectId)
      .filter((w) => w.id !== self.id)
      .map((w) => workspaceFrame(w, tilesOf(w.id), collapsed.has(w.id)));
    const width = widthForNewTile(self, tilesBefore, tilesPerRow, others);
    if (width !== self.width) this.setGeometry(self.id, { x: self.x, y: self.y, width, height: self.height });
  }

  // Soft delete (014): the workspace moves to the archive; its sessions and usage records stay.
  archiveWorkspace(id: string, at: string): boolean {
    return this.db.prepare('UPDATE workspaces SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(at, id).changes === 1;
  }

  // Soft delete (014): the project moves to the archive (its workspaces and sessions are archived with it by the caller).
  archiveProject(id: string, at: string): boolean {
    return this.db.prepare('UPDATE projects SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').run(at, id).changes === 1;
  }

  getWorkspace(id: string): Workspace | null {
    const row = this.db.prepare('SELECT * FROM workspaces WHERE id = ? AND deleted_at IS NULL').get(id) as
      | WorkspaceRow
      | undefined;
    return row ? fromWorkspace(row) : null;
  }

  // The frame is placed by the caller (first free spot in the visible area); size defaults to 3 columns, 1 row.
  createWorkspace(projectId: string, input: WorkspaceInput, place: { x: number; y: number }): Workspace {
    if (!this.getProject(projectId)) throw new ValidationError('This project no longer exists.');
    const width = frameWidthForColumns(NEW_FRAME_COLUMNS);
    const height = minFrameHeight(0, NEW_FRAME_COLUMNS);
    const workspace: Workspace = {
      id: randomUUID(),
      projectId,
      name: cleanName(input.name, 'Workspace'),
      harnessProfileId: cleanHarness(input.harnessProfileId),
      directory: cleanDirectory(input.directory),
      x: place.x,
      y: place.y,
      width,
      height,
      createdAt: this.now(),
      deletedAt: null,
    };
    this.db
      .prepare(
        `INSERT INTO workspaces (id, project_id, name, harness_profile_id, directory, x, y, width, height, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        workspace.id,
        projectId,
        workspace.name,
        workspace.harnessProfileId,
        workspace.directory,
        workspace.x,
        workspace.y,
        workspace.width,
        workspace.height,
        workspace.createdAt,
      );
    return workspace;
  }

  updateWorkspace(id: string, input: WorkspaceInput): Workspace {
    const current = this.getWorkspace(id);
    if (!current) throw new ValidationError('This workspace no longer exists.');
    const next: Workspace = {
      ...current,
      name: cleanName(input.name, 'Workspace'),
      harnessProfileId: cleanHarness(input.harnessProfileId),
      directory: cleanDirectory(input.directory),
    };
    this.db
      .prepare('UPDATE workspaces SET name = ?, harness_profile_id = ?, directory = ? WHERE id = ?')
      .run(next.name, next.harnessProfileId, next.directory, id);
    return next;
  }

  // Stores geometry as given. Positions are snapped by the caller (canvasLayout.dropPosition); only sizes are checked here.
  setGeometry(id: string, geometry: FrameGeometry): Workspace {
    for (const v of [geometry.x, geometry.y, geometry.width, geometry.height]) {
      if (!Number.isInteger(v)) throw new ValidationError('Frame geometry must be whole pixels.');
    }
    if (geometry.width % SNAP !== 0 || geometry.height % SNAP !== 0) {
      throw new ValidationError('Frame size must be a multiple of 8 px.');
    }
    const current = this.getWorkspace(id);
    if (!current) throw new ValidationError('This workspace no longer exists.');
    this.db
      .prepare('UPDATE workspaces SET x = ?, y = ?, width = ?, height = ? WHERE id = ?')
      .run(geometry.x, geometry.y, geometry.width, geometry.height, id);
    return { ...current, ...geometry };
  }

  // ProfileReferences (003): projects and workspaces that use a harness profile.
  usedBy(profileId: string): Array<{ kind: 'project' | 'workspace'; id: string; name: string }> {
    const projects = this.db
      .prepare('SELECT id, name FROM projects WHERE harness_profile_id = ? AND deleted_at IS NULL')
      .all(profileId) as Array<{ id: string; name: string }>;
    const workspaces = this.db
      .prepare('SELECT id, name FROM workspaces WHERE harness_profile_id = ? AND deleted_at IS NULL')
      .all(profileId) as Array<{ id: string; name: string }>;
    return [
      ...projects.map((p) => ({ kind: 'project' as const, ...p })),
      ...workspaces.map((w) => ({ kind: 'workspace' as const, ...w })),
    ];
  }

  reassign(fromProfileId: string, toProfileId: string): void {
    this.db.transaction(() => {
      this.db.prepare('UPDATE projects SET harness_profile_id = ? WHERE harness_profile_id = ?').run(toProfileId, fromProfileId);
      this.db.prepare('UPDATE workspaces SET harness_profile_id = ? WHERE harness_profile_id = ?').run(toProfileId, fromProfileId);
    })();
  }
}
