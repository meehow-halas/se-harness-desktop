import type { FileEntryDto } from '../../shared/api';

// What a Files or Changes view remembers between its mounts (062): expanded folders, the previewed file, expanded
// Changes files. Keyed by viewScopeKey (scope plus the chosen worktree, 061). Plain data only (paths and the entry the
// preview already holds); no file content or diff. Kept while the app runs, not across a restart. Module-level, so the
// memory outlives the pane, which the app mounts one at a time.
export interface FilesViewState {
  folders: readonly string[];
  preview: FileEntryDto | null;
}

const EMPTY_FILES: FilesViewState = { folders: [], preview: null };
const filesStore = new Map<string, FilesViewState>();
const changesStore = new Map<string, readonly string[]>();

export function filesViewState(key: string): FilesViewState {
  return filesStore.get(key) ?? EMPTY_FILES;
}

export function setFilesFolders(key: string, folders: readonly string[]): void {
  filesStore.set(key, { folders: [...folders], preview: filesViewState(key).preview });
}

export function setFilesPreview(key: string, preview: FileEntryDto | null): void {
  filesStore.set(key, { folders: filesViewState(key).folders, preview });
}

export function changesExpanded(key: string): readonly string[] {
  return changesStore.get(key) ?? [];
}

export function setChangesExpanded(key: string, paths: readonly string[]): void {
  changesStore.set(key, [...paths]);
}
