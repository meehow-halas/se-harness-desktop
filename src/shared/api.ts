import type { BranchListDto, ChangeActionResultDto, ChangeDiffDto, ChangeMarksDto, ChangesSnapshotDto, CommitDto, ComparisonDto } from './changes';
import type { WorktreesSnapshotDto } from './worktrees';
import type { ArtifactsApi } from './artifacts';
import type { SehSkill, SehTasksApi } from './sehTasks';
import type { MenuStateDto } from './shortcuts';
// Shared between main, preload and renderer. Channel names and the bridge shape live here only.

import type { NotificationStateDto, OpenRequestDto, TestNotificationResultDto } from './notifications';
import type { KeepAwakeState, QuitChoice, QuitRequest, QuitResult, StartupReportDto } from './lifecycle';

export const IPC = {
  ping: 'app:ping',
  uiStateGet: 'ui-state:get',
  uiStateSet: 'ui-state:set',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  cursorHooksOffer: 'cursor-hooks:offer',
  cursorHooksApply: 'cursor-hooks:apply',
  cursorHooksOfferRemoval: 'cursor-hooks:offer-removal',
  cursorHooksApplyRemoval: 'cursor-hooks:apply-removal',
  cursorHooksDecline: 'cursor-hooks:decline',
  cursorHooksDeclined: 'cursor-hooks:declined',
  cursorHooksUndecline: 'cursor-hooks:undecline',
  harnessList: 'harness:list',
  harnessSave: 'harness:save',
  harnessRemove: 'harness:remove',
  harnessRestore: 'harness:restore',
  harnessSetDefault: 'harness:set-default',
  harnessTmux: 'harness:tmux',
  projectList: 'projects:list',
  projectCreate: 'projects:create',
  projectUpdate: 'projects:update',
  workspaceList: 'workspaces:list',
  workspaceCreate: 'workspaces:create',
  workspaceUpdate: 'workspaces:update',
  workspaceSetGeometry: 'workspaces:set-geometry',
  dialogPickDirectory: 'dialog:pick-directory',
  sessionOpen: 'sessions:open',
  sessionInput: 'sessions:input',
  sessionResize: 'sessions:resize',
  sessionClose: 'sessions:close',
  sessionEvent: 'sessions:event',
  shellsOpen: 'shells:open',
  shellsState: 'shells:state',
  shellsInput: 'shells:input',
  shellsResize: 'shells:resize',
  shellsClose: 'shells:close',
  shellsEnd: 'shells:end',
  shellsEvent: 'shells:event',
  filesList: 'files:list',
  filesWatch: 'files:watch',
  filesUnwatch: 'files:unwatch',
  filesReadPreview: 'files:readPreview',
  filesRelativeTo: 'files:relativeTo',
  filesSearch: 'files:search',
  filesChanged: 'files:changed',
  changesStatus: 'changes:status',
  changesDiff: 'changes:diff',
  changesMarks: 'changes:marks',
  changesCounts: 'changes:counts',
  changesBranches: 'changes:branches',
  changesCommits: 'changes:commits',
  changesCommit: 'changes:commit',
  changesPush: 'changes:push',
  changesCommitPush: 'changes:commit-push',
  worktreesList: 'worktrees:list',
  sessionStatus: 'sessions:status',
  sessionStatusList: 'sessions:status-list',
  sessionList: 'sessions:list',
  sessionStart: 'sessions:start',
  sessionEnd: 'sessions:end',
  sessionResume: 'sessions:resume',
  sessionRestart: 'sessions:restart',
  sessionArchive: 'sessions:archive',
  // Restore and permanent delete of one archived session (048).
  sessionRestore: 'sessions:restore',
  sessionDeleteHard: 'sessions:delete-hard',
  workspaceArchive: 'workspaces:archive',
  projectDeleteCounts: 'projects:delete-counts',
  projectDeleteHard: 'projects:delete-hard',
  projectArchiveList: 'projects:archive-list',
  // Archive and restore of projects and workspaces (019).
  projectArchive: 'projects:archive',
  projectRestore: 'projects:restore',
  workspaceRestore: 'workspaces:restore',
  // Permanent delete of an archived workspace (028): counts, then the delete.
  workspaceDeleteCounts: 'workspaces:delete-counts',
  workspaceDeleteHard: 'workspaces:delete-hard',
  projectArchivedList: 'projects:archived-list',
  sessionStoredOutput: 'sessions:stored-output',
  sessionRename: 'sessions:rename',
  sessionInsertCommand: 'sessions:insertCommand',
  sessionInsertedPathText: 'sessions:inserted-path-text',
  sessionPromptPaths: 'sessions:prompt-paths',
  sessionSendNow: 'sessions:send-now',
  sessionVisible: 'sessions:visible',
  sessionThumbnails: 'sessions:thumbnails',
  sessionThumbnail: 'sessions:thumbnail',
  sessionsChanged: 'sessions:changed',
  // Sessions archived automatically to make room for a new one (045).
  sessionsAutoArchived: 'sessions:auto-archived',
  // Status summary per workspace and project, with unread marks (011). Read on demand.
  statusSummary: 'status:summary',
  // Price overrides (013 Q5, Q7): list, save and reprice, remove.
  usageOverrideList: 'usage:override:list',
  usageOverrideSave: 'usage:override:save',
  usageOverrideRemove: 'usage:override:remove',
  usageUnpricedList: 'usage:unpriced:list',
  usageShipped: 'usage:shipped',
  usageShippedVersion: 'usage:shipped:version',
  // Cost reads for the cost UX (015): project summary, project details breakdown, and the change push.
  usageSummary: 'usage:summary',
  usageBreakdown: 'usage:breakdown',
  usageChanged: 'usage:changed',
  // The artifact tree of a project changed (074); the payload is { projectId }.
  artifactsChanged: 'artifacts:changed',
  // The Artifacts pane (075): the visible tree, one file's content, the context flag.
  artifactsTree: 'artifacts:tree',
  artifactsRead: 'artifacts:read',
  artifactsSetContext: 'artifacts:setContext',
  artifactsContextState: 'artifacts:contextState',
  // 078: user-only export through the native save dialog.
  artifactsExport: 'artifacts:export',
  artifactsExportOwner: 'artifacts:exportOwner',
  artifactsExportCounts: 'artifacts:exportCounts',
  // The seh Tasks pane (099), read-only; `sehTasksChanged` carries { scopeKey }.
  sehTasksHas: 'seh-tasks:has',
  sehTasksList: 'seh-tasks:list',
  sehTasksContext: 'seh-tasks:context',
  sehTasksReadDoc: 'seh-tasks:readDoc',
  // The one write of the Tasks pane (128): the title of a listed spec or backlog item.
  sehTasksReadTitle: 'seh-tasks:readTitle',
  sehTasksWriteTitle: 'seh-tasks:writeTitle',
  sehTasksWatch: 'seh-tasks:watch',
  sehTasksChooseProject: 'seh-tasks:chooseProject',
  sehTasksWatchCounts: 'seh-tasks:watchCounts',
  sehTasksUnwatchCounts: 'seh-tasks:unwatchCounts',
  sehTasksViewing: 'seh-tasks:viewing',
  sehTasksPlace: 'seh-tasks:place',
  sehTasksUnwatch: 'seh-tasks:unwatch',
  sehTasksChanged: 'seh-tasks:changed',
  // A prompt named a key that several seh projects hold (112).
  sehTasksAmbiguous: 'seh-tasks:ambiguous',
  // Tracker reads of the Tasks pane (101).
  sehTrackerRefresh: 'seh-tracker:refresh',
  sehTrackerClose: 'seh-tracker:close',
  sehTrackerRead: 'seh-tracker:read',
  sehTrackerAllow: 'seh-tracker:allow',
  sehTrackerWithdraw: 'seh-tracker:withdraw',
  sehTrackerShow: 'seh-tracker:show',
  sehTrackerOpenKey: 'seh-tracker:openKey',
  sehTrackerRemoveKey: 'seh-tracker:removeKey',
  sehTrackerRestoreKey: 'seh-tracker:restoreKey',
  // The session open in the viewport and window focus, reported by the window (011 Visible rule).
  sessionsVisibility: 'sessions:visibility',
  clipboardWrite: 'clipboard:write',
  clipboardRead: 'clipboard:read',
  clipboardReadFiles: 'clipboard:read-files',
  sessionSearch: 'sessions:search',
  sessionJump: 'sessions:jump',
  appAccessibilityEnabled: 'app:accessibility-enabled',
  appKeepAwakeState: 'app:keep-awake-state',
  appQuitRequest: 'app:quit-request',
  appQuitChoice: 'app:quit-choice',
  appPendingQuit: 'app:pending-quit',
  appCloseHint: 'app:close-hint',
  appCloseWindow: 'app:close-window',
  appStartupReport: 'app:startup-report',
  appStartupReportDismiss: 'app:startup-report-dismiss',
  appStartupReportRetry: 'app:startup-report-retry',
  appStartupReportChanged: 'app:startup-report-changed',
  // A clicked notification or tray item (012): main says something waits, the window takes it.
  appOpenRequest: 'app:open-request',
  appTakeOpenRequest: 'app:take-open-request',
  // A macOS menu item (018): main sends the command; the window runs the same action as the shortcut.
  appMenuCommand: 'app:menu-command',
  appMenuState: 'app:menu-state',
  appQuit: 'app:quit',
  notificationsState: 'notifications:state',
  notificationsStateChanged: 'notifications:state-changed',
  notificationsTest: 'notifications:test',
  notificationsOpenSystemSettings: 'notifications:open-system-settings',
  shellOpenExternal: 'shell:open-external',
} as const;

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface KeyValueApi {
  get(key: string, fallback?: JsonValue): Promise<JsonValue | undefined>;
  set(key: string, value: JsonValue): Promise<void>;
}

