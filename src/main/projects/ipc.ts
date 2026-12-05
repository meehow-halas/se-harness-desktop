import fs from 'node:fs';
import { IPC, type FrameGeometryDto, type ProjectDto, type ProjectInputDto, type WorkspaceDto, type WorkspaceInputDto } from '../../shared/api';
import {
  collapsedFrameHeight,
  frameHeightForRows,
  claimedHeight,
  columnsFor,
  effectiveHeight,
  frameWidthForColumns,
  minFrameHeight,
  minFrameWidth,
  NEW_FRAME_COLUMNS,
  overlaps,
  workspaceFrame,
  type Frame,
  type Rect,
} from '../../shared/canvasLayout';
import type { IpcHandleTarget } from '../ipc';
import { ProjectStore, ValidationError, type Project, type Workspace } from './projectStore';

// Minimum frame height with no tiles: one row (004 D20).
const MIN_HEIGHT_NO_TILES = minFrameHeight(0, 1);

// A saved directory that disappeared is reported, not refused: the user can still edit the project.
function isMissing(directory: string | null): boolean {
  return directory !== null && !fs.existsSync(directory);
}

export function toProjectDto(p: Project): ProjectDto {
  return { id: p.id, name: p.name, harnessProfileId: p.harnessProfileId, directory: p.directory, directoryMissing: isMissing(p.directory) };
}

export function toWorkspaceDto(w: Workspace): WorkspaceDto {
  return {
    id: w.id,
    projectId: w.projectId,
    name: w.name,
    harnessProfileId: w.harnessProfileId,
    directory: w.directory,
    x: w.x,
    y: w.y,
    width: w.width,
    height: w.height,
    directoryMissing: isMissing(w.directory),
  };
}

// Payloads cross the bridge untyped: wrong types fail here instead of being coerced into a saved value.
function asText(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new ValidationError(`${field} must be text.`);
  return value;
}

function asInput(value: unknown): ProjectInputDto {
  if (typeof value !== 'object' || value === null) throw new ValidationError('Invalid data.');
  const v = value as Record<string, unknown>;
  const directory = v.directory === null || v.directory === undefined ? null : asText(v.directory, 'Directory');
  return {
    name: asText(v.name, 'Name'),
    harnessProfileId: asText(v.harnessProfileId, 'Harness'),
    directory,
  };
}

function asId(value: unknown, what: string): string {
  if (typeof value !== 'string') throw new ValidationError(`Invalid ${what}.`);
  return value;
}

function asFiniteNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new ValidationError(`${field} must be a number.`);
  return value;
}

function asGeometry(value: unknown): FrameGeometryDto {
  if (typeof value !== 'object' || value === null) throw new ValidationError('Invalid frame geometry.');
  const v = value as Record<string, unknown>;
  return {
    x: asFiniteNumber(v.x, 'X'),
    y: asFiniteNumber(v.y, 'Y'),
    width: asFiniteNumber(v.width, 'Width'),
    height: asFiniteNumber(v.height, 'Height'),
  };
}

// Ids of the frames drawn collapsed; anything that is not a list of strings counts as none.
function asIdSet(value: unknown): ReadonlySet<string> {
  return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);
}

function asPlace(value: unknown): { x: number; y: number } {
  if (value === null || value === undefined) return { x: 0, y: 0 };
  if (typeof value !== 'object') throw new ValidationError('Invalid place.');
  const v = value as Record<string, unknown>;
  return { x: asFiniteNumber(v.x, 'X'), y: asFiniteNumber(v.y, 'Y') };
}

// Frames other than `self` as they occupy the layout: a collapsed frame its header, an expanded one its tiles. Only
// that visible part counts for overlap, placement and the drag preview.
function occupiedOthers(
  store: ProjectStore,
  projectId: string,
  self: string,
  tileCount: (workspaceId: string) => number,
  collapsed: ReadonlySet<string>,
): Array<Frame & { name: string }> {
  return store
    .listWorkspaces(projectId)
    .filter((w) => w.id !== self)
    .map((w) => ({ ...workspaceFrame(w, tileCount(w.id), collapsed.has(w.id)), name: w.name }));
}

function assertClear(others: ReadonlyArray<Frame & { name: string }>, name: string, rect: Rect): void {
  const clash = others.find((f) => overlaps(f, rect));
  if (clash) throw new ValidationError(`${name} cannot move there: overlaps ${clash.name}.`);
}

