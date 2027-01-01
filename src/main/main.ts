import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, nativeTheme, Notification, Tray, powerMonitor, powerSaveBlocker, screen, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { openDatabase, type Db } from './db/database';
import { KeyValueStore } from './db/keyValueStore';
import { runMigrations } from './db/migrate';
import * as pty from 'node-pty';
import { getSessionEnv, importLoginShellEnv } from './env';
import { registerIpc } from './ipc';
import { KeepAwake } from './lifecycle/keepAwake';
import { endAllSessions, quitPlan, staysRunningWithoutWindow } from './lifecycle/quit';
import { CLOSE_HINT_SHOWN_KEY, holdsClose } from './lifecycle/closeHint';
import { StartupReport } from './lifecycle/startupReport';
import { watchSystemQuit } from './lifecycle/systemQuit';
import { keepWindowState, readWindowState, windowBounds } from './lifecycle/windowState';
import { KEEP_AWAKE_KEY, type QuitRequest, type QuitResult } from '../shared/lifecycle';
import { TILES_PER_ROW_KEY, clampTilesPerRow } from '../shared/canvasLayout';
import { registerHarnessIpc } from './harness/ipc';
import { ProfileStore } from './harness/profiles';
import { createProbe, loadTestedCursorVersions } from './harness/probe';
import { HarnessService } from './harness/service';
import { registerDirectoryPicker } from './projects/directoryPicker';
import { hugStoredFrames, registerProjectIpc } from './projects/ipc';
import { ProjectStore } from './projects/projectStore';
import { EventLog } from './sessions/eventLog';
import { electronClipboardPort, registerClipboardIpc } from './clipboard';
import { AttachManager } from './sessions/attach';
import { ThumbnailService, ThumbnailStore } from './sessions/thumbnails';
import { registerSessionIpc } from './sessions/ipc';
import { HarnessDirectories, reportedDirectory } from './sessions/harnessDirectory';
import { registerInsertedPathsIpc } from './sessions/insertedPaths';
import { CommandInserter } from './sessions/insertCommand';
import { ShellService } from './shells/shellService';
import { registerShellIpc, shellKey } from './shells/ipc';
import { registerFilesIpc } from './files/ipc';
import { registerSehTasksIpc } from './seh/ipc';
import { SehChoices } from './seh/sehChoice';
import { locatePlace } from './seh/sehRegistry';
import { TrackerSettings } from './seh/trackerConsent';
import { TrackerRunner } from './seh/trackerRunner';
import { TrackerService } from './seh/trackerService';
import { registerChangesIpc } from './changes/ipc';
import { forgetSessionUiState } from './sessions/sessionUiState';
import { registerWorktreesIpc } from './worktrees/ipc';
import { promptFromPayload } from './sessions/sessionName';
import { SessionTasks, SessionTaskStore } from './seh/sessionTasks';
import { registerArchiveIpc, registerSessionRestoreIpc, registerStoredOutputIpc } from './sessions/archiveIpc';
import { archiveSession } from './sessions/archiveFlow';
import {
  SESSION_LIMIT_GLOBAL_KEY,
  effectiveSessionLimit,
  projectSessionLimitKey,
  workspaceSessionLimitKey,
} from '../shared/sessionLimit';
import { registerProjectArchiveIpc } from './projects/archiveProjectIpc';
import { sidebarSessionIds } from './projects/sidebarSessions';
import { SessionOutputStore } from './sessions/outputStore';
import { SessionService } from './sessions/sessionService';
import { IPC, type AutoArchivedEvent } from '../shared/api';
import { SessionStore, type Session } from './sessions/sessionStore';
import { type EventDelivery, StatusRouter } from './status/router';
import { SqliteTokenStore } from './status/tokenStore';
import { startStatusServer, stopStatusServer } from './status/server';
import { Shutdown } from './lifecycle/shutdown';
import { claudeStatuslinePath, sehdBinDir, sehdHookPath } from './status/paths';
import { ClaudeTurnTracker } from './usage/claudeTurns';
import { OmpTurnEstimator } from './usage/ompEstimate';
import { registerOverridesIpc } from './usage/overridesIpc';
import { parseOverrides, tableWithOverrides } from './usage/overrides';
import type { PriceTable } from './usage/pricing';

const OVERRIDES_KEY = 'pricing.overrides';
import { readUserStatuslineCommand } from './usage/userStatusline';
import { SessionStatusStore } from './status/store';
import { publishToWindow } from './status/publish';
import { StatusSummary } from './status/summary';
import { registerSummaryIpc } from './status/summaryIpc';
import { UsageStore } from './usage/usageStore';
import { registerCostIpc, throttleTrailing } from './usage/costIpc';
import { recordCursorStop, type RecorderSession } from './usage/recorder';
import { loadNewestPriceTable } from './usage/priceFile';

// ui_state key for the unread session ids (011): they survive restarts.
const UNREAD_KEY = 'status.unread';
import { StatusMonitor } from './status/monitor';
import { CURSOR_HOOK_EVENTS, CURSOR_HOOK_HARNESS } from './status/cursorHooks';
import { parseCursorAdapterConfig } from './status/cursorWindow';
import { cursorDeclined, registerCursorHooksIpc } from './status/cursorHooksIpc';
import { hookHarnessName } from './status/adapters';
import { AgentLinks } from './orchestration/agentLinks';
import { ARTIFACT_COMMANDS, ArtifactCommands } from './artifacts/commands';
import { ArtifactStore } from './artifacts/store';
import { registerArtifactsIpc } from './artifacts/ipc';
import { startContextArgs } from './artifacts/contextTracker';
import { MAX_CHILDREN_KEY, OrchestrationCommands, clampMaxChildren } from './orchestration/commands';
import { TurnStore, claudeLastReply, ompLastReply } from './orchestration/turns';
import { type InputClassifier, WakeEngine, inputLineEmpty, parseInputClassifier, pasteInto, visiblePaneText } from './orchestration/wake';
import { orchestrationResumed } from './orchestration/resumed';
import { offerCursorHooks } from './status/cursorHooksFile';
import { parseClaudeAdapterConfig } from './status/adapterConfig';
import { AppTheme } from './appTheme';
import { THEME_COLOURS, THEME_KEY, tmuxScrollbarStyle, tmuxWindowStyle } from '../shared/theme';
import { CLAUDE_TOOL_ACTIVITY_KEY, TOOL_ACTIVITY_KEY, parseToolActivity } from '../shared/toolActivity';
import { CLAUDE_HOOK_EVENTS, OMP_HOOK_EVENTS, harnessHookArgs, ompHookModulePath } from './status/harnessArgs';
import { ompConfigOverlayArgs } from './status/ompOverlay';
import { TmuxServer } from './sessions/tmuxServer';
import { combineSmoke, runPtySmoke, runSqliteSmoke, SMOKE_MARKER } from './packagingSmoke';
import Database from 'better-sqlite3';
import { ensureSingleInstance } from './singleInstance';
import { NOTIFY_KEYS, type OpenRequestDto } from '../shared/notifications';
import { NotificationDelivery } from './notify/delivery';
import { Notifier } from './notify/notifier';
import { openRequestFor } from './notify/openRequest';
import { openNotificationSettings } from './notify/systemSettings';
import { GLYPH_SCALE } from './notify/trayIcons';
import { createAttentionUi, TitleFallback } from './notify/attentionUi';
import { installAppMenu, setMenuState } from './appMenu';
import { isMenuStateDto } from '../shared/shortcuts';
import { SIDEBAR_ORDER_KEY } from '../shared/sidebarOrder';
import { onModelChange, trayModel } from './notify/trayModel';
import { revealWhenLoaded, showMainWindow } from './singleInstance';

