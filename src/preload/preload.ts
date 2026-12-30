import type { SehAmbiguousEvent, SehTasksChangedEvent } from '../shared/sehTasks';
import type { ComparisonDto } from '../shared/changes';
import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { QuitChoice, QuitRequest } from '../shared/lifecycle';
import {
  IPC,
  type FilesChangedEvent,
  type FrameGeometryDto,
  type HarnessProfileInput,
  type JsonValue,
  type ProjectInputDto,
  type SehApi,
  type SessionAttachEvent,
  type ShellAttachEvent,
  type ShellScopeDto,
  type SessionStartDto,
  type SessionHookStatusDto,
  type AutoArchivedEvent,
  type SessionThumbnailEvent,
  type WorkspaceInputDto,
} from '../shared/api';

// Named functions only. The renderer never gets ipcRenderer itself.
const api: SehApi = {
  ping: () => ipcRenderer.invoke(IPC.ping),
  uiState: {
    get: (key: string, fallback?: JsonValue) => ipcRenderer.invoke(IPC.uiStateGet, key, fallback),
    set: (key: string, value: JsonValue) => ipcRenderer.invoke(IPC.uiStateSet, key, value),
  },
  settings: {
    get: (key: string, fallback?: JsonValue) => ipcRenderer.invoke(IPC.settingsGet, key, fallback),
    set: (key: string, value: JsonValue) => ipcRenderer.invoke(IPC.settingsSet, key, value),
  },
  harness: {
    list: () => ipcRenderer.invoke(IPC.harnessList),
    save: (input: HarnessProfileInput) => ipcRenderer.invoke(IPC.harnessSave, input),
    remove: (id: string, replacementId?: string) => ipcRenderer.invoke(IPC.harnessRemove, id, replacementId),
    restoreBuiltIns: () => ipcRenderer.invoke(IPC.harnessRestore),
    setDefault: (id: string) => ipcRenderer.invoke(IPC.harnessSetDefault, id),
    tmux: () => ipcRenderer.invoke(IPC.harnessTmux),
  },
  dialog: {
    pickDirectory: () => ipcRenderer.invoke(IPC.dialogPickDirectory),
  },
  clipboard: {
    writeText: (text: string) => ipcRenderer.invoke(IPC.clipboardWrite, text),
    readText: () => ipcRenderer.invoke(IPC.clipboardRead),
    readFilePaths: () => ipcRenderer.invoke(IPC.clipboardReadFiles),
  },
  shell: {
    openExternal: (url: string) => ipcRenderer.invoke(IPC.shellOpenExternal, url),
  },
  app: {
    accessibilityEnabled: () => ipcRenderer.invoke(IPC.appAccessibilityEnabled),
    keepAwakeState: () => ipcRenderer.invoke(IPC.appKeepAwakeState),
    quitChoice: (choice: QuitChoice) => ipcRenderer.invoke(IPC.appQuitChoice, choice),
    pendingQuit: () => ipcRenderer.invoke(IPC.appPendingQuit),
    onCloseHint: (listener: () => void) => {
      const wrapped = (): void => listener();
      ipcRenderer.on(IPC.appCloseHint, wrapped);
      return () => ipcRenderer.removeListener(IPC.appCloseHint, wrapped);
    },
    closeWindow: () => ipcRenderer.invoke(IPC.appCloseWindow),
    startupReport: () => ipcRenderer.invoke(IPC.appStartupReport),
    dismissStartupReport: () => ipcRenderer.invoke(IPC.appStartupReportDismiss),
    retryStartupReport: () => ipcRenderer.invoke(IPC.appStartupReportRetry),
    onStartupReportChanged: (listener: () => void) => {
      const wrapped = (): void => listener();
      ipcRenderer.on(IPC.appStartupReportChanged, wrapped);
      return () => ipcRenderer.removeListener(IPC.appStartupReportChanged, wrapped);
    },
    takeOpenRequest: () => ipcRenderer.invoke(IPC.appTakeOpenRequest),
    setMenuState: (state: unknown) => ipcRenderer.invoke(IPC.appMenuState, state),
    requestQuit: () => ipcRenderer.invoke(IPC.appQuit),
    onMenuCommand: (listener: (command: string) => void) => {
      const wrapped = (_e: unknown, command: string): void => listener(command);
      ipcRenderer.on(IPC.appMenuCommand, wrapped);
      return () => ipcRenderer.removeListener(IPC.appMenuCommand, wrapped);
    },
    onOpenRequest: (listener: () => void) => {
      const wrapped = (): void => listener();
      ipcRenderer.on(IPC.appOpenRequest, wrapped);
      return () => ipcRenderer.removeListener(IPC.appOpenRequest, wrapped);
    },
    onQuitRequest: (listener: (request: QuitRequest) => void) => {
      const wrapped = (_e: unknown, request: QuitRequest): void => listener(request);
      ipcRenderer.on(IPC.appQuitRequest, wrapped);
      return () => ipcRenderer.removeListener(IPC.appQuitRequest, wrapped);
    },
  },
  notifications: {
    state: () => ipcRenderer.invoke(IPC.notificationsState),
    onStateChanged: (listener: () => void) => {
      const wrapped = (): void => listener();
      ipcRenderer.on(IPC.notificationsStateChanged, wrapped);
      return () => ipcRenderer.removeListener(IPC.notificationsStateChanged, wrapped);
    },
    test: () => ipcRenderer.invoke(IPC.notificationsTest),
    openSystemSettings: () => ipcRenderer.invoke(IPC.notificationsOpenSystemSettings),
  },
  costs: {
    summary: (projectId: string) => ipcRenderer.invoke(IPC.usageSummary, projectId),
    breakdown: (projectId: string, includeArchived: boolean) =>
      ipcRenderer.invoke(IPC.usageBreakdown, projectId, includeArchived),
    onChanged: (listener: () => void) => {
      const wrapped = (): void => listener();
      ipcRenderer.on(IPC.usageChanged, wrapped);
      return () => ipcRenderer.removeListener(IPC.usageChanged, wrapped);
    },
  },
  prices: {
    overrides: () => ipcRenderer.invoke(IPC.usageOverrideList),
    unpriced: () => ipcRenderer.invoke(IPC.usageUnpricedList),
    save: (price: unknown) => ipcRenderer.invoke(IPC.usageOverrideSave, price),
    remove: (provider: string, model: string) => ipcRenderer.invoke(IPC.usageOverrideRemove, provider, model),
    shipped: (provider: string, model: string) => ipcRenderer.invoke(IPC.usageShipped, provider, model),
    shippedVersion: () => ipcRenderer.invoke(IPC.usageShippedVersion),
  },
  status: {
    summary: () => ipcRenderer.invoke(IPC.statusSummary),
    setVisibility: (sessionId: string | null, windowFocused: boolean) =>
      ipcRenderer.invoke(IPC.sessionsVisibility, { sessionId, windowFocused }),
  },
  changes: {
    status: (scope: ShellScopeDto, worktree?: string | null, comparison?: ComparisonDto) =>
      ipcRenderer.invoke(IPC.changesStatus, scope, worktree ?? null, comparison ?? null),
    counts: (scope) => ipcRenderer.invoke(IPC.changesCounts, scope),
    marks: (scope: ShellScopeDto, worktree?: string | null, comparison?: ComparisonDto) =>
      ipcRenderer.invoke(IPC.changesMarks, scope, worktree ?? null, comparison ?? null),
    diff: (scope: ShellScopeDto, path: string, origPath: string | null, untracked: boolean, worktree?: string | null, comparison?: ComparisonDto) =>
      ipcRenderer.invoke(IPC.changesDiff, scope, path, origPath, untracked, worktree ?? null, comparison ?? null),
    branches: (scope: ShellScopeDto, worktree?: string | null) => ipcRenderer.invoke(IPC.changesBranches, scope, worktree ?? null),
    commits: (scope: ShellScopeDto, base: string | null, worktree?: string | null) =>
      ipcRenderer.invoke(IPC.changesCommits, scope, base, worktree ?? null),
    commit: (scope: ShellScopeDto, message: string, worktree?: string | null) =>
      ipcRenderer.invoke(IPC.changesCommit, scope, message, worktree ?? null),
    push: (scope: ShellScopeDto, worktree?: string | null) => ipcRenderer.invoke(IPC.changesPush, scope, worktree ?? null),
    commitAndPush: (scope: ShellScopeDto, message: string, worktree?: string | null) =>
      ipcRenderer.invoke(IPC.changesCommitPush, scope, message, worktree ?? null),
  },
  worktrees: {
    list: (scope: ShellScopeDto) => ipcRenderer.invoke(IPC.worktreesList, scope),
  },
  tasks: {
    has: (scope) => ipcRenderer.invoke(IPC.sehTasksHas, scope),
    list: (scope) => ipcRenderer.invoke(IPC.sehTasksList, scope),
    context: (scope) => ipcRenderer.invoke(IPC.sehTasksContext, scope),
    readDoc: (scope, absolutePath) => ipcRenderer.invoke(IPC.sehTasksReadDoc, scope, absolutePath),
    readTitle: (scope, absolutePath) => ipcRenderer.invoke(IPC.sehTasksReadTitle, scope, absolutePath),
    writeTitle: (scope, absolutePath, from, to) => ipcRenderer.invoke(IPC.sehTasksWriteTitle, scope, absolutePath, from, to),
    watch: (scope) => ipcRenderer.invoke(IPC.sehTasksWatch, scope),
    trackerRefresh: (scope) => ipcRenderer.invoke(IPC.sehTrackerRefresh, scope),
    trackerClose: (scope) => ipcRenderer.invoke(IPC.sehTrackerClose, scope),
    trackerRead: (scope, taskKey) => ipcRenderer.invoke(IPC.sehTrackerRead, scope, taskKey),
    trackerAllow: (scope) => ipcRenderer.invoke(IPC.sehTrackerAllow, scope),
    trackerWithdraw: (scope) => ipcRenderer.invoke(IPC.sehTrackerWithdraw, scope),
    trackerShow: (scope, taskKey, label) => ipcRenderer.invoke(IPC.sehTrackerShow, scope, taskKey, label),
    trackerOpenKey: (scope, key, label) => ipcRenderer.invoke(IPC.sehTrackerOpenKey, scope, key, label),
    trackerRemoveKey: (scope, key) => ipcRenderer.invoke(IPC.sehTrackerRemoveKey, scope, key),
    trackerRestoreKey: (scope, key) => ipcRenderer.invoke(IPC.sehTrackerRestoreKey, scope, key),
    unwatch: (scope) => ipcRenderer.invoke(IPC.sehTasksUnwatch, scope),
    chooseProject: (scope, name) => ipcRenderer.invoke(IPC.sehTasksChooseProject, scope, name),
    watchCounts: (scope) => ipcRenderer.invoke(IPC.sehTasksWatchCounts, scope),
    unwatchCounts: (scope) => ipcRenderer.invoke(IPC.sehTasksUnwatchCounts, scope),
    viewing: (sessionId) => ipcRenderer.invoke(IPC.sehTasksViewing, sessionId),
    place: (scope) => ipcRenderer.invoke(IPC.sehTasksPlace, scope),
    onChanged: (listener) => {
      const wrapped = (_event: IpcRendererEvent, payload: SehTasksChangedEvent): void => listener(payload);
      ipcRenderer.on(IPC.sehTasksChanged, wrapped);
      return () => ipcRenderer.removeListener(IPC.sehTasksChanged, wrapped);
    },
    onAmbiguous: (listener) => {
      const wrapped = (_event: IpcRendererEvent, payload: SehAmbiguousEvent): void => listener(payload);
      ipcRenderer.on(IPC.sehTasksAmbiguous, wrapped);
      return () => ipcRenderer.removeListener(IPC.sehTasksAmbiguous, wrapped);
    },
  },
  artifacts: {
    tree: (scope) => ipcRenderer.invoke(IPC.artifactsTree, scope),
    read: (scope, ref) => ipcRenderer.invoke(IPC.artifactsRead, scope, ref),
    setContext: (scope, ref, on, version) => ipcRenderer.invoke(IPC.artifactsSetContext, scope, ref, on, version),
    contextState: (sessionId) => ipcRenderer.invoke(IPC.artifactsContextState, sessionId),
    exportNodes: (scope, refs) => ipcRenderer.invoke(IPC.artifactsExport, scope, refs),
    exportOwner: (owner) => ipcRenderer.invoke(IPC.artifactsExportOwner, owner),
    exportCounts: (owners) => ipcRenderer.invoke(IPC.artifactsExportCounts, owners),
    onChanged: (listener) => {
      const wrapped = (_event: IpcRendererEvent, payload: { projectId: string }): void => listener(payload);
      ipcRenderer.on(IPC.artifactsChanged, wrapped);
      return () => ipcRenderer.removeListener(IPC.artifactsChanged, wrapped);
    },
  },
  files: {
    list: (scope: ShellScopeDto, relPath: string, worktree?: string | null) =>
      ipcRenderer.invoke(IPC.filesList, scope, relPath, worktree ?? null),
    readPreview: (scope: ShellScopeDto, relPath: string, worktree?: string | null) =>
      ipcRenderer.invoke(IPC.filesReadPreview, scope, relPath, worktree ?? null),
    search: (scope: ShellScopeDto, query: string, worktree?: string | null) =>
      ipcRenderer.invoke(IPC.filesSearch, scope, query, worktree ?? null),
    relativeTo: (scope: ShellScopeDto, absolutePath: string, worktree?: string | null) =>
      ipcRenderer.invoke(IPC.filesRelativeTo, scope, absolutePath, worktree ?? null),
    watch: (scope: ShellScopeDto, relPath: string, worktree?: string | null) =>
      ipcRenderer.invoke(IPC.filesWatch, scope, relPath, worktree ?? null),
    unwatch: (scope: ShellScopeDto, relPath: string, worktree?: string | null) =>
      ipcRenderer.invoke(IPC.filesUnwatch, scope, relPath, worktree ?? null),
    pathForFile: (file: File) => webUtils.getPathForFile(file),
    onChanged: (listener: (event: FilesChangedEvent) => void) => {
      const wrapped = (_event: IpcRendererEvent, payload: FilesChangedEvent): void => listener(payload);
      ipcRenderer.on(IPC.filesChanged, wrapped);
      return () => ipcRenderer.removeListener(IPC.filesChanged, wrapped);
    },
  },
  openShells: {
    open: (scope: ShellScopeDto, cols: number, rows: number, directory?: string) =>
      ipcRenderer.invoke(IPC.shellsOpen, scope, cols, rows, directory),
    state: (scope: ShellScopeDto) => ipcRenderer.invoke(IPC.shellsState, scope),
    input: (key: string, data: string) => ipcRenderer.send(IPC.shellsInput, key, data),
    resize: (key: string, cols: number, rows: number) => ipcRenderer.send(IPC.shellsResize, key, cols, rows),
    close: (key: string) => ipcRenderer.invoke(IPC.shellsClose, key),
    end: (scope: ShellScopeDto) => ipcRenderer.invoke(IPC.shellsEnd, scope),
    onEvent: (listener: (event: ShellAttachEvent) => void) => {
      const wrapped = (_event: IpcRendererEvent, payload: ShellAttachEvent): void => listener(payload);
      ipcRenderer.on(IPC.shellsEvent, wrapped);
      return () => ipcRenderer.removeListener(IPC.shellsEvent, wrapped);
    },
  },
  sessions: {
    list: (workspaceId: string) => ipcRenderer.invoke(IPC.sessionList, workspaceId),
    search: (sessionId: string, query: string) => ipcRenderer.invoke(IPC.sessionSearch, sessionId, query),
    jump: (sessionId: string, line: number) => ipcRenderer.invoke(IPC.sessionJump, sessionId, line),
    setVisible: (sessionIds: string[]) => ipcRenderer.send(IPC.sessionVisible, sessionIds),
    thumbnails: (sessionIds: string[]) => ipcRenderer.invoke(IPC.sessionThumbnails, sessionIds),
    onThumbnail: (listener: (event: SessionThumbnailEvent) => void) => {
      const wrapped = (_event: IpcRendererEvent, payload: SessionThumbnailEvent): void => listener(payload);
      ipcRenderer.on(IPC.sessionThumbnail, wrapped);
      return () => ipcRenderer.removeListener(IPC.sessionThumbnail, wrapped);
    },
    onChanged: (listener: () => void) => {
      const wrapped = (): void => listener();
      ipcRenderer.on(IPC.sessionsChanged, wrapped);
      return () => ipcRenderer.removeListener(IPC.sessionsChanged, wrapped);
    },
    onAutoArchived: (listener: (event: AutoArchivedEvent) => void) => {
      const wrapped = (_event: IpcRendererEvent, payload: AutoArchivedEvent): void => listener(payload);
      ipcRenderer.on(IPC.sessionsAutoArchived, wrapped);
      return () => ipcRenderer.removeListener(IPC.sessionsAutoArchived, wrapped);
    },
    start: (input: SessionStartDto) => ipcRenderer.invoke(IPC.sessionStart, input),
    end: (sessionId: string) => ipcRenderer.invoke(IPC.sessionEnd, sessionId),
    resume: (sessionId: string, cols: number, rows: number) => ipcRenderer.invoke(IPC.sessionResume, sessionId, cols, rows),
    restart: (sessionId: string, cols: number, rows: number) => ipcRenderer.invoke(IPC.sessionRestart, sessionId, cols, rows),
    archive: (sessionId: string) => ipcRenderer.invoke(IPC.sessionArchive, sessionId),
    rename: (sessionId: string, name: string) => ipcRenderer.invoke(IPC.sessionRename, sessionId, name),
    insertCommand: (sessionId: string, text: string, wait: boolean) => ipcRenderer.invoke(IPC.sessionInsertCommand, sessionId, text, wait),
    insertedPathText: (sessionId: string, absolutePaths: string[]) => ipcRenderer.invoke(IPC.sessionInsertedPathText, sessionId, absolutePaths),
    promptPaths: (sessionId: string, absolutePaths: string[]) => ipcRenderer.invoke(IPC.sessionPromptPaths, sessionId, absolutePaths),
    sendNow: (sessionId: string) => ipcRenderer.invoke(IPC.sessionSendNow, sessionId),
    open: (sessionId: string, cols: number, rows: number) => ipcRenderer.invoke(IPC.sessionOpen, sessionId, cols, rows),
    input: (sessionId: string, data: string) => ipcRenderer.send(IPC.sessionInput, sessionId, data),
    resize: (sessionId: string, cols: number, rows: number) => ipcRenderer.send(IPC.sessionResize, sessionId, cols, rows),
    close: (sessionId: string) => ipcRenderer.invoke(IPC.sessionClose, sessionId),
    onEvent: (listener: (event: SessionAttachEvent) => void) => {
      const wrapped = (_event: IpcRendererEvent, payload: SessionAttachEvent): void => listener(payload);
      ipcRenderer.on(IPC.sessionEvent, wrapped);
      return () => ipcRenderer.removeListener(IPC.sessionEvent, wrapped);
    },
    hookStatuses: () => ipcRenderer.invoke(IPC.sessionStatusList),
    onHookStatus: (listener: (change: SessionHookStatusDto) => void) => {
      const wrapped = (_event: IpcRendererEvent, payload: SessionHookStatusDto): void => listener(payload);
      ipcRenderer.on(IPC.sessionStatus, wrapped);
      return () => ipcRenderer.removeListener(IPC.sessionStatus, wrapped);
    },
  },
  cursorHooks: {
    offer: (directory: string) => ipcRenderer.invoke(IPC.cursorHooksOffer, directory),
    apply: (directory: string) => ipcRenderer.invoke(IPC.cursorHooksApply, directory),
    decline: (directory: string) => ipcRenderer.invoke(IPC.cursorHooksDecline, directory),
    declined: (directory: string) => ipcRenderer.invoke(IPC.cursorHooksDeclined, directory),
    undecline: (directory: string) => ipcRenderer.invoke(IPC.cursorHooksUndecline, directory),
    offerRemoval: (directory: string) => ipcRenderer.invoke(IPC.cursorHooksOfferRemoval, directory),
    applyRemoval: (directory: string) => ipcRenderer.invoke(IPC.cursorHooksApplyRemoval, directory),
  },
  projects: {
    list: () => ipcRenderer.invoke(IPC.projectList),
    create: (input: ProjectInputDto) => ipcRenderer.invoke(IPC.projectCreate, input),
    update: (id: string, input: ProjectInputDto) => ipcRenderer.invoke(IPC.projectUpdate, id, input),
    listWorkspaces: (projectId: string) => ipcRenderer.invoke(IPC.workspaceList, projectId),
    archiveWorkspace: (workspaceId: string) => ipcRenderer.invoke(IPC.workspaceArchive, workspaceId),
    deleteCounts: (projectId: string) => ipcRenderer.invoke(IPC.projectDeleteCounts, projectId),
    deleteProject: (projectId: string, typedName: string) => ipcRenderer.invoke(IPC.projectDeleteHard, projectId, typedName),
    archiveList: (projectId: string) => ipcRenderer.invoke(IPC.projectArchiveList, projectId),
    archiveProject: (projectId: string) => ipcRenderer.invoke(IPC.projectArchive, projectId),
    archivedList: () => ipcRenderer.invoke(IPC.projectArchivedList),
    restoreProject: (projectId: string) => ipcRenderer.invoke(IPC.projectRestore, projectId),
    restoreWorkspace: (workspaceId: string) => ipcRenderer.invoke(IPC.workspaceRestore, workspaceId),
    workspaceDeleteCounts: (workspaceId: string) => ipcRenderer.invoke(IPC.workspaceDeleteCounts, workspaceId),
    deleteWorkspace: (workspaceId: string) => ipcRenderer.invoke(IPC.workspaceDeleteHard, workspaceId),
    storedOutput: (sessionId: string) => ipcRenderer.invoke(IPC.sessionStoredOutput, sessionId),
    restoreSession: (sessionId: string) => ipcRenderer.invoke(IPC.sessionRestore, sessionId),
    deleteSessionPermanently: (sessionId: string) => ipcRenderer.invoke(IPC.sessionDeleteHard, sessionId),
    createWorkspace: (projectId: string, input: WorkspaceInputDto, place: { x: number; y: number }) =>
      ipcRenderer.invoke(IPC.workspaceCreate, projectId, input, place),
    updateWorkspace: (id: string, input: WorkspaceInputDto) => ipcRenderer.invoke(IPC.workspaceUpdate, id, input),
    setGeometry: (id: string, geometry: FrameGeometryDto) => ipcRenderer.invoke(IPC.workspaceSetGeometry, id, geometry),
  },
};

contextBridge.exposeInMainWorld('seh', api);