// Cursor status tracking consent (010 D1–D6): the diff preview of `<directory>/.cursor/hooks.json`.
export type CursorHooksOfferDto =
  | { kind: 'unchanged' | 'declined' }
  | { kind: 'error'; path: string; reason: string; line: number | null }
  | {
      kind: 'plan';
      path: string;
      created: boolean;
      lines: Array<{ mark: '+' | '-' | ' '; text: string }>;
      truncated: boolean;
      totalLines: number;
      changedEvents: string[];
    };

export type CursorHooksApplyDto = { ok: true } | { ok: false; message: string };

export interface CursorHooksApi {
  offer(directory: string): Promise<CursorHooksOfferDto>;
  apply(directory: string): Promise<CursorHooksApplyDto>;
  decline(directory: string): Promise<void>;
  // 010 D5: Status off for a folder the user declined; "Set up…" in the Edit dialogs clears the decline.
  declined(directory: string): Promise<boolean>;
  undecline(directory: string): Promise<void>;
  // Removal of the app's entries at project delete (014 step 5): the diff to show, then the removal.
  offerRemoval(directory: string): Promise<CursorRemovalOfferDto>;
  applyRemoval(directory: string): Promise<{ ok: true } | { ok: false; message: string }>;
}

export type CursorRemovalOfferDto =
  | { kind: 'none' }
  | { kind: 'plan'; path: string; diff: Array<{ mark: '+' | '-' | ' '; text: string }>; truncated: boolean; totalLines: number }
  | { kind: 'error'; path: string; reason: string; line: number | null };