function assertSize(name: string, rect: Rect): void {
  if (rect.width < minFrameWidth() || rect.height < MIN_HEIGHT_NO_TILES) {
    throw new ValidationError(`${name} cannot be smaller than its content.`);
  }
}

// At start every project's stored frames close around their tiles.
export function hugStoredFrames(store: ProjectStore, tileCount: (workspaceId: string) => number, collapsedIds: (projectId: string) => unknown): void {
  for (const project of store.listProjects()) store.hugFrames(project.id, tileCount, asIdSet(collapsedIds(project.id)));
}

// `tileCount` is the number of session tiles in a workspace's frame. `collapsedIds` gives the ids of the frames drawn
// collapsed for a project (the canvas keeps them in the key/value store). The stored layout is fitted to both before it
// is read or checked.
export function registerProjectIpc(
  ipc: IpcHandleTarget,
  store: ProjectStore,
  tileCount: (workspaceId: string) => number,
  collapsedIds: (projectId: string) => unknown,
): void {
  const collapsedOf = (projectId: string): ReadonlySet<string> => asIdSet(collapsedIds(projectId));
  ipc.handle(IPC.projectList, () => store.listProjects().map(toProjectDto));
  ipc.handle(IPC.projectCreate, (_e, input) => toProjectDto(store.createProject(asInput(input))));
  ipc.handle(IPC.projectUpdate, (_e, id, input) => toProjectDto(store.updateProject(asId(id, 'project'), asInput(input))));
  ipc.handle(IPC.workspaceList, (_e, projectId) => {
    const pid = asId(projectId, 'project');
    return store.fitFrames(pid, tileCount, collapsedOf(pid)).map(toWorkspaceDto);
  });
  ipc.handle(IPC.workspaceCreate, (_e, projectId, input, place) => {
    const pid = asId(projectId, 'project');
    const data = asInput(input);
    const at = asPlace(place);
    const collapsed = collapsedOf(pid);
    store.fitFrames(pid, tileCount, collapsed);
    // New frames are NEW_FRAME_COLUMNS wide and one row high; check the layout before inserting anything.
    const rect = { x: at.x, y: at.y, width: frameWidthForColumns(NEW_FRAME_COLUMNS), height: frameHeightForRows(1) };
    assertSize(data.name, rect);
    assertClear(occupiedOthers(store, pid, '', tileCount, collapsed), data.name, rect);
    const created = store.createWorkspace(pid, { name: data.name, harnessProfileId: data.harnessProfileId, directory: data.directory }, at);
    return toWorkspaceDto(created);
  });
  ipc.handle(IPC.workspaceUpdate, (_e, id, input) => {
    const data = asInput(input);
    return toWorkspaceDto(store.updateWorkspace(asId(id, 'workspace'), { name: data.name, harnessProfileId: data.harnessProfileId, directory: data.directory }));
  });
  ipc.handle(IPC.workspaceSetGeometry, (_e, id, geometry) => {
    const wid = asId(id, 'workspace');
    const workspace = store.getWorkspace(wid);
    if (!workspace) throw new ValidationError('This workspace no longer exists.');
    const next = asGeometry(geometry);
    const pid = workspace.projectId;
    const collapsed = collapsedOf(pid);
    store.fitFrames(pid, tileCount, collapsed);
    const current = store.getWorkspace(wid) ?? workspace;
    const others = occupiedOthers(store, pid, wid, tileCount, collapsed);
    if (collapsed.has(wid)) {
      // A collapsed frame keeps its stored height; only its header takes room on the canvas.
      next.height = current.height;
      const header = { x: next.x, y: next.y, width: next.width, height: collapsedFrameHeight() };
      if (next.width < minFrameWidth()) throw new ValidationError(`${workspace.name} cannot be smaller than its content.`);
      assertClear(others, workspace.name, header);
    } else {
      const count = tileCount(wid);
      const columns = columnsFor(next.width);
      // A height that is valid for an empty frame still grows to the tiles; a smaller one is refused below.
      if (next.height >= MIN_HEIGHT_NO_TILES) next.height = effectiveHeight(next.height, count, columns);
      const claimed = { ...next, height: claimedHeight(next.height, minFrameHeight(count, columns), current.height) };
      assertSize(workspace.name, claimed);
      assertClear(others, workspace.name, claimed);
    }
    const saved = store.setGeometry(wid, next);
    store.fitFrames(pid, tileCount, collapsed);
    return toWorkspaceDto(saved);
  });
}
