import type { FilePreviewDto, ShellScopeDto } from './api';

// The read-only seh Tasks pane (099). The main process reads the project's config and task files; nothing is written.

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
}

export type SehSnapshotDto =
  | { state: 'none' }
  | {
      state: 'ok';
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

export interface SehTasksApi {
  // Whether the scope's directory belongs to a seh project.
  has(scope: ShellScopeDto): Promise<boolean>;
  list(scope: ShellScopeDto): Promise<SehSnapshotDto>;
  readDoc(scope: ShellScopeDto, absolutePath: string): Promise<FilePreviewDto>;
  watch(scope: ShellScopeDto): Promise<void>;
  unwatch(scope: ShellScopeDto): Promise<void>;
  onChanged(listener: (event: SehTasksChangedEvent) => void): () => void;
}
