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

// The Artifacts tree (same memory as Files): expanded folder refs and the previewed artifact ref, keyed by scope.
export interface ArtifactsViewState {
  folders: readonly string[];
  preview: string | null;
}

const EMPTY_ARTIFACTS: ArtifactsViewState = { folders: [], preview: null };
const artifactsStore = new Map<string, ArtifactsViewState>();

export function artifactsViewState(key: string): ArtifactsViewState {
  return artifactsStore.get(key) ?? EMPTY_ARTIFACTS;
}

export function setArtifactsFolders(key: string, folders: readonly string[]): void {
  artifactsStore.set(key, { folders: [...folders], preview: artifactsViewState(key).preview });
}

export function setArtifactsPreview(key: string, preview: string | null): void {
  artifactsStore.set(key, { folders: artifactsViewState(key).folders, preview });
}

// A new session in the same directory starts with the source's expansion, not its previews (091). Both keys are a
// session's own-directory view (`session:<id>`). The setters copy the arrays, so the two views stay independent.
export function copyExpansion(fromKey: string, toKey: string): void {
  // In a seh directory each project has views of its own (113).
  for (const store of [filesStore, changesStore] as Map<string, unknown>[]) {
    for (const [key, value] of [...store]) if (key.startsWith(`${fromKey}\u0000p:`)) store.set(toKey + key.slice(fromKey.length), structuredClone(value));
  }
  setFilesFolders(toKey, filesViewState(fromKey).folders);
  setArtifactsFolders(toKey, artifactsViewState(fromKey).folders);
  setChangesExpanded(toKey, changesExpanded(fromKey));
}

// The search text above a list (120), per view, kept while the app runs.
const searches = new Map<string, string>();

export function listSearchText(key: string): string {
  return searches.get(key) ?? '';
}

export function setListSearchText(key: string, text: string): void {
  searches.set(key, text);
}