// Status summary (011): aggregates per workspace and project, from the main process (same shape as StatusSummary).
export interface StatusAggregateDto {
  top: string | null;
  counts: { needsInput: number; error: number; unread: number; working: number; idle: number; unknown: number; exited: number };
  attention: number;
  summary: string;
}

export interface StatusSummaryDto {
  workspaces: Record<string, StatusAggregateDto>;
  projects: Record<string, StatusAggregateDto>;
  unread: string[];
}

export interface StatusApi {
  summary(): Promise<StatusSummaryDto>;
  // The session open in the viewport (null for none) and whether the app window has focus (011 Visible rule).
  setVisibility(sessionId: string | null, windowFocused: boolean): Promise<void>;
}

// Price overrides and unpriced models (013 Q5, Q7; Settings > Prices).
// A user price. A null price is not set: that token type uses the shipped price, or stays unpriced (013, 015 D13).
export interface PriceOverrideDto {
  provider: string;
  model: string;
  input: number | null;
  cacheWrite5m: number | null;
  cacheWrite1h: number | null;
  cacheRead: number | null;
  output: number | null;
}

export interface UnpricedPairDto {
  provider: string;
  model: string;
  records: number;
}

// The shipped (built-in) base-tier price of one model, read-only (015 D13). Null when the table has no such model.
export interface ShippedPriceDto {
  version: string;
  price: { input: number | null; cacheWrite5m: number | null; cacheWrite1h: number | null; cacheRead: number | null; output: number | null } | null;
}