// The app's own tmux server. `SEH_TMUX_SOCKET` (for tests on a separate server) replaces the default name.
const TMUX_SOCKET = process.env.SEH_TMUX_SOCKET?.trim() || 'seh';
const EVENT_DRAIN_MS = 1000;
const RECONCILE_MS = 30_000;
const THUMBNAIL_MS = 2_000;

let mainWindow: BrowserWindow | null = null;
let db: Db | null = null;
// Set by bootstrap: wires the lifecycle behaviour (007) to every window, also one opened by a second launch.
let onWindowCreated: (win: BrowserWindow) => void = () => undefined;

// The theme setting (017). Set in bootstrap, before the first window.
let appTheme: AppTheme | null = null;

// process.env-style maps may hold undefined values; the PTY wants strings only.
function definedEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function createWindow(): BrowserWindow {
  const store = db ? new KeyValueStore(db, 'ui_state') : null;
  const saved = store ? readWindowState(store) : null;
  // The primary screen first: it limits the size when the saved position is gone.
  const primary = screen.getPrimaryDisplay();
  const workAreas = [primary, ...screen.getAllDisplays().filter((d) => d.id !== primary.id)].map((d) => d.workArea);
  const win = new BrowserWindow({
    ...windowBounds(saved, workAreas),
    // The first frame already has the chosen theme (017): the window opens with its canvas colour and is shown once the
    // page has painted.
    show: false,
    backgroundColor: THEME_COLOURS[appTheme?.resolved() ?? 'light'].canvas,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  revealWhenLoaded(win, process.platform);
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  if (store) keepWindowState(win, saved, store, () => db?.open === true);
  onWindowCreated(win);
  void win.loadFile(path.join(__dirname, '../renderer/index.html'));
  return win;
}

async function bootstrap(): Promise<void> {
  await app.whenReady();

  // The app menu's first title is the app name; in a dev run it would read "Electron" without this (018).
  app.setName('SE Harness');
  // The menu before any window (018): macOS lists the shortcuts; Linux has no menu bar.
  installAppMenu(process.platform === 'darwin');
  await importLoginShellEnv(() => import('shell-env').then((m) => m.shellEnv()));

  const dbPath = path.join(app.getPath('userData'), 'seh.db');
  try {
    db = openDatabase(dbPath);
    runMigrations(db);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    db?.close();
    dialog.showErrorBox('Database error', `The database could not be opened or migrated.\n\n${message}`);
    app.exit(1);
    return;
  }

  const uiState = new KeyValueStore(db, 'ui_state');
  const sehChoices = new SehChoices(uiState);
  const ipcSettings = new KeyValueStore(db, 'settings');
  // The app theme (017): native parts and the renderer follow nativeTheme (see renderer/theme.ts).
  const theme = new AppTheme({ nativeTheme, settings: ipcSettings });
  appTheme = theme;
  registerIpc(ipcMain, {
    uiState,
    settings: ipcSettings,
    onSettingSet: (key) => {
      if (key === KEEP_AWAKE_KEY) refreshKeepAwake();
      if (key === THEME_KEY) theme.reload();
    },
  });
  const shutdown = new Shutdown();
  shutdown.add(() => db?.close());
  app.on('will-quit', () => shutdown.run());
  // A repeating job that stops before the database closes.
  const every = (job: () => unknown, ms: number): void => {
    const timer = setInterval(job, ms);
    shutdown.add(() => clearInterval(timer));
  };

  // Harness profiles (003): built-ins on first start, paths and versions probed on start.
  const projects = new ProjectStore(db);
  const profiles = new ProfileStore(db, projects);
  const harness = new HarnessService(
    profiles,
    createProbe(() => process.env.PATH ?? ''),
    loadTestedCursorVersions(path.join(app.getAppPath(), 'resources', 'adapters', 'cursor.json')),
  );
  registerHarnessIpc(ipcMain, harness);
  const tileSessions = new SessionStore(db);
  const tileCount = (workspaceId: string): number => tileSessions.listForWorkspace(workspaceId).length;
  // The canvas stores each project's collapsed frames in the UI state; the layout rules need them here too.
  const collapsedFrames = (projectId: string): unknown => uiState.get(`canvas.collapsed.${projectId}`, []);
  hugStoredFrames(projects, tileCount, collapsedFrames);
  registerProjectIpc(ipcMain, projects, tileCount, collapsedFrames);
  // One settings store for the app's key/value settings (Cursor declines, max child sessions).
  const appSettings = new KeyValueStore(db, 'settings');
  registerCursorHooksIpc(ipcMain, appSettings);
  registerDirectoryPicker(ipcMain, dialog);
  await harness.seedBuiltIns();
  void harness.refreshAll();

  // Harness sessions in tmux (005): dedicated server socket, events from hooks, reconciliation timers.
  const events = new EventLog(path.join(app.getPath('userData'), 'tmux-events.log'));
  events.skipExisting();
  const tmux = new TmuxServer(TMUX_SOCKET);
  void tmux.applyNewerOptions().catch(() => undefined);
  // Status endpoint (008): one socket for every session's hooks; each session has its own token (hashed in the database, 016 restart).
  const statusRouter = new StatusRouter({ log: (line) => console.warn(line), tokens: new SqliteTokenStore(db) });
  const statusSocket = path.join(app.getPath('userData'), 'run', 'status.sock');
  const hookPath = sehdHookPath(app.isPackaged, app.getAppPath(), process.resourcesPath);
  await startStatusServer(statusRouter, statusSocket).then(
    (server) => shutdown.add(() => stopStatusServer(server)),
    (err: unknown) => console.warn('Status endpoint did not start:', err),
  );
  // Session status (009): hook events → status per session, published to the window on sessions:status.
  const claudeConfig = parseClaudeAdapterConfig(
    fs.readFileSync(path.join(app.getAppPath(), 'resources', 'adapters', 'claude-code.json'), 'utf8'),
  );
  // Set once the sessions service and the settings store exist (007 keep-awake); status changes may come earlier.
  let refreshKeepAwake: () => void = () => undefined;
  // The summary (011) is created after the sessions service; status changes reach it through this closure.
  let summary: StatusSummary | null = null;
  const sendStatus = publishToWindow((channel, payload) => mainWindow?.webContents.send(channel, payload));
  // The orchestration commands (016) are created below; a status change before that has no wake queue to feed.
  let orchestration: OrchestrationCommands | null = null;
  let wake: WakeEngine | null = null;
  let commandInserter: CommandInserter | null = null;
  // Badge, tray and notifications (012) are created below; they follow the summary.
  let refreshAttention: () => void = () => undefined;
  let notifier: Notifier | null = null;
  const statusStore = new SessionStatusStore((change) => {
    sendStatus(change);
    refreshKeepAwake();
    summary?.onStatusChanged(change.sessionId);
    notifier?.onChange(change);
    refreshAttention();
    if (change.status === 'exited') orchestration?.childEnded(change.sessionId);
    orchestration?.childStatusChanged(change.sessionId, change.status);
    wake?.statusChanged(change.sessionId, change.status);
    if (change.status === 'exited') {
      orchestration?.orchestratorEnded(change.sessionId);
      wake?.drop(change.sessionId);
    }
  });
  // Cursor (010): the same trust check and candidate window, with the patterns from cursor.json.
  const cursorConfig = parseCursorAdapterConfig(
    fs.readFileSync(path.join(app.getAppPath(), 'resources', 'adapters', 'cursor.json'), 'utf8'),
  );
  const monitor = new StatusMonitor({
    store: statusStore,
    tmuxName: (id) => `seh-${id}`,
    paneText: (name) => tmux.paneText(name),
    windowActivity: (name) => tmux.windowActivity(name),
    trust: {
      claude: { patterns: claudeConfig.trustDialogPatterns, afterMs: claudeConfig.trustCheckAfterMs },
      cursor: { patterns: cursorConfig.trustDialogPatterns, afterMs: cursorConfig.trustCheckAfterMs },
    },
    cursor: cursorConfig,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  });
  // The helper sends `claude` or `omp` as the harness name (sehd-hook <harness> <event>).
  for (const event of CLAUDE_HOOK_EVENTS) {
    statusRouter.subscribe('claude', event, (d) => monitor.onHook(d.sessionId, 'claude', d.event, d.payload));
  }
  for (const event of OMP_HOOK_EVENTS) {
    statusRouter.subscribe('omp', event, (d) => monitor.onHook(d.sessionId, 'omp', d.event, d.payload));
  }
  for (const event of CURSOR_HOOK_EVENTS) {
    statusRouter.subscribe(CURSOR_HOOK_HARNESS, event, (d) => monitor.onHook(d.sessionId, CURSOR_HOOK_HARNESS, d.event, d.payload));
  }
  // Where each harness works now (105): the base of the file references inserted into it.
  const harnessDirectories = new HarnessDirectories();
  harnessDirectories.follow(statusRouter);
  const ompModule = ompHookModulePath(app.isPackaged, app.getAppPath(), process.resourcesPath);
  const sessions = new SessionService({
    store: new SessionStore(db),
    tmux,
    events,
    profiles,
    projects,
    guard: () => harness.tmuxGuard(),
    // 111: the new session's seh project is fixed now.
    created: (id, directory) => sehChoices.created(id, directory),
    // 045: the effective session limit of the workspace, and the archiving that makes room for a new session.
    sessionLimit: (workspaceId, projectId) =>
      effectiveSessionLimit({
        workspace: appSettings.get(workspaceSessionLimitKey(workspaceId), null),
        project: appSettings.get(projectSessionLimitKey(projectId), null),
        global: appSettings.get(SESSION_LIMIT_GLOBAL_KEY, null),
      }).value,
    archive: (session: Session, at: string): Promise<void> => archiveSession(archiveFlow, session, at),
    onAutoArchived: ({ workspaceId, count, limit }) => {
      const workspace = projects.getWorkspace(workspaceId);
      if (!workspace) return;
      const event: AutoArchivedEvent = { projectId: workspace.projectId, workspaceName: workspace.name, count, limit };
      mainWindow?.webContents.send(IPC.sessionsAutoArchived, event);
      // The archive list and the sidebar reload on sessions:changed, as for any other archive (014).
      mainWindow?.webContents.send(IPC.sessionsChanged);
    },
    // 047: a new tile widens its frame when the frame is one full row below the tiles-per-row setting.
    tileAdded: (workspaceId, tilesBefore) => {
      const workspace = projects.getWorkspace(workspaceId);
      if (!workspace) return;
      const stored = collapsedFrames(workspace.projectId);
      const collapsed = new Set(Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : []);
      projects.widenForNewTile(workspaceId, tilesBefore, clampTilesPerRow(appSettings.get(TILES_PER_ROW_KEY, null)), tileCount, collapsed);
    },
    baseEnv: getSessionEnv,
    // Scrollback is stored when a session ends (014), from its dead pane. Best effort: a failure keeps no copy.
    onEnded: (sessionId) => {
      // Every end (exit, End session, lost) reaches here; the status store only reports a harness exit (016).
      // An orchestrator that ended in any way takes no more wake events and its queue is dropped.
      orchestration?.childEnded(sessionId);
      // The queued child event needs a wake check: the status store does not report this end.
      wake?.statusChanged(sessionId, 'exited');
      orchestration?.orchestratorEnded(sessionId);
      wake?.drop(sessionId);
      const ended = sessions.get(sessionId);
      if (!ended) return;
      void tmux
        .capture(ended.tmuxName, true)
        .then((text) => sessionOutput.save(sessionId, text, new Date().toISOString()))
        .catch((err: unknown) => console.warn(`Could not store the output of ${sessionId}:`, err));
    },
    onResumed: (sessionId) => orchestrationResumed(sessionId, orchestration, wake),
    windowStyle: () => tmuxWindowStyle(theme.resolved()),
    status: {
      binDir: sehdBinDir(app.isPackaged, app.getAppPath(), process.resourcesPath),
      environment: (sessionId) => {
        // A new process: what an earlier one reported says nothing about it, and its token no longer works.
        harnessDirectories.forget(sessionId);
        return {
          SEHD_TOKEN: statusRouter.issueToken(sessionId),
          SEHD_SOCKET: statusSocket,
          SEHD_HOOK: hookPath,
        };
      },
      invalidate: (sessionId) => {
        statusRouter.invalidateSession(sessionId);
        harnessDirectories.forget(sessionId);
        monitor.ended(sessionId);
      },
      harnessArgs: async (builtIn, launch) => [
        ...harnessHookArgs(
          builtIn,
          ompModule,
          builtIn === 'claude-code'
            ? { helperPath: claudeStatuslinePath(app.isPackaged, app.getAppPath(), process.resourcesPath), userCommand: readUserStatuslineCommand(app.getPath('home')) }
            : undefined,
          theme.resolved(),
          // 094: read here, so at each start and resume, like the omp value below.
          parseToolActivity(ipcSettings.get(CLAUDE_TOOL_ACTIVITY_KEY, null)),
        ),
        // 037 (Q6): omp's own git segment is hidden with a --config overlay; the pane gets the session env on top of
        // the app's, so the read does too. 088: the tool activity setting is read here, so at each start and resume.
        ...(builtIn === 'omp'
          ? await ompConfigOverlayArgs(
              { ...launch, env: { ...getSessionEnv(), ...launch.env } },
              app.getPath('userData'),
              parseToolActivity(ipcSettings.get(TOOL_ACTIVITY_KEY, null)),
            )
          : []),
        // 076: the artifact instruction and the active artifacts, at start only (Claude Code and omp).
        ...startContextArgs(builtIn, launch, {
          store: artifacts,
          snapshots: uiState,
          projectOfWorkspace: (workspaceId) => projects.getWorkspace(workspaceId)?.projectId ?? null,
        }),
      ],
      // 036: a resumed conversation's counters start again; the turn tracker drops its pre-resume baseline.
      conversationResumed: (sessionId) => claudeTurns.forget(sessionId),
      started: (sessionId, builtIn, provider, cwd, statusOff) =>
        monitor.started(
          sessionId,
          builtIn ?? '',
          provider,
          { off: hookHarnessName(builtIn ?? '') === 'cursor' && (statusOff || cursorDeclined(appSettings, cwd)) },
        ),
      resumed: (sessionId, builtIn, provider, cwd) =>
        monitor.resumed(
          sessionId,
          builtIn ?? '',
          provider,
          { off: hookHarnessName(builtIn ?? '') === 'cursor' && cursorDeclined(appSettings, cwd) },
        ),
    },
  });
  // Keep the system awake while a session works (007): the assertion follows the setting and the status store.
  const keepAwake = new KeepAwake({
    start: (type) => powerSaveBlocker.start(type),
    stop: (id) => powerSaveBlocker.stop(id),
    isStarted: (id) => powerSaveBlocker.isStarted(id),
  });
  refreshKeepAwake = () => {
    const enabled = ipcSettings.get(KEEP_AWAKE_KEY, false) === true;
    const anyWorking = sessions.runningPanes().some((p) => statusStore.get(p.sessionId)?.status === 'working');
    keepAwake.update(enabled, anyWorking);
  };
  refreshKeepAwake();
  // Open view (006): one `tmux attach` PTY at a time; output and exit go to the window.
  // omp usage estimate (013): counts the text of each omp turn. Created below; attach calls it through the variable.
  let ompEstimator: OmpTurnEstimator | null = null;
  const attach = new AttachManager({
    spawn: (file, args, options) => pty.spawn(file, [...args], options),
    env: () => definedEnv(getSessionEnv()),
    cwd: () => app.getPath('home'),
    emit: (event) => {
      // Output marks a hidden session unread (011); the window learns about it through its next summary refresh.
      if (event.kind === 'data') {
        summary?.onOutput(event.sessionId);
        ompEstimator?.onOutput(event.sessionId, event.data);
      }
      mainWindow?.webContents.send(IPC.sessionEvent, event);
    },
    onInput: (sessionId, data) => ompEstimator?.onInput(sessionId, data),
  });
  // In-app shells (029): their own attach manager, so a session view and its shell can be open together.
  const shellAttach = new AttachManager({
    spawn: (file, args, options) => pty.spawn(file, [...args], options),
    env: () => definedEnv(getSessionEnv()),
    cwd: () => app.getPath('home'),
    emit: (event) => {
      const wire =
        event.kind === 'data'
          ? { kind: 'data' as const, key: event.sessionId, data: event.data }
          : { kind: 'exit' as const, key: event.sessionId, exitCode: event.exitCode };
      mainWindow?.webContents.send(IPC.shellsEvent, wire);
    },
  });
  const shells = new ShellService({
    tmux,
    sessions: { get: (id) => sessions.get(id) },
    projects,
    baseEnv: getSessionEnv,
  });
  registerShellIpc(ipcMain, shells, shellAttach);
  registerChangesIpc(ipcMain, { rootFor: (scope) => shells.cwdFor(scope) });
  registerWorktreesIpc(ipcMain, { rootFor: (scope) => shells.cwdFor(scope) });
  // Session names and links from seh tasks (100).
  // Tracker content of the Tasks pane (101): read through the project's seh scripts, held in memory.
  const trackerRunner = new TrackerRunner({ env: getSessionEnv });
  app.on('will-quit', () => trackerRunner.dispose());
  const tracker = new TrackerService({
    settings: new TrackerSettings(new KeyValueStore(db, 'settings')),
    runner: trackerRunner,
    choose: (scopeKey, sehDir, names, own) => sehChoices.resolve(scopeKey, sehDir, names, own),
    changed: (scopeKeys) => {
      for (const scopeKey of scopeKeys) mainWindow?.webContents.send(IPC.sehTasksChanged, { scopeKey });
    },
  });
  // The Tasks of a session follow where its harness works (114).
  harnessDirectories.onChange((sessionId) => mainWindow?.webContents.send(IPC.sehTasksChanged, { scopeKey: shellKey({ kind: 'session', id: sessionId }) }));
  const sessionTaskLinks = new SessionTaskStore(db);
  const sessionTasks = new SessionTasks({
    links: sessionTaskLinks,
    snapshot: (directory) => tracker.snapshot(directory),
    // In a seh directory a prompt is matched against every registered project (112), with what was read (114).
    seh: (directory) => tracker.prompts(directory),
    ambiguous: (sessionId, keys) =>
      mainWindow?.webContents.send(IPC.sehTasksAmbiguous, { sessionName: sessions.get(sessionId)?.name ?? '', keys }),
    startsWith: (sessionId, sehDir, project) => sehChoices.startsWith(sessionId, sehDir, project),
    shownBy: (sessionId, sehDir) => sehChoices.shownBy(sessionId, sehDir),
    names: tileSessions,
    autoName: (sessionId, prompt) => sessions.autoNameFromPrompt(sessionId, prompt),
    directoryOf: (sessionId) => shells.cwdFor({ kind: 'session', id: sessionId }),
    // Same update path as Rename: the renderer re-reads the session list on sessionsChanged (tile, bar, badges).
    changed: () => mainWindow?.webContents.send(IPC.sessionsChanged),
  });
  registerSehTasksIpc(ipcMain, {
    tracker,
    choices: sehChoices,
    rootFor: (scope) => shells.cwdFor(scope),
    sessionsOf: (...roots) => sessionTasks.sessionsOf(...roots),
    workspaceOf: (sessionId) => sessions.get(sessionId)?.workspaceId ?? null,
    namedBy: (sessionId) => sessionTasks.namedBy(sessionId),
    itemSessionsOf: (...folders) => sessionTasks.itemSessionsOf(...folders),
    harnessDirectoryOf: (sessionId) => harnessDirectories.get(sessionId),
    sidebarOrder: () =>
      sidebarSessionIds({
        storedOrder: () => uiState.get(SIDEBAR_ORDER_KEY),
        projects: () => projects.listProjects(),
        workspaces: (projectId) => projects.listWorkspaces(projectId),
        sessions: (workspaceId) => sessions.list(workspaceId),
      }),
    workspacesOf: (scope) => {
      const of = (): ReturnType<typeof projects.listWorkspaces> => {
        if (scope.kind === 'project') return projects.listWorkspaces(scope.id);
        if (scope.kind === 'workspace') return [projects.getWorkspace(scope.id)].filter((w) => w !== null);
        const workspace = projects.getWorkspace(sessions.get(scope.id)?.workspaceId ?? '');
        return workspace ? projects.listWorkspaces(workspace.projectId) : [];
      };
      return of().map(({ id, name, projectId }) => ({ id, name, projectId, directory: shells.cwdFor({ kind: 'workspace', id }) }));
    },
    send: (event) => mainWindow?.webContents.send(IPC.sehTasksChanged, event),
  });
  registerFilesIpc(ipcMain, {
    rootFor: (scope) => shells.cwdFor(scope),
    settings: ipcSettings,
    send: (event) => mainWindow?.webContents.send(IPC.filesChanged, event),
  });
  theme.follow({
    // The scrollbar colours follow the same theme as the window-style (resolved now, so both end on the last one).
    styleTerminals: (style) =>
      Promise.all([tmux.setWindowStyle(style), tmux.setScrollbarStyle(tmuxScrollbarStyle(theme.resolved()))]),
    notifyOpenTerminal: (data) => attach.report(data),
    paintWindow: (resolved) => {
      for (const win of BrowserWindow.getAllWindows()) win.setBackgroundColor(THEME_COLOURS[resolved].canvas);
    },
  });
  // Tile thumbnails (006): refreshed every 2 s while the window is visible; changes go to the window.
  const thumbs = new ThumbnailService({
    tmux,
    store: new ThumbnailStore(db),
    now: () => new Date().toISOString(),
  });
  registerSessionIpc(ipcMain, sessions, attach, thumbs, {
    // Both are read when called: the orchestration commands and the wake engine are created further down.
    view: (id) =>
      orchestration?.viewOf(id) ?? { orchestratorId: null, orchestratorName: null, orchestratorEnded: false, liveChildren: 0, pendingEvents: 0 },
    sendNow: async (id) => {
      if (!wake) throw new Error('Orchestration is not ready');
      await wake.sendNow(id);
    },
  }, {
    opened: (id, skill, taskKey, project) => sessionTasks.opened(id, skill, taskKey, project),
    openedItem: (id, file, project) => sessionTasks.openedItem(id, file, project),
    insert: async (id, text, wait) => {
      if (!commandInserter) throw new Error('Sessions are not ready');
      return commandInserter.insert(id, text, wait);
    },
  });
  registerInsertedPathsIpc(ipcMain, {
    builtInOf: (id) => {
      const session = sessions.get(id);
      if (!session) throw new Error(`Session ${id} does not exist`);
      return profiles.get(session.harnessProfileId)?.builtIn ?? null;
    },
    directoryOf: (id) => harnessDirectories.get(id),
    startDirectoryOf: (id) => shells.cwdFor({ kind: 'session', id }),
  });
  // Soft delete (014): scrollback stored first, then the tmux session removed, then the session is marked deleted.
  const sessionStore = new SessionStore(db);
  // Artifacts (074): the tree-changed event goes to the window with the project.
  const artifacts = new ArtifactStore(db, {
    changed: (projectId) => mainWindow?.webContents.send(IPC.artifactsChanged, { projectId }),
  });
  registerArtifactsIpc(ipcMain, {
    store: artifacts,
    sessions: { get: (id) => sessions.get(id) },
    profiles,
    workspaces: { get: (id) => projects.getWorkspace(id) },
    projects: { get: (id) => projects.getProject(id) },
    snapshots: uiState,
    exporter: { dialog, writeFile: (file, data) => fs.promises.writeFile(file, data) },
  });
  const sessionOutput = new SessionOutputStore(db);
  // Workspace and project delete (014): the same steps per session; the project removal is one transaction.
  const softDeleteSession = (id: string, at: string): boolean => {
    const deleted = sessionStore.softDelete(id, at);
    if (deleted) summary?.forget(id);
    return deleted;
  };
  const archiveFlow = {
    end: (id: string) => sessions.end(id),
    softDelete: softDeleteSession,
    output: sessionOutput,
    capture: (name: string) => tmux.capture(name, true).then((t) => t, () => null),
    removeTmux: (name: string) => tmux.killSession(name).then(() => undefined),
    endShell: (sessionId: string) => shells.end({ kind: 'session', id: sessionId }),
  };
  registerProjectArchiveIpc(ipcMain, {
    db,
    artifacts,
    projects,
    sessionsOf: (workspaceId) => sessions.list(workspaceId),
    flow: archiveFlow,
    endShell: (scope) => shells.end(scope),
    profileBuiltIn: (profileId) => profiles.get(profileId)?.builtIn ?? null,
    now: () => new Date().toISOString(),
    forgetSession: (id) => summary?.forget(id),
    forgetNotes: (id) => {
      forgetSessionUiState(uiState, id);
    },
    changed: () => {
      mainWindow?.webContents.send(IPC.sessionsChanged);
      mainWindow?.webContents.send(IPC.usageChanged);
    },
  });
  registerStoredOutputIpc(ipcMain, sessionOutput);
  // Restore and permanent delete of archived sessions (048).
  registerSessionRestoreIpc(ipcMain, {
    db,
    artifacts,
    endShell: (scope) => shells.end(scope),
    changed: () => mainWindow?.webContents.send(IPC.sessionsChanged),
    forgetSession: (id) => {
      forgetSessionUiState(uiState, id);
    },
  });
  // The `sehd` commands (016) over the status socket: the caller is the token's session.
  const turns = new TurnStore(db);
  const links = new AgentLinks(db);
  orchestration = new OrchestrationCommands({
    sessions,
    profiles,
    links,
    turns,
    statusOf: (sessionId) => statusStore.get(sessionId)?.status ?? null,
    maxChildren: () => clampMaxChildren(appSettings.get(MAX_CHILDREN_KEY, null)),
    directoryOf: (session) => {
      const workspace = projects.getWorkspace(session.workspaceId);
      if (!workspace) return null;
      return session.directory ?? workspace.directory ?? projects.getProject(workspace.projectId)?.directory ?? null;
    },
    cursorHooksInstalled: (directory) => offerCursorHooks(directory).kind === 'unchanged',
    // The pending count is shown by the tiles: every queue change refreshes the session list.
    changed: () => mainWindow?.webContents.send(IPC.sessionsChanged),
    stoppingForRestart: (sessionId) => sessions.isStoppingForRestart(sessionId),
    started: (childId, callerId, prompt) => sessionTasks.startedBy(childId, callerId, prompt),
  });
  const commands = orchestration;
  // Wake delivery (016): paste into an idle orchestrator with an empty input line; the pattern comes from each adapter file.
  // A malformed adapter file leaves that harness without a pattern (no automatic paste), instead of stopping the app.
  const loadWakePattern = (name: string): InputClassifier => {
    try {
      return parseInputClassifier(fs.readFileSync(path.join(app.getAppPath(), 'resources', 'adapters', `${name}.json`), 'utf8'));
    } catch (err) {
      console.warn(`Adapter ${name}.json: no wake input pattern:`, err);
      return { pattern: null, keepDim: false };
    }
  };
  const wakePatterns = new Map<string, InputClassifier>(
    (['claude-code', 'omp', 'cursor'] as const).map((name) => [name, loadWakePattern(name)]),
  );
  const patternFor = (sessionId: string): InputClassifier | null => {
    const session = sessions.get(sessionId);
    const builtIn = session ? profiles.get(session.harnessProfileId)?.builtIn : null;
    return builtIn ? (wakePatterns.get(builtIn === 'cursor-agent' ? 'cursor' : builtIn) ?? null) : null;
  };
  // Whether the session's input line is shown empty; null: no pattern for its harness (or no such session).
  const inputEmptyNow = async (id: string): Promise<boolean | null> => {
    const session = sessions.get(id);
    const classifier = patternFor(id);
    if (!session || !classifier?.pattern) return null;
    const pane = await tmux.capture(session.tmuxName, false, true);
    return inputLineEmpty(visiblePaneText(pane, classifier.keepDim), classifier.pattern);
  };
  // Commands of the task actions (100): inserted into the harness input, never sent.
  commandInserter = new CommandInserter({
    tmux,
    session: (id) => {
      const session = sessions.get(id);
      return session?.status === 'running' ? { tmuxName: session.tmuxName } : null;
    },
    statusOf: (id) => statusStore.get(id)?.status ?? null,
    inputLineEmpty: inputEmptyNow,
  });
  wake = new WakeEngine({
    pending: (id) => commands.pending(id),
    take: (id) => commands.take(id),
    requeue: (id, events) => commands.requeue(id, events),
    orchestratorOf: (id) => links.orchestratorOf(id),
    statusOf: (id) => statusStore.get(id)?.status ?? null,
    isRunning: (id) => sessions.get(id)?.status === 'running',
    inputLineEmpty: async (id) => (await inputEmptyNow(id)) ?? false,
    takePendingPrompt: (id) => links.takePendingPrompt(id),
    restorePendingPrompt: (id, prompt) => links.restorePendingPrompt(id, prompt),
    paste: async (id, text) => {
      const session = sessions.get(id);
      if (!session || session.status !== 'running') throw new Error('the session is not running');
      await pasteInto(tmux, session.tmuxName, text);
    },
  });
  // The `sehd artifact` commands (074) run on the same socket and token: the caller's view decides what they see.
  const artifactCommands = new ArtifactCommands({ sessions, profiles, workspaces: { get: (id) => projects.getWorkspace(id) }, store: artifacts, snapshots: uiState });
  statusRouter.onRequest((request) =>
    ARTIFACT_COMMANDS.has(request.name)
      ? artifactCommands.handle(request.sessionId, request.name, request.payload)
      : commands.handle(request.sessionId, request.name, request.payload),
  );
  // Turn ends (016 last_turn_end, last_reply): Claude Code Stop, omp agent_end, Cursor stop.
  const nowIso = (): string => new Date().toISOString();
  statusRouter.subscribe('claude', 'Stop', (d) => turns.record(d.sessionId, nowIso(), claudeLastReply(d.payload)));
  statusRouter.subscribe('omp', 'agent_end', (d) => turns.record(d.sessionId, nowIso(), ompLastReply(d.payload)));
  statusRouter.subscribe(CURSOR_HOOK_HARNESS, 'stop', (d) => turns.record(d.sessionId, nowIso(), null));
  registerArchiveIpc(ipcMain, {
    artifactsChanged: (sessionId) => artifacts.notify(artifacts.projectOfSession(sessionId)),
    get: (id) => sessions.get(id),
    end: (id) => sessions.end(id),
    softDelete: softDeleteSession,
    output: sessionOutput,
    capture: (name) => tmux.capture(name, true).then((t) => t, () => null),
    removeTmux: (name) => tmux.killSession(name).then(() => undefined),
    now: () => new Date().toISOString(),
  });
  summary = new StatusSummary({
    statuses: statusStore,
    unreadStore: {
      load: () => {
        const saved = uiState.get(UNREAD_KEY, []);
        return new Set(Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []);
      },
      save: (ids) => {
        uiState.set(UNREAD_KEY, [...ids]);
        refreshAttention();
      },
    },
    projectIds: () => projects.listProjects().map((p) => p.id),
    workspaceIds: (projectId) => projects.listWorkspaces(projectId).map((w) => w.id),
    sessionsOf: (workspaceId) => sessions.list(workspaceId).map((s) => ({ id: s.id, running: s.status === 'running' })),
  });
  registerSummaryIpc(ipcMain, summary);
  // Usage (013): a Cursor stop payload becomes one usage record, priced from the newest shipped price table.
  const priceTable = loadNewestPriceTable(path.join(app.getAppPath(), 'resources', 'pricing'), (line) => console.warn(line));
  // The table in effect for each new record: shipped prices with the user's overrides in front (013 Q5, Q7).
  const overrideStore = new KeyValueStore(db, 'settings');
  const currentTable = (): PriceTable =>
    tableWithOverrides(priceTable, parseOverrides(overrideStore.get(OVERRIDES_KEY, [])));
  const usageStore = new UsageStore(db);
  // Cost live updates (015 D6): one push per second at most, to the window; the renderer updates in place.
  usageStore.onChange = throttleTrailing(() => mainWindow?.webContents.send(IPC.usageChanged), 1000);
  registerCostIpc(ipcMain, { db, store: usageStore });
  const usageLookup = (sessionId: string): RecorderSession | null => {
    const s = sessions.get(sessionId);
    const ws = s ? projects.getWorkspace(s.workspaceId) : null;
    const pr = ws ? projects.getProject(ws.projectId) : null;
    if (!s || !ws || !pr) return null;
    return {
      sessionId: s.id,
      sessionName: s.name,
      workspaceId: ws.id,
      workspaceName: ws.name,
      projectId: pr.id,
      projectName: pr.name,
      configModel: s.model,
      mode: 'standard',
    };
  };
  statusRouter.subscribe(CURSOR_HOOK_HARNESS, 'stop', (d) =>
    recordCursorStop(
      { store: usageStore, table: currentTable, lookup: usageLookup, now: () => new Date(), log: (line) => console.warn(line) },
      d.sessionId,
      d.payload,
    ),
  );
  // Claude Code usage (013): turns open at UserPromptSubmit and close at Stop (+2 s) from the statusline snapshots.
  const claudeTurns = new ClaudeTurnTracker({
    lookup: usageLookup,
    store: usageStore,
    now: () => new Date(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  });
  statusRouter.subscribe('claude', 'UserPromptSubmit', (d) => claudeTurns.onPromptSubmit(d.sessionId));
  // Auto-name from the first qualifying prompt (021), or from a seh command or task prompt path (100). Claude Code, Cursor and
  // omp (before_agent_start, and input for a slash command) send the prompt text.
  const nameFromPrompt = (d: EventDelivery): void => {
    const prompt = promptFromPayload(d.payload);
    if (prompt !== null) void sessionTasks.onPrompt(d.sessionId, prompt, reportedDirectory(d.harness, d.event, d.payload));
  };
  statusRouter.subscribe('claude', 'UserPromptSubmit', nameFromPrompt);
  statusRouter.subscribe(CURSOR_HOOK_HARNESS, 'beforeSubmitPrompt', nameFromPrompt);
  statusRouter.subscribe('omp', 'before_agent_start', nameFromPrompt);
  statusRouter.subscribe('omp', 'input', nameFromPrompt);
  statusRouter.subscribe('claude', 'Stop', (d) => claudeTurns.onStop(d.sessionId));
  statusRouter.subscribe('claude', 'statusline', (d) => claudeTurns.onStatusline(d.sessionId, d.payload));
  // omp usage (013): agent_end carries the numbers omp reported; the terminal estimate is the fallback.
  ompEstimator = new OmpTurnEstimator({
    lookup: (sessionId) => {
      const s = sessions.get(sessionId);
      const ws = s ? projects.getWorkspace(s.workspaceId) : null;
      const pr = ws ? projects.getProject(ws.projectId) : null;
      if (!s || !ws || !pr) return null;
      const profile = profiles.get(s.harnessProfileId);
      return {
        sessionId: s.id,
        sessionName: s.name,
        workspaceId: ws.id,
        workspaceName: ws.name,
        projectId: pr.id,
        projectName: pr.name,
        provider: profile?.provider ?? null,
        configModel: s.model,
        mode: 'standard',
      };
    },
    table: currentTable,
    store: usageStore,
    now: () => new Date(),
  });
  const omp = ompEstimator;
  statusRouter.subscribe('omp', 'agent_start', (d) => omp.onAgentStart(d.sessionId));
  // A finished turn reads the session's tasks again (101).
  const readTasksOf = (d: { sessionId: string }): void => {
    const directory = shells.cwdFor({ kind: 'session', id: d.sessionId });
    if (directory !== null) void tracker.turnEnded(directory, sessionTaskLinks.linksOf(d.sessionId)).catch((err: unknown) => console.warn('Could not read the tasks of a finished turn:', err));
  };
  statusRouter.subscribe('claude', 'Stop', readTasksOf);
  statusRouter.subscribe(CURSOR_HOOK_HARNESS, 'stop', readTasksOf);
  statusRouter.subscribe('omp', 'agent_end', readTasksOf);
  statusRouter.subscribe('omp', 'agent_end', (d) => void omp.onAgentEnd(d.sessionId, d.payload));
  statusRouter.subscribe('omp', 'subagent_usage', (d) => void omp.onSubagentUsage(d.sessionId, d.payload));
  // Price overrides (013 Q5, Q7): kept in settings, so they survive a restart and a reload of the shipped table.
  const settingsStore = new KeyValueStore(db, 'settings');
  registerOverridesIpc(ipcMain, {
    shipped: () => priceTable,
    getList: () => parseOverrides(settingsStore.get(OVERRIDES_KEY, [])),
    setList: (list) => settingsStore.set(OVERRIDES_KEY, list.map((o) => ({ ...o }))),
    store: usageStore,
  });
  registerClipboardIpc(ipcMain, electronClipboardPort(clipboard));
  ipcMain.handle(IPC.appAccessibilityEnabled, () => app.accessibilitySupportEnabled);
  ipcMain.handle(IPC.appQuit, () => app.quit());
  ipcMain.handle(IPC.appMenuState, (_event, state: unknown) => {
    if (isMenuStateDto(state)) setMenuState(state);
  });
  ipcMain.handle(IPC.appKeepAwakeState, () => keepAwake.state());
  ipcMain.handle(IPC.sessionStatusList, () => statusStore.all());
  ipcMain.handle(IPC.shellOpenExternal, async (_e, url: unknown) => {
    // Terminal output can contain any link: only web links leave the app (006 D9).
    if (typeof url !== 'string') throw new Error('A link is required');
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('That is not a valid link.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Only web links can be opened.');
    await shell.openExternal(parsed.href);
  });
  every(() => {
    if (!mainWindow?.isVisible()) return;
    thumbs
      .tick()
      .then((updates) => {
        for (const update of updates) mainWindow?.webContents.send(IPC.sessionThumbnail, update);
      })
      .catch((err: unknown) => console.warn('Thumbnail refresh failed:', err));
  }, THUMBNAIL_MS);
  shutdown.add(() => attach.close());
  // A session that ended since `before` was taken keeps its dead pane (remain-on-exit): store its last screen (006).
  // Stores the screen of each running session that has ended (natural exit, End session, lost: no screen then).
  const storeEnded = async (before: { sessionId: string; tmuxName: string }[]): Promise<void> => {
    for (const pane of before) {
      const now = sessions.get(pane.sessionId);
      if (now && now.status !== 'running' && now.exitReason !== 'lost') await thumbs.captureNow(pane);
    }
  };
  // The window is told when any session's status changed, so its tiles and open view update (006 D2, D14, D15).
  const drainAndNotify = (): void => {
    const states = sessions.statesFingerprint();
    const before = sessions.runningPanes();
    try {
      sessions.drainEvents();
    } catch (err) {
      console.warn('Session events failed:', err);
    }
    storeEnded(before)
      .catch((err: unknown) => console.warn('Storing ended screens failed:', err))
      .finally(() => {
        if (db?.open && sessions.statesFingerprint() !== states) mainWindow?.webContents.send(IPC.sessionsChanged);
      });
  };
  every(drainAndNotify, EVENT_DRAIN_MS);
  // Background sessions since the app closed (007). A session the user was ending when the app quit is not counted.
  const report = new StartupReport({
    atStart: sessions
      .runningPanes()
      .map((p) => p.sessionId)
      .filter((id) => !sessions.get(id)?.killRequested),
    isRunning: (id) => sessions.get(id)?.status === 'running',
    // After the first successful reconciliation (016 restart wake): survivors are tracked again, and an orchestrator
    // with a live child still running gets one restart event.
    restored: async (ids) => {
      await sessions.resumeSurvivors(ids);
      for (const orchestrator of commands.restartTargets()) {
        commands.queueRestart(orchestrator);
        wake?.poke(orchestrator);
      }
    },
    changed: () => mainWindow?.webContents.send(IPC.appStartupReportChanged),
  });
  const reconcileAndStore = async (): Promise<void> => {
    const states = sessions.statesFingerprint();
    const before = sessions.runningPanes();
    try {
      const result = await sessions.reconcile();
      await storeEnded(before);
      await report.apply(result);
    } catch (err) {
      console.warn('Session reconciliation failed:', err);
    } finally {
      if (db?.open && sessions.statesFingerprint() !== states) mainWindow?.webContents.send(IPC.sessionsChanged);
    }
  };
  ipcMain.handle(IPC.appStartupReport, () => report.get());
  ipcMain.handle(IPC.appStartupReportDismiss, () => report.dismiss());
  ipcMain.handle(IPC.appStartupReportRetry, () => reconcileAndStore());
  void reconcileAndStore();
  every(reconcileAndStore, RECONCILE_MS);
  powerMonitor.on('resume', reconcileAndStore);
  // On quit every running session's screen is stored once, then the app quits (006: on app exit). With live sessions the
  // Quit dialog asks first (007); its choice comes back through app:quit-choice. Without a window nothing can be asked,
  // so the quit leaves the sessions running (tmux keeps them).
  let screensStored = false;
  let quitConfirmed = false;
  // Without a window the app stays in the Dock (macOS) or the tray (Linux).
  const staysRunning = staysRunningWithoutWindow(process.platform);
  const isSystemQuit = watchSystemQuit(powerMonitor, () => app.quit());
  let pendingQuit: QuitRequest | null = null;
  // The window title carries the count where the launcher shows no badge (065).
  const titleFallback = new TitleFallback();
  if (staysRunning) app.on('window-all-closed', () => undefined);
  onWindowCreated = (win) => {
    titleFallback.attach(win);
    win.on('close', (event) => {
      const contents = win.webContents;
      const hold = holdsClose({
        staysRunning,
        quitting: screensStored || isSystemQuit(),
        shown: uiState.get(CLOSE_HINT_SHOWN_KEY, false) === true,
        canAsk: !contents.isLoading() && !contents.isCrashed(),
      });
      if (!hold) return;
      event.preventDefault();
      // Shown once: a second close goes through even if this dialog is never answered.
      uiState.set(CLOSE_HINT_SHOWN_KEY, true);
      contents.send(IPC.appCloseHint);
    });
    // Nothing is on screen any more: the view is detached (the harness keeps running) and nothing counts as seen.
    win.on('closed', () => {
      attach.close();
      thumbs.setVisible([]);
      summary?.setVisibility(null, false);
    });
  };
  ipcMain.handle(IPC.appCloseWindow, () => mainWindow?.close());
  ipcMain.handle(IPC.appPendingQuit, () => {
    const request = pendingQuit;
    pendingQuit = null;
    return request;
  });
  app.on('before-quit', (event) => {
    if (screensStored) return;
    // Logout or shutdown: quit at once as Leave. Holding the quit back to store screens could cancel the logout.
    if (isSystemQuit()) return;
    const live = sessions.runningPanes().length;
    const plan = quitPlan({ live, confirmed: quitConfirmed, hasWindow: mainWindow !== null, canReopen: staysRunning, systemQuit: false });
    event.preventDefault();
    if (plan === 'ask') {
      mainWindow = showMainWindow(mainWindow, createWindow);
      mainWindow.webContents.send(IPC.appQuitRequest, { live } satisfies QuitRequest);
      return;
    }
    if (plan === 'reopen-and-ask') {
      pendingQuit = { live };
      mainWindow = createWindow();
      return;
    }
    Promise.all(sessions.runningPanes().map((pane) => thumbs.captureNow(pane).catch(() => null)))
      .catch(() => undefined)
      .finally(() => {
        screensStored = true;
        app.quit();
      });
  });
  // "leave": quit now, sessions keep running. "endAll": end every live session as End session does (005, 006); the app
  // quits only when all of them ended, otherwise it stays open and reports how many did not.
  ipcMain.handle(IPC.appQuitChoice, async (_e, choice: unknown): Promise<QuitResult> => {
    if (choice !== 'leave' && choice !== 'endAll') throw new Error('An unknown quit choice');
    if (choice === 'endAll') {
      const result = await endAllSessions(
        sessions.runningPanes().map((p) => p.sessionId),
        (id) => sessions.end(id),
      );
      if (!result.ok) return result;
      // In-app shells (029) end with the sessions; "leave" keeps them.
      try {
        await shells.endAll();
      } catch (err) {
        return { ok: false, failed: 1, total: 1, reason: (err as Error).message };
      }
    }
    quitConfirmed = true;
    app.quit();
    return { ok: true };
  });

  // Notifications, badge and tray (012).
  // A clicked notification or tray item waits here until the window takes it, also one opened for it.
  let pendingOpen: { sessionId: string | null } | null = null;
  const showWindow = (): void => {
    mainWindow = showMainWindow(mainWindow, createWindow);
    app.focus({ steal: true });
  };
  const openInWindow = (sessionId: string | null): void => {
    pendingOpen = { sessionId };
    showWindow();
    mainWindow?.webContents.send(IPC.appOpenRequest);
  };
  ipcMain.handle(IPC.appTakeOpenRequest, (): OpenRequestDto | null => {
    const waiting = pendingOpen;
    pendingOpen = null;
    if (waiting === null) return null;
    return openRequestFor(waiting.sessionId, {
      session: (id) => sessions.get(id),
      workspace: (id) => projects.getWorkspace(id),
      sessionsOf: (workspaceId) => sessions.list(workspaceId),
    });
  });
  const timers = {
    setTimer: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimer: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
  const delivery = new NotificationDelivery({
    ...timers,
    supported: () => Notification.isSupported(),
    create: ({ title, body }) => new Notification({ title, body }),
    changed: () => mainWindow?.webContents.send(IPC.notificationsStateChanged),
    log: (line) => console.warn(line),
  });
  const placeOf = (sessionId: string): { name: string; project: string; workspace: string } | null => {
    const s = sessions.get(sessionId);
    const ws = s ? projects.getWorkspace(s.workspaceId) : null;
    const pr = ws ? projects.getProject(ws.projectId) : null;
    return s && ws && pr ? { name: s.name, project: pr.name, workspace: ws.name } : null;
  };
  notifier = new Notifier({
    ...timers,
    enabled: (status) => appSettings.get(NOTIFY_KEYS[status], true) !== false,
    isVisible: (id) => summary?.isVisible(id) ?? false,
    isChild: (id) => links.orchestratorOf(id) !== null,
    describe: placeOf,
    deliver: (notice) => delivery.send(notice, () => openInWindow(notice.sessionId)),
  });
  shutdown.add(() => {
    notifier?.dispose();
    delivery.dispose();
  });
  ipcMain.handle(IPC.notificationsState, () => delivery.state());
  ipcMain.handle(IPC.notificationsTest, () => delivery.test(showWindow));
  ipcMain.handle(IPC.notificationsOpenSystemSettings, () =>
    openNotificationSettings(process.platform, (url) => shell.openExternal(url)),
  );
  // Badge and tray wherever the app runs without a window: it is the way back to it and to Quit.
  if (staysRunning) {
    const ui = createAttentionUi(
      {
        platform: process.platform,
        createImage: ({ buffer, size }) => nativeImage.createFromBitmap(buffer, { width: size, height: size, scaleFactor: GLYPH_SCALE }),
        createTray: (image) => new Tray(image),
        buildMenu: (items) => Menu.buildFromTemplate(items),
        setDockBadge: (text) => app.dock?.setBadge(text),
        setBadgeCount: (count) => app.setBadgeCount(count),
        titleFallback,
      },
      {
        openSession: openInWindow,
        showWindow,
        // The Quit flow of 007 asks in the window, so the app comes forward first.
        quit: () => {
          app.focus({ steal: true });
          app.quit();
        },
      },
    );
    const update = onModelChange(() => {
      const { overall, entries } = summary!.attention();
      return trayModel(overall, entries, placeOf);
    }, ui.apply);
    refreshAttention = () => {
      if (!db?.open) return;
      try {
        update();
      } catch (err) {
        console.warn('Badge and tray refresh failed:', err);
      }
    };
    refreshAttention();
    // Ended, renamed and deleted sessions are not all status changes.
    every(() => refreshAttention(), EVENT_DRAIN_MS);
    shutdown.add(() => {
      refreshAttention = () => undefined;
      ui.destroy();
    });
  }

  mainWindow = createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
  });
}

// Packaging smoke mode: prove that a PTY works and that better-sqlite3 loads (in-memory database) inside the packed app,
// then exit. No window.
async function runPackagingSmoke(): Promise<void> {
  await app.whenReady();
  const ptyResult = await runPtySmoke(
    (file, args, options) => pty.spawn(file, args, options),
    '/bin/sh',
    ['-c', `echo ${SMOKE_MARKER}`],
    process.env,
  );
  const sqliteResult = runSqliteSmoke(() => new Database(':memory:'));
  const result = combineSmoke(ptyResult, sqliteResult);
  console.log(JSON.stringify({ packagingSmoke: result }));
  app.exit(result.ok ? 0 : 1);
}

if (process.env.SEH_PACKAGING_SMOKE === '1') {
  void runPackagingSmoke();
} else {
  const isPrimary = ensureSingleInstance(app, () => {
    mainWindow = showMainWindow(mainWindow, createWindow);
  });

  if (isPrimary) {
    void bootstrap();
  }
}
