import type { FilePreviewDto, ShellScopeDto } from './api';

// The seh Tasks pane (099, 100). The main process reads the project's config and task files; no project file is written.

// The seh skills a task's actions run (100); `planit` is "Plan it" of an unready task (127).
export const SEH_SKILLS = ['runit', 'doit', 'checkit', 'planit'] as const;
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
  // `tracker`: the name is the tracker item's and matches no step (101).
  | { kind: 'unknown'; raw: string; tracker?: boolean }
  | { kind: 'none' }
  // Kept in the tracker and not read (101).
  | { kind: 'tracker'; reading: boolean }
  | { kind: 'unreadable' };

// A parked file of a `docs/backlog/` folder (115). It is not a task.
export interface SehItemDto {
  fileName: string;
  // Relative to the view's directory when under it, else absolute.
  path: string;
  absolutePath: string;
  title: string;
  // '' without one.
  type: string;
  // The `date` as written; null without a valid one.
  date: string | null;
  tags: string[];
  // In a seh directory: from its own backlog, listed with every project.
  shared: boolean;
  // The file with its links resolved: what the sessions of the item are linked to (116).
  realPath: string;
  // The file cannot be read (116).
  unreadable?: boolean;
  // In a seh directory: not in the project's task directory, so seh commits no spec with its path (116).
  outsideTaskDir?: boolean;
}

// Days (`YYYY-MM-DD`) from the rows of the task's log file (125); null without one. `finished`: only for a task that is
// done or archived.
export interface SehTaskDates {
  created: string | null;
  modified: string | null;
  finished: string | null;
}

export interface SehTaskDto {
  key: string;
  // null: no readable local title.
  title: string | null;
  status: SehStatusDto;
  archived: boolean;
  // The task's own seh worktree, when its files come from there.
  // `dir`: the project inside it, `checkout`: its top directory; both only without seh (109).
  worktree: { branch: string; dir?: string; checkout?: string } | null;
  // The bound tracker item. `url` is null when the config gives none.
  tracker: SehTaskTrackerDto | null;
  // Opened by its tracker key, with no local file (101).
  byKey: boolean;
  docs: Record<SehDocKind, SehDocDto>;
  dates: SehTaskDates;
  // The front matter block of the local stub of a spec the tracker keeps, when it names `depends` or `relates` (121).
  stub?: string;
  // seh's own gates, mirrored so an action can be disabled with its reason (100); seh still enforces them.
  // The spec has `ui: true`, the Designer is enabled and there is no UX/UI decisions section.
  needsDesign: boolean;
  // The `depends` entries whose status is readable and not done.
  unmetDepends: string[];
  // Those whose status cannot be read: they disable nothing and are named (101).
  unreadDepends: string[];
  // Those whose status is the tracker's: they are read beside the task (101).
  trackerDepends: string[];
  // In a seh directory (114): those whose status is the tracker's of another project, and of them those that are not
  // checked because reading from its address is not allowed.
  crossDepends?: { project: string; key: string }[];
  blockedDepends?: { name: string; project: string; tracker: SehTrackerName }[];
  // Done ones whose pull request may not be merged, by a local sign (112); only in a seh directory.
  unmergedDepends?: string[];
  // The texts of the open changes of a built task (107); empty: none. The actions, the mark and the list come from it.
  changes: string[];
  // Set when the log of such a task was not read, so a change may be open (107).
  logUnread: 'file' | 'tracker' | null;
}

// What the tracker's item holds (101). A part is null when it was not read.
export interface SehTrackerContentDto {
  summary: string;
  status: string;
  spec: string | null;
  prompt: string | null;
  log: string | null;
}

export interface SehTrackerReadDto {
  reading: boolean;
  // When `content` was read.
  readAt: string | null;
  failure: SehTrackerFailure | null;
  content: SehTrackerContentDto | null;
}

export interface SehTaskTrackerDto {
  key: string;
  name: SehTrackerName;
  url: string | null;
  // Which parts and the status the tracker stores (`agents.tracker.write`).
  writes: { spec: boolean; prompt: boolean; log: boolean; status: boolean };
  // Reads the app makes by itself: only what the tracker stores.
  read: SehTrackerReadDto;
  // Reads the user asked for ("Update from <tracker>", "Open <KEY>"): every part.
  item: SehTrackerReadDto;
}

export interface SehTrackerDto {
  name: SehTrackerName;
  consent: 'allowed' | 'needed' | 'changed';
  // For the consent banner: `.seh/scripts/jira get`, and where it runs.
  command: string;
  directory: string;
  // A spec, prompt, log or status action is on.
  always: boolean;
  // `.seh/scripts` relative to the view's directory.
  scripts: string;
  // The source of the key form.
  keyPattern: string;
  // A seh directory (114): the host of the tracker address (with the organisation for Azure DevOps), and the registry
  // names of the projects the consent covers, absent with one registered project.
  seh?: { server: string; covered?: string[] };
}