export interface PricesApi {
  overrides(): Promise<PriceOverrideDto[]>;
  unpriced(): Promise<UnpricedPairDto[]>;
  // Stores the price and reprices the unpriced records of that model; returns how many were repriced.
  save(price: PriceOverrideDto): Promise<{ repriced: number }>;
  remove(provider: string, model: string): Promise<void>;
  shipped(provider: string, model: string): Promise<ShippedPriceDto>;
  shippedVersion(): Promise<string>;
}

// Cost (015). The numbers come from the 013 aggregates; `costUsd` sums priced records only.
export interface CostAggregateDto {
  records: number;
  tokens: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite5m: number;
    cacheWrite1h: number;
    cacheWriteUnknown: number;
  };
  costUsd: number;
  logRecords: number;
  estimateRecords: number;
  unpricedRecords: number;
  unpricedTokens: number;
  costReportedByHarness: boolean;
  unpricedModels: UnpricedPairDto[];
}

export interface CostSummaryDto {
  workspaces: Record<string, CostAggregateDto>;
  project: CostAggregateDto;
  sessions: Record<string, CostAggregateDto>;
}

export interface CostBreakdownRowDto {
  kind: 'workspace' | 'session';
  id: string;
  name: string;
  workspaceId: string;
  archived: boolean;
  aggregate: CostAggregateDto;
}

export interface CostBreakdownDto {
  rows: CostBreakdownRowDto[];
  total: CostAggregateDto;
}

export interface CostsApi {
  summary(projectId: string): Promise<CostSummaryDto>;
  breakdown(projectId: string, includeArchived: boolean): Promise<CostBreakdownDto>;
  // Fired at most once a second while costs change (main throttles it).
  onChanged(listener: () => void): () => void;
}

export interface SehApi {
  ping(): Promise<string>;
  costs: CostsApi;
  uiState: KeyValueApi;
  settings: KeyValueApi;
  harness: HarnessApi;
  projects: ProjectsApi;
  cursorHooks: CursorHooksApi;
  dialog: DialogApi;
  sessions: SessionsApi;
  status: StatusApi;
  prices: PricesApi;
  clipboard: ClipboardApi;
  app: AppApi;
  notifications: NotificationsApi;
  shell: ShellApi;
  openShells: OpenShellsApi;
  files: FilesApi;
  artifacts: ArtifactsApi;
  tasks: SehTasksApi;
  changes: ChangesApi;
  worktrees: WorktreesApi;
}

// In-app shell (029): the scope whose shell this is. The shell key the renderer uses is `<kind>:<id>`.
export type ShellScopeKind = 'session' | 'workspace' | 'project';
export interface ShellScopeDto {
  kind: ShellScopeKind;
  id: string;
  // A worktree of the session's repository (061): the shell runs there and is a shell of its own. Absolute path, or null/absent.
  worktree?: string | null;
  // The seh project the view shows (113), by its registry name. Absent in an ordinary project.
  project?: string;
}
export type ShellStateDto = 'absent' | 'running' | 'exited';
export interface ShellStartDto {
  key: string;
  reused: boolean;
  cwd: string;
}
export type ShellAttachEvent =
  | { kind: 'data'; key: string; data: string }
  | { kind: 'exit'; key: string; exitCode: number };

export interface OpenShellsApi {
  // `directory` (046): absolute path for a new shell's cwd; ignored when the scope's shell is already running.
  open(scope: ShellScopeDto, cols: number, rows: number, directory?: string): Promise<ShellStartDto>;
  state(scope: ShellScopeDto): Promise<ShellStateDto | null>;
  input(key: string, data: string): void;
  resize(key: string, cols: number, rows: number): void;
  close(key: string): Promise<void>;
  end(scope: ShellScopeDto): Promise<void>;
  onEvent(listener: (event: ShellAttachEvent) => void): () => void;
}

