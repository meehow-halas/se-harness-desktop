import type { FilePreviewDto, ShellScopeDto } from './api';

// The seh Tasks pane (099, 100). The main process reads the project's config and task files; no project file is written.

// The seh skills a task's actions run (100).
export const SEH_SKILLS = ['runit', 'doit', 'checkit'] as const;
export type SehSkill = (typeof SEH_SKILLS)[number];

export function isSehSkill(value: unknown): value is SehSkill {
  return SEH_SKILLS.some((skill) => skill === value);
}

export type SehDocKind = 'spec' | 'prompt' | 'log' | 'tests';
export type SehTrackerName = 'Jira' | 'Azure DevOps';

export interface SehDocDto {
  // `tracker`: the text is kept only in the tracker item. `missing`: no file and no tracker store.
  state: 'file' | 'missing' | 'tracker';
  // With `file`: relative to the view's directory when under it, else absolute. null otherwise.
  path: string | null;
  absolutePath: string | null;
}

export type SehStatusDto =
  // `group` indexes the snapshot's groups.
  | { kind: 'group'; group: number; raw: string }
  | { kind: 'unknown'; raw: string }
  | { kind: 'none' }
  | { kind: 'tracker' }
  | { kind: 'unreadable' };

export interface SehTaskDto {
  key: string;
  // null: no readable local title.
  title: string | null;
  status: SehStatusDto;
  archived: boolean;
  // The task's own seh worktree, when its files come from there.
  worktree: { branch: string } | null;
  // The bound tracker item. `url` is null when the config gives none.
  tracker: { key: string; name: SehTrackerName; url: string | null } | null;
  docs: Record<SehDocKind, SehDocDto>;
  // seh's own gates, mirrored so an action can be disabled with its reason (100); seh still enforces them.
  // The spec has `ui: true`, the Designer is enabled and there is no UX/UI decisions section.
  needsDesign: boolean;
  // The `depends` entries whose status is readable and not done.
  unmetDepends: string[];
}

export type SehSnapshotDto =
  | { state: 'none' }
  | {
      state: 'ok';
      // The directory of the config.
      root: string;
      // `seh.generatedPrefix`: the prefix of the skill names.
      prefix: string;
      // The configured status strings in step order; empty when the config is unreadable (flat list).
      groups: string[];
      // Active and archived tasks, newest key first.
      tasks: SehTaskDto[];
      configError: string | null;
      // Task folders that exist but cannot be read.
      folderErrors: { path: string; reason: string }[];
      // True when no active task folder could be read.
      unreadable: boolean;
    };

export interface SehTasksChangedEvent {
  scopeKey: string;
}

// An open session that worked on a task (100).
export interface SehTaskSessionDto {
  taskKey: string;
  id: string;
  name: string;
  workspaceId: string;
  workspaceName: string;
  projectId: string;
}

// What the task actions need beside the files (100).
export interface SehTaskContextDto {
  sessions: SehTaskSessionDto[];
  // Project view: its workspaces that belong to the same seh project. Workspace view: the workspace. Session view: none.
  workspaces: { id: string; name: string }[];
}

export interface SehTasksApi {
  // Whether the scope's directory belongs to a seh project.
  has(scope: ShellScopeDto): Promise<boolean>;
  list(scope: ShellScopeDto): Promise<SehSnapshotDto>;
  context(scope: ShellScopeDto): Promise<SehTaskContextDto>;
  readDoc(scope: ShellScopeDto, absolutePath: string): Promise<FilePreviewDto>;
  watch(scope: ShellScopeDto): Promise<void>;
  unwatch(scope: ShellScopeDto): Promise<void>;
  onChanged(listener: (event: SehTasksChangedEvent) => void): () => void;
}