export type SehOpenKeyResult = { ok: true; taskKey: string } | { ok: false; failure: SehTrackerFailure };

// What the selector says of a project (111): its tasks of the step closest to done, under the project's status name.
export interface SehCountDto {
  n: number;
  status: string;
}

// Why seh refuses a registered directory: missing, inside a repository that is not the seh directory's, or with a
// `.git` git cannot use (123).
export type SehDirectoryWhy = 'missing' | 'outside' | 'unreadable';
export interface SehDirectoryErrorDto {
  // From the seh directory, with a slash at the end.
  path: string;
  why: SehDirectoryWhy;
  // `outside`: the repository around it (from the seh directory when in it). `unreadable`: git's reason, or ''.
  detail: string;
}

// The seh directory a view is in, and the project whose tasks the snapshot holds (111).
export interface SehViewDto {
  // The seh directory.
  dir: string;
  // The registry's projects in registry order.
  // `noRepo`: the project has no git repository of its own (123).
  projects: { name: string; count: SehCountDto | null; noRepo?: boolean }[];
  // The shown project; null with an empty or unusable registry.
  project: string | null;
  // Its task directory, from the seh directory.
  taskDir: string;
  // Its repository (112): absolute, and from the seh directory.
  projectDir: string;
  projectPath: string;
  // The registry has `artifacts`.
  artifacts?: boolean;
  // With `artifacts`: `.seh/` and the project's file are there and the shared file is not (112).
  sharedMissing?: boolean;
  registry: { kind: 'empty' | 'invalid'; reason: string; setup: string | null } | null;
  // What is wrong with the config of the shown project; files from the seh directory.
  configErrors: { file: string; reason: string }[];
  // Every registered directory that cannot be used, from the seh directory.
  directoryErrors: SehDirectoryErrorDto[];
  // Set when the shown project has no git repository (123). `path`: from the seh directory, with a slash;
  // `rootRepo`: the seh directory has one; `setup`: the setup command, when its prefix is known.
  noRepo?: { path: string; rootRepo: boolean; baseBranchSet: boolean; setup: string | null };
  // Git cannot be run and seh refuses because of it (123).
  gitMissing?: boolean;
}

// Whether a project has a repository; 'problem' while its directory cannot be used.
export type SehRepoState = 'git' | 'none' | 'problem';

// Where a view of a seh directory lies (113), for Changes, Files and Worktrees.
export interface SehPlaceDto {
  // The view's directory belongs to the repository of the seh directory.
  ownRepo: boolean;
  // By project name: whether Files shows the view's own directory for it, not the project's directory.
  filesOwn: Record<string, boolean>;
  // By project name: the project's directory with links resolved (Files does not follow links).
  dirs: Record<string, string>;
  // The view's own directory, resolved (124).
  own?: string;
  // The nearest registered project that holds `own`; null when none does (124).
  nearest?: string | null;
  // By project name, and for the seh directory itself (124).
  repos?: Record<string, SehRepoState>;
  rootRepo?: boolean;
}

// The ui_state record of a view's chosen seh project (111); `scopeKey` is `<kind>:<id>`.
export function sehProjectKey(scopeKey: string): string {
  return `seh.project.${scopeKey}`;
}

// A project without seh (109): the actions insert a plain prompt. `not-installed`: a config and no `.seh/`;
// `not-set-up`: `.seh/` and no config; `absent`: neither. `setup`: the setup command, when its prefix is known.
export interface SehPlain {
  reason: 'not-installed' | 'not-set-up' | 'absent';
  setup: string | null;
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
      // The parked items (115), newest first; absent without any.
      items?: SehItemDto[];
      configError: string | null;
      // Task folders that exist but cannot be read.
      folderErrors: { path: string; reason: string }[];
      // null without a configured tracker (101).
      tracker: SehTrackerDto | null;
      // The project's seh may not behave as the app shows (107): a newer major version, or `null` for an unknown one.
      sehSkew: { version: string | null } | null;
      // True when no active task folder could be read.
      unreadable: boolean;
      // Set only when seh is not present (109).
      plain?: SehPlain;
      // Set only in a seh directory (111).
      seh?: SehViewDto;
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
  // Without seh (109): the checkout the session's directory belongs to, and its place in the sidebar.
  checkout?: string;
  rank?: number;
}

// An open session that plans a parked item (116). `item`: the item's `realPath`.
export type SehItemSessionDto = Omit<SehTaskSessionDto, 'taskKey' | 'checkout' | 'rank'> & { item: string };