// Read-only directory listing for the Files pane (031). relPath is relative to the scope's root; '' is the root.
export type FileEntryKindDto = 'file' | 'directory' | 'symlink';
export interface FileEntryDto {
  name: string;
  path: string;
  absolutePath: string;
  kind: FileEntryKindDto;
  ignored: boolean;
}
// The Files search (120): the matches and the folders on the way to them.
export interface FileSearchDto {
  entries: (FileEntryDto & { matched: boolean })[];
  // Only the first matches are listed.
  truncated: boolean;
}
// A folder changed on disk while it is expanded (031: non-recursive watch of expanded folders only).
export interface FilesChangedEvent {
  scopeKey: string;
  path: string;
}
// The previewer's content (032). Text is UTF-8; an image is a data URL built in the main process; a file with no
// preview carries metadata only (binary or over the size limit) and never its bytes.
export type FilePreviewDto =
  | { kind: 'text'; text: string; size: number; mtimeMs: number }
  | { kind: 'image'; mime: string; dataUrl: string; size: number; mtimeMs: number }
  | { kind: 'none'; reason: 'binary' | 'too-large'; size: number; mtimeMs: number; limit: number };
export interface FilesApi {
  // worktree (061): an absolute worktree path of the scope's repository, or null for the scope's root; validated in main.
  list(scope: ShellScopeDto, relPath: string, worktree?: string | null): Promise<FileEntryDto[]>;
  readPreview(scope: ShellScopeDto, relPath: string, worktree?: string | null): Promise<FilePreviewDto>;
  // 120: names (paths, for a query with `/`) anywhere under the root. A newer search of the same view makes an older one
  // answer with nothing.
  search(scope: ShellScopeDto, query: string, worktree?: string | null): Promise<FileSearchDto>;
  // 054: the path of an absolute file under the scope's root, relative to it; null when the file lies outside the root.
  // The absolute path must already be resolved (no symbolic link on the way): Changes passes its git top-level path.
  relativeTo(scope: ShellScopeDto, absolutePath: string, worktree?: string | null): Promise<string | null>;
  watch(scope: ShellScopeDto, relPath: string, worktree?: string | null): Promise<void>;
  unwatch(scope: ShellScopeDto, relPath: string, worktree?: string | null): Promise<void>;
  onChanged(listener: (event: FilesChangedEvent) => void): () => void;
  // The absolute path of a File dropped from the OS (041). A sandboxed renderer cannot read it, so the preload resolves it.
  pathForFile(file: File): string;
}

// The Changes pane (050): git changed files of the session's repository. Git runs in the main process only.
export interface ChangesApi {
  // No comparison: the uncommitted changes.
  status(scope: ShellScopeDto, worktree?: string | null, comparison?: ComparisonDto): Promise<ChangesSnapshotDto>;
  // The changed files of the comparison for the Files tree (106); null when there is nothing to mark.
  marks(scope: ShellScopeDto, worktree?: string | null, comparison?: ComparisonDto): Promise<ChangeMarksDto | null>;
  // Uncommitted files in the starting place of each seh project (113); null where it cannot be read.
  counts(scope: ShellScopeDto): Promise<Record<string, number | null>>;
  diff(scope: ShellScopeDto, path: string, origPath: string | null, untracked: boolean, worktree?: string | null, comparison?: ComparisonDto): Promise<ChangeDiffDto>;
  // The branches a comparison can use as its base (104).
  branches(scope: ShellScopeDto, worktree?: string | null): Promise<BranchListDto>;
  // The commits in HEAD that the base lacks, newest first; null: the default base.
  commits(scope: ShellScopeDto, base: string | null, worktree?: string | null): Promise<CommitDto[]>;
  commit(scope: ShellScopeDto, message: string, worktree?: string | null): Promise<ChangeActionResultDto>;
  push(scope: ShellScopeDto, worktree?: string | null): Promise<ChangeActionResultDto>;
  commitAndPush(scope: ShellScopeDto, message: string, worktree?: string | null): Promise<ChangeActionResultDto>;
}

