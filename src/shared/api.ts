// Shared between main, preload and renderer. Channel names and the bridge shape live here only.

export const IPC = {
  ping: 'app:ping',
  uiStateGet: 'ui-state:get',
  uiStateSet: 'ui-state:set',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  harnessList: 'harness:list',
  harnessSave: 'harness:save',
  harnessRemove: 'harness:remove',
  harnessRestore: 'harness:restore',
  harnessTmux: 'harness:tmux',
  projectList: 'projects:list',
  projectCreate: 'projects:create',
  projectUpdate: 'projects:update',
  workspaceList: 'workspaces:list',
  workspaceCreate: 'workspaces:create',
  workspaceUpdate: 'workspaces:update',
  workspaceSetGeometry: 'workspaces:set-geometry',
  dialogPickDirectory: 'dialog:pick-directory',
} as const;

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface KeyValueApi {
  get(key: string, fallback?: JsonValue): Promise<JsonValue | undefined>;
  set(key: string, value: JsonValue): Promise<void>;
}

export interface SehApi {
  ping(): Promise<string>;
  uiState: KeyValueApi;
  settings: KeyValueApi;
  harness: HarnessApi;
  projects: ProjectsApi;
  dialog: DialogApi;
}

export interface DialogApi {
  pickDirectory(): Promise<string | null>;
}

// Harness profiles (003). Plain data across the bridge; the renderer never sees main-process objects.
export type HarnessBuiltIn = 'omp' | 'claude-code' | 'cursor-agent';

export interface HarnessStatusDto {
  level: 'ready' | 'warning' | 'unavailable';
  reason?: string;
}

export interface HarnessProfileDto {
  id: string;
  name: string;
  builtIn: HarnessBuiltIn | null;
  command: string;
  args: string[];
  env: Record<string, string>;
  icon: string;
  defaultModel: string | null;
  modelTemplate: string;
  promptTemplate: string;
  usageAdapter: string;
  provider: string | null;
  resolvedPath: string | null;
  detectedVersion: string | null;
  status: HarnessStatusDto;
}

export interface HarnessProfileInput {
  id?: string;
  name: string;
  builtIn: HarnessBuiltIn | null;
  command: string;
  args: string[];
  env: Record<string, string>;
  icon: string;
  defaultModel: string | null;
  modelTemplate: string;
  promptTemplate: string;
  usageAdapter: string;
  provider: string | null;
}

export type TmuxStatusDto = { allowed: true; version: string } | { allowed: false; reason: string; command: string };

export interface HarnessApi {
  list(): Promise<HarnessProfileDto[]>;
  save(input: HarnessProfileInput): Promise<HarnessProfileDto>;
  remove(id: string, replacementId?: string): Promise<void>;
  restoreBuiltIns(): Promise<HarnessProfileDto[]>;
  tmux(): Promise<TmuxStatusDto>;
}

// Projects and workspaces (004). Plain data; the renderer never sees main-process objects.
export interface ProjectDto {
  id: string;
  name: string;
  harnessProfileId: string;
  directory: string | null;
  // True when a saved directory no longer exists on disk (the node shows a warning; editing still works).
  directoryMissing: boolean;
}

export interface ProjectInputDto {
  name: string;
  harnessProfileId: string;
  directory: string | null;
}

export interface WorkspaceDto {
  id: string;
  projectId: string;
  name: string;
  harnessProfileId: string;
  directory: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  directoryMissing: boolean;
}

// Same fields as a project; a workspace input is only named apart for readability at call sites.
export type WorkspaceInputDto = ProjectInputDto;

export interface FrameGeometryDto {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProjectsApi {
  list(): Promise<ProjectDto[]>;
  create(input: ProjectInputDto): Promise<ProjectDto>;
  update(id: string, input: ProjectInputDto): Promise<ProjectDto>;
  listWorkspaces(projectId: string): Promise<WorkspaceDto[]>;
  createWorkspace(projectId: string, input: WorkspaceInputDto, place: { x: number; y: number }): Promise<WorkspaceDto>;
  updateWorkspace(id: string, input: WorkspaceInputDto): Promise<WorkspaceDto>;
  setGeometry(id: string, geometry: FrameGeometryDto): Promise<WorkspaceDto>;
}
