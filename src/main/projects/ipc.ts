import fs from 'node:fs';
import { IPC, type FrameGeometryDto, type ProjectDto, type ProjectInputDto, type WorkspaceDto, type WorkspaceInputDto } from '../../shared/api';
import {
  frameHeightForRows,
  claimedHeight,
  columnsFor,
  effectiveHeight,
  frameWidthForColumns,
  minFrameHeight,
  minFrameWidth,
  NEW_FRAME_COLUMNS,
  overlaps,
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

function asPlace(value: unknown): { x: number; y: number } {
  if (value === null || value === undefined) return { x: 0, y: 0 };
  if (typeof value !== 'object') throw new ValidationError('Invalid place.');
  const v = value as Record<string, unknown>;
  return { x: asFiniteNumber(v.x, 'X'), y: asFiniteNumber(v.y, 'Y') };
}

// Main enforces the layout rules too: minimum size, then no overlap with another frame of the same project.
// Returns the first frame it overlaps, or null when the geometry fits.
function checkFrame(store: ProjectStore, projectId: string, self: string, name: string, rect: Rect): { overlapName: string } | null {
  if (rect.width < minFrameWidth() || rect.height < MIN_HEIGHT_NO_TILES) {
    throw new ValidationError(`${name} cannot be smaller than its content.`);
  }
  const others: Array<Frame & { name: string }> = store
    .listWorkspaces(projectId)
    .filter((w) => w.id !== self)
    .map((w) => ({ id: w.id, name: w.name, x: w.x, y: w.y, width: w.width, height: w.height }));
  const clash = others.find((f) => overlaps(f, rect));
  return clash ? { overlapName: clash.name } : null;
}

function assertFits(store: ProjectStore, projectId: string, self: string, name: string, rect: Rect): void {
  const clash = checkFrame(store, projectId, self, name, rect);
  if (clash) throw new ValidationError(`${name} cannot move there: overlaps ${clash.overlapName}.`);
}

// `tileCount` is the number of session tiles in a workspace's frame. The stored layout is fitted to it before it is
// read or checked.
export function registerProjectIpc(ipc: IpcHandleTarget, store: ProjectStore, tileCount: (workspaceId: string) => number): void {
  ipc.handle(IPC.projectList, () => store.listProjects().map(toProjectDto));
  ipc.handle(IPC.projectCreate, (_e, input) => toProjectDto(store.createProject(asInput(input))));
  ipc.handle(IPC.projectUpdate, (_e, id, input) => toProjectDto(store.updateProject(asId(id, 'project'), asInput(input))));
  ipc.handle(IPC.workspaceList, (_e, projectId) => store.fitFrames(asId(projectId, 'project'), tileCount).map(toWorkspaceDto));
  ipc.handle(IPC.workspaceCreate, (_e, projectId, input, place) => {
    const pid = asId(projectId, 'project');
    const data = asInput(input);
    const at = asPlace(place);
    store.fitFrames(pid, tileCount);
    // New frames are NEW_FRAME_COLUMNS wide and one row high; check the layout before inserting anything.
    assertFits(store, pid, '', data.name, { x: at.x, y: at.y, width: frameWidthForColumns(NEW_FRAME_COLUMNS), height: frameHeightForRows(1) });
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
    store.fitFrames(workspace.projectId, tileCount);
    const current = store.getWorkspace(wid) ?? workspace;
    const count = tileCount(wid);
    const columns = columnsFor(next.width);
    // A height that is valid for an empty frame still grows to the tiles; a smaller one is refused below.
    if (next.height >= MIN_HEIGHT_NO_TILES) next.height = effectiveHeight(next.height, count, columns);
    const claimed = { ...next, height: claimedHeight(next.height, minFrameHeight(count, columns), current.height) };
    assertFits(store, workspace.projectId, wid, workspace.name, claimed);
    const saved = store.setGeometry(wid, next);
    store.fitFrames(workspace.projectId, tileCount);
    return toWorkspaceDto(saved);
  });
}