// The Worktrees pane (051): the git worktrees of the session's repository, read-only. Git runs in the main process only.
export interface WorktreesApi {
  list(scope: ShellScopeDto): Promise<WorktreesSnapshotDto>;
}

// Opens a link in the system browser. Only http and https links are opened (006 D9, Cmd/Ctrl+click in the terminal).
export interface ShellApi {
  openExternal(url: string): Promise<void>;
}

// Whether the OS reports assistive technology (006 D11). The terminal's screen reader mode follows it.
export interface AppApi {
  accessibilityEnabled(): Promise<boolean>;
  // The keep-awake assertion state (007), for the status line under the Settings checkbox.
  keepAwakeState(): Promise<KeepAwakeState>;
  // The Quit dialog (007): the main process asks when sessions are live; the choice comes back here.
  quitChoice(choice: QuitChoice): Promise<QuitResult>;
  onQuitRequest(listener: (request: QuitRequest) => void): () => void;
  // A quit asked for while there was no window; read once by the window opened for it.
  pendingQuit(): Promise<QuitRequest | null>;
  // The first window close is held back until the one-time dialog is answered (007).
  onCloseHint(listener: () => void): () => void;
  closeWindow(): Promise<void>;
  // Background sessions after an app start (007).
  startupReport(): Promise<StartupReportDto>;
  dismissStartupReport(): Promise<void>;
  retryStartupReport(): Promise<void>;
  onStartupReportChanged(listener: () => void): () => void;
  // A clicked notification or tray item (012). Taking it clears it.
  onOpenRequest(listener: () => void): () => void;
  takeOpenRequest(): Promise<OpenRequestDto | null>;
  // Menu commands (018), see shared/shortcuts.ts menuCommandFor.
  onMenuCommand(listener: (command: string) => void): () => void;
  setMenuState(state: MenuStateDto): Promise<void>;
  // Quit SE Harness through the existing quit flow (007).
  requestQuit(): Promise<void>;
}

// Settings > Notifications (012).
export interface NotificationsApi {
  state(): Promise<NotificationStateDto>;
  onStateChanged(listener: () => void): () => void;
  test(): Promise<TestNotificationResultDto>;
  openSystemSettings(): Promise<void>;
}

// The system clipboard, for the terminal only (006 D9, D16): OSC 52 and Cmd/Ctrl+C copy, Cmd/Ctrl+V paste.
export interface ClipboardApi {
  writeText(text: string): Promise<void>;
  readText(): Promise<string>;
  // Absolute paths of files copied in a file manager (041); [] when the clipboard holds no file.
  readFilePaths(): Promise<string[]>;
}

// Open view (006): one attached session at a time. Output and exit come back as events.
export type SessionAttachEvent =
  | { kind: 'data'; sessionId: string; data: string }
  | { kind: 'exit'; sessionId: string; exitCode: number };

// Session as the renderer sees it (006). No tmux names, no kill flags: those stay in main.
export type SessionStatusDto = 'running' | 'exited' | 'killed' | 'lost';

// Orchestration facts of a session (016 D1, D2): its orchestrator (name known even after it ended), its live children,
// and the wake events waiting for it.
export interface OrchestrationViewDto {
  orchestratorId: string | null;
  orchestratorName: string | null;
  orchestratorEnded: boolean;
  liveChildren: number;
  pendingEvents: number;
}

export interface SessionDto {
  id: string;
  // The session's own directory (029 shells use it); null: the workspace's, else the project's.
  directory?: string | null;
  workspaceId: string;
  harnessProfileId: string;
  name: string;
  status: SessionStatusDto;
  exitCode: number | null;
  createdAt: string;
  endedAt: string | null;
  // 036: ended, not archived, with a stored coding-agent id: Resume can restart it.
  resumable?: boolean;
  // 087: running, not archived, with a stored coding-agent id: Restart harness is offered.
  restartable?: boolean;
  orchestration?: OrchestrationViewDto;
}