// What the task actions need beside the files (100).
export interface SehTaskContextDto {
  sessions: SehTaskSessionDto[];
  // Project view: its workspaces that belong to the same seh project. Workspace view: the workspace. Session view: none.
  // `checkout`, without seh only (109): where a new session would work.
  // `projectId`: in a session view of a seh directory (112), the sidebar project of the workspace.
  workspaces: { id: string; name: string; checkout?: string; projectId?: string }[];
  // The open sessions of the listed parked items (116).
  itemSessions?: SehItemSessionDto[];
  // Session view without seh: the checkout of the session that gets the prompt.
  own?: string;
  // Session view in a seh directory (112): the session was not started in it, and the task it last named.
  // `confinedTo` (114): set when the harness works in a repository from which the seh scripts answer for one project
  // only, or for none (null); absent: for every project.
  seh?: { elsewhere: boolean; named: { project: string; key: string } | null; confinedTo?: string | null };
}

// A prompt of a session named keys that several projects of its seh directory hold (112).
export interface SehAmbiguousEvent {
  sessionName: string;
  keys: { key: string; projects: string[] }[];
}

export interface SehTasksApi {
  // Whether the scope's directory belongs to a seh project.
  has(scope: ShellScopeDto): Promise<boolean>;
  list(scope: ShellScopeDto): Promise<SehSnapshotDto>;
  context(scope: ShellScopeDto): Promise<SehTaskContextDto>;
  readDoc(scope: ShellScopeDto, absolutePath: string): Promise<FilePreviewDto>;
  // The title of a listed spec or backlog item (128), and writing it; `from` is what was read.
  readTitle(scope: ShellScopeDto, absolutePath: string): Promise<SehTitleReadResult>;
  writeTitle(scope: ShellScopeDto, absolutePath: string, from: string, to: string): Promise<SehTitleWriteResult>;
  watch(scope: ShellScopeDto): Promise<void>;
  unwatch(scope: ShellScopeDto): Promise<void>;
  // The seh project shown by a view in a seh directory (111).
  chooseProject(scope: ShellScopeDto, name: string): Promise<void>;
  // The Tasks tab is open: the counts of all projects follow the files.
  watchCounts(scope: ShellScopeDto): Promise<void>;
  unwatchCounts(scope: ShellScopeDto): Promise<void>;
  // The session on screen: a new session in the same seh directory starts with its project.
  viewing(sessionId: string | null): Promise<void>;
  // null: the view belongs to no seh directory.
  place(scope: ShellScopeDto): Promise<SehPlaceDto | null>;
  onChanged(listener: (event: SehTasksChangedEvent) => void): () => void;
  onAmbiguous(listener: (event: SehAmbiguousEvent) => void): () => void;
  // Tracker reads (101). The panel opened or "Refresh tasks": what needs the tracker is read in the background.
  trackerRefresh(scope: ShellScopeDto): Promise<void>;
  // The panel closed: calls not started are dropped.
  trackerClose(scope: ShellScopeDto): Promise<void>;
  // A task was opened: it goes first.
  trackerRead(scope: ShellScopeDto, taskKey: string): Promise<void>;
  trackerAllow(scope: ShellScopeDto): Promise<void>;
  trackerWithdraw(scope: ShellScopeDto): Promise<void>;
  // `label`: the clicked control's text, passed on as the user's request.
  trackerShow(scope: ShellScopeDto, taskKey: string, label: string): Promise<void>;
  trackerOpenKey(scope: ShellScopeDto, key: string, label: string): Promise<SehOpenKeyResult>;
  trackerRemoveKey(scope: ShellScopeDto, key: string): Promise<void>;
  trackerRestoreKey(scope: ShellScopeDto, key: string): Promise<void>;
}

// Why a tracker read failed (101). `line`: the script's own line, else the exit or system error code. `program`: the missing program.
export type SehTrackerFailureKind = 'consent' | 'credentials' | 'network' | 'script-missing' | 'refused' | 'program' | 'not-found' | 'timeout' | 'other';
export interface SehTrackerFailure {
  kind: SehTrackerFailureKind;
  line: string | null;
  program: string | null;
}

// Changing a title from the preview (128).
export type SehTitleRefusal = 'empty' | 'front-matter-open' | 'multi-line' | 'not-text' | 'too-large' | 'link' | 'not-listed';

// `title` is the file's own `title`, '' without one: never a fallback.
export type SehTitleReadResult = { ok: true; title: string } | { ok: false; refusal: SehTitleRefusal };

export type SehTitleWriteResult =
  | { status: 'written' | 'unchanged' }
  // The file's title is no longer the one the edit started from.
  | { status: 'stale'; title: string }
  | { status: 'refused'; refusal: SehTitleRefusal };