export interface SessionStartDto {
  workspaceId: string;
  // Empty or missing: the generated default name ("<harness> <n>", 005).
  name?: string | null;
  // Empty or missing: the workspace's harness.
  harnessProfileId?: string | null;
  // Empty or missing: the workspace's directory (or the project's).
  directory?: string | null;
  // Opened from a seh task's action (100): the session is named after the task and counted as one of its sessions.
  // `project`: the seh project of the task in a seh directory (112).
  task?: { skill: SehSkill; key: string; project?: string };
  // Opened from a parked item (116): the session is named after it and linked to it.
  item?: { path: string; project?: string };
  cols: number;
  rows: number;
}

// A refreshed thumbnail for one session: the screen text as `capture-pane -e -p` returned it (ANSI kept).
export interface SessionThumbnailEvent {
  sessionId: string;
  text: string;
}

// History search (006 D17): at most this many matches are returned; the total still counts all of them.
export const HISTORY_RESULT_CAP = 200;

// Restart harness (087): why a restart is refused for a session that ended by itself. The window matches this text.
export const SESSION_NOT_RUNNING = 'This session is no longer running.';

// History search (006 D17): one line per match, split around the matched text for bold rendering.
export interface HistoryMatchDto {
  line: number;
  before: string;
  match: string;
  after: string;
}

export interface HistorySearchDto {
  total: number;
  matches: HistoryMatchDto[];
}

// Sessions archived automatically in a workspace when a new session exceeded its limit (045).
export interface AutoArchivedEvent {
  projectId: string;
  workspaceName: string;
  count: number;
  limit: number;
}

export interface SessionsApi {
  // Sent when a session ended or was lost in main; the window reloads its session lists (006 D2).
  onChanged(listener: () => void): () => void;
  // Sent after sessions were archived to make room for a new one (045).
  onAutoArchived(listener: (event: AutoArchivedEvent) => void): () => void;
  list(workspaceId: string): Promise<SessionDto[]>;
  search(sessionId: string, query: string): Promise<HistorySearchDto>;
  jump(sessionId: string, line: number): Promise<void>;
  // Tiles on screen. Only live sessions among them are refreshed; the app refreshes nothing else.
  setVisible(sessionIds: string[]): void;
  // Last thumbnail per session (live or stored), null when there is none.
  thumbnails(sessionIds: string[]): Promise<Record<string, string | null>>;
  onThumbnail(listener: (event: SessionThumbnailEvent) => void): () => void;
  start(input: SessionStartDto): Promise<SessionDto>;
  end(sessionId: string): Promise<SessionDto>;
  // Restarts an ended session on its stored coding-agent conversation, in the same row (036). Rejects with the reason.
  resume(sessionId: string, cols: number, rows: number): Promise<SessionDto>;
  // Stops the harness and starts it again on the stored conversation (087). Rejects with the reason; the session is
  // still running when the stop failed and `killed` when the new start failed.
  restart(sessionId: string, cols: number, rows: number): Promise<SessionDto>;
  // Soft delete (014): stores the scrollback, ends the process, removes the tmux session. Not restorable.
  archive(sessionId: string): Promise<void>;
  rename(sessionId: string, name: string): Promise<SessionDto>;
  // Puts a command into the harness input as one bracketed paste, never with Enter (100). `wait`: for a session that is
  // still starting, only once its harness is ready for input. False: not inserted (no bracketed paste, not ready in time,
  // or the session ended).
  insertCommand(sessionId: string, text: string, wait: boolean): Promise<boolean>;
  // The text to insert into the harness input for these absolute paths (105): `@` references for Claude Code and omp, based
  // on the directory the harness works in now; shell-quoted paths for other harnesses. Inserts nothing itself.
  insertedPathText(sessionId: string, absolutePaths: string[]): Promise<string>;
  // Each path as the session's harness can open it (109): relative inside its directory, else absolute.
  promptPaths(sessionId: string, absolutePaths: string[]): Promise<string[]>;
  // Pastes the orchestrator's queued wake events now (016 D6). Rejects with the reason when the pane refuses.
  sendNow(sessionId: string): Promise<void>;
  open(sessionId: string, cols: number, rows: number): Promise<void>;
  input(sessionId: string, data: string): void;
  resize(sessionId: string, cols: number, rows: number): void;
  close(sessionId: string): Promise<void>;
  // Returns the unsubscribe function.
  onEvent(listener: (event: SessionAttachEvent) => void): () => void;
  // A session's status changed (009). Returns the unsubscribe function.
  onHookStatus(listener: (change: SessionHookStatusDto) => void): () => void;
  // The statuses held now: a window that mounts later missed their changes.
  hookStatuses(): Promise<SessionHookStatusDto[]>;
}

// Hook-driven session status as the window receives it (009). `status` is one of the status strings in src/main/status/adapters.ts.
export interface SessionHookStatusDto {
  sessionId: string;
  status: string;
  at: number;
  annotation: string | null;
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
  // The profile a new project starts with (exactly one profile has it).
  isDefault: boolean;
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
  setDefault(id: string): Promise<void>;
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
  // Soft delete (014): the workspace and its sessions move to the archive.
  archiveWorkspace(workspaceId: string): Promise<void>;
  // Hard delete (014): counts for the confirmation, then the delete with the typed name.
  deleteCounts(projectId: string): Promise<ProjectDeleteCountsDto>;
  deleteProject(projectId: string, typedName: string): Promise<ProjectDeleteResultDto>;
  // Permanent delete of an archived workspace (028): counts for the confirmation, then the delete.
  workspaceDeleteCounts(workspaceId: string): Promise<WorkspaceDeleteCountsDto>;
  deleteWorkspace(workspaceId: string): Promise<WorkspaceDeleteCountsDto>;
  archiveList(projectId: string): Promise<ArchiveListGroupDto[]>;
  storedOutput(sessionId: string): Promise<StoredOutputDto | null>;
  // Restore and permanent delete of one archived session (048). Restore clears the archive mark; delete removes rows.
  restoreSession(sessionId: string): Promise<{ status: 'restored' | 'not-archived' }>;
  deleteSessionPermanently(sessionId: string): Promise<{ output: number; turns: number; usage: number }>;
  // Archive and restore (019). Archive stops running sessions first; restore never starts a process.
  archiveProject(projectId: string): Promise<ProjectArchiveResultDto>;
  archivedList(): Promise<ArchivedProjectDto[]>;
  restoreProject(projectId: string): Promise<RestoreResultDto>;
  restoreWorkspace(workspaceId: string): Promise<RestoreResultDto>;
}

// Permanent delete of an archived workspace (028): its sessions and archived sessions (the counts removed).
export interface WorkspaceDeleteCountsDto {
  sessions: number;
  archived: number;
}

// Archived projects list (019): newest archive first. Counts are those archived together with the project.
export interface ArchivedProjectDto {
  id: string;
  name: string;
  archivedAt: string;
  workspaces: number;
  sessions: number;
}

export interface ProjectArchiveResultDto {
  workspaces: number;
  sessions: number;
}

// Restore outcome (019): the counts restored and the workspaces placed elsewhere, or not archived any more.
export type RestoreResultDto =
  | { status: 'restored'; workspaces: number; sessions: number; moved: string[] }
  | { status: 'not-archived' };

// Archive list of a project (014): archived workspaces and sessions, and ended sessions not yet archived.
export interface ArchiveListSessionDto {
  id: string;
  name: string;
  harnessName: string;
  status: 'running' | 'exited' | 'killed' | 'lost';
  exitCode: number | null;
  archived: boolean;
  deletedAt: string | null;
  endedAt: string | null;
}

export interface ArchiveListGroupDto {
  workspaceId: string;
  workspaceName: string;
  workspaceArchived: boolean;
  workspaceDeletedAt: string | null;
  sessions: ArchiveListSessionDto[];
}

// Stored scrollback of an ended or archived session (014), read-only; null when none was stored.
export interface StoredOutputDto {
  body: string;
  truncated: boolean;
  capturedAt: string;
}

export interface ProjectDeleteCountsDto {
  workspaces: number;
  sessions: number;
  archived: number;
  running: number;
}

// The result of the hard delete: what was removed, and the folders whose .cursor/hooks.json may hold app entries (taken
// before the rows were removed, step 1 of the flow).
export interface ProjectDeleteResultDto extends ProjectDeleteCountsDto {
  cursorDirectories: string[];
}
