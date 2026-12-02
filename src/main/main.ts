import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeTheme, powerMonitor, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { openDatabase, type Db } from './db/database';
import { KeyValueStore } from './db/keyValueStore';
import { runMigrations } from './db/migrate';
import * as pty from 'node-pty';
import { getSessionEnv, importLoginShellEnv } from './env';
import { registerIpc } from './ipc';
import { registerHarnessIpc } from './harness/ipc';
import { ProfileStore } from './harness/profiles';
import { createProbe, loadTestedCursorVersions } from './harness/probe';
import { HarnessService } from './harness/service';
import { registerDirectoryPicker } from './projects/directoryPicker';
import { registerProjectIpc } from './projects/ipc';
import { ProjectStore } from './projects/projectStore';
import { EventLog } from './sessions/eventLog';
import { registerClipboardIpc } from './clipboard';
import { AttachManager } from './sessions/attach';
import { ThumbnailService, ThumbnailStore } from './sessions/thumbnails';
import { registerSessionIpc } from './sessions/ipc';
import { registerArchiveIpc, registerStoredOutputIpc } from './sessions/archiveIpc';
import { registerProjectArchiveIpc } from './projects/archiveProjectIpc';
import { SessionOutputStore } from './sessions/outputStore';
import { SessionService } from './sessions/sessionService';
import { IPC } from '../shared/api';
import { SessionStore } from './sessions/sessionStore';
import { StatusRouter } from './status/router';
import { startStatusServer } from './status/server';
import { claudeStatuslinePath, sehdHookPath } from './status/paths';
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
import { registerCursorHooksIpc } from './status/cursorHooksIpc';
import { parseClaudeAdapterConfig } from './status/adapterConfig';
import { CLAUDE_HOOK_EVENTS, OMP_HOOK_EVENTS, harnessHookArgs, ompHookModulePath } from './status/harnessArgs';
import { TmuxServer } from './sessions/tmuxServer';
import { runPtySmoke, SMOKE_MARKER } from './packagingSmoke';
import { ensureSingleInstance } from './singleInstance';
import { showMainWindow } from './singleInstance';

const TMUX_SOCKET = 'seh';
const EVENT_DRAIN_MS = 1000;
const RECONCILE_MS = 30_000;
const THUMBNAIL_MS = 2_000;

let mainWindow: BrowserWindow | null = null;
let db: Db | null = null;

// process.env-style maps may hold undefined values; the PTY wants strings only.
function definedEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(env)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1000,
    height: 640,
    webPreferences: {
      preload: path.join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });
  void win.loadFile(path.join(__dirname, '../renderer/index.html'));
  return win;
}

async function bootstrap(): Promise<void> {
  await app.whenReady();

  // Follow the OS theme; the renderer switches its colour tokens live (see renderer/theme.ts).
  nativeTheme.themeSource = 'system';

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
  registerIpc(ipcMain, {
    uiState,
    settings: new KeyValueStore(db, 'settings'),
  });
  app.on('will-quit', () => db?.close());

  // Harness profiles (003): built-ins on first start, paths and versions probed on start.
  const projects = new ProjectStore(db);
  const profiles = new ProfileStore(db, projects);
  const harness = new HarnessService(
    profiles,
    createProbe(() => process.env.PATH ?? ''),
    loadTestedCursorVersions(path.join(app.getAppPath(), 'resources', 'adapters', 'cursor.json')),
  );
  registerHarnessIpc(ipcMain, harness);
  registerProjectIpc(ipcMain, projects);
  registerCursorHooksIpc(ipcMain, new KeyValueStore(db, 'settings'));
  registerDirectoryPicker(ipcMain, dialog);
  await harness.seedBuiltIns();
  void harness.refreshAll();

  // Harness sessions in tmux (005): dedicated server socket, events from hooks, reconciliation timers.
  const events = new EventLog(path.join(app.getPath('userData'), 'tmux-events.log'));
  events.skipExisting();
  const tmux = new TmuxServer(TMUX_SOCKET);
  // Status endpoint (008): one socket for every session's hooks; each session has its own token (in memory only).
  const statusRouter = new StatusRouter({ log: (line) => console.warn(line) });
  const statusSocket = path.join(app.getPath('userData'), 'run', 'status.sock');
  const hookPath = sehdHookPath(app.isPackaged, app.getAppPath(), process.resourcesPath);
  await startStatusServer(statusRouter, statusSocket).catch((err: unknown) => console.warn('Status endpoint did not start:', err));
  // Session status (009): hook events → status per session, published to the window on sessions:status.
  const claudeConfig = parseClaudeAdapterConfig(
    fs.readFileSync(path.join(app.getAppPath(), 'resources', 'adapters', 'claude-code.json'), 'utf8'),
  );
  // The summary (011) is created after the sessions service; status changes reach it through this closure.
  let summary: StatusSummary | null = null;
  const sendStatus = publishToWindow((channel, payload) => mainWindow?.webContents.send(channel, payload));
  const statusStore = new SessionStatusStore((change) => {
    sendStatus(change);
    summary?.onStatusChanged(change.sessionId);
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
  const ompModule = ompHookModulePath(app.isPackaged, app.getAppPath(), process.resourcesPath);
  const sessions = new SessionService({
    store: new SessionStore(db),
    tmux,
    events,
    profiles,
    projects,
    guard: () => harness.tmuxGuard(),
    baseEnv: getSessionEnv,
    // Scrollback is stored when a session ends (014), from its dead pane. Best effort: a failure keeps no copy.
    onEnded: (sessionId) => {
      const ended = sessions.get(sessionId);
      if (!ended) return;
      void tmux
        .capture(ended.tmuxName, true)
        .then((text) => sessionOutput.save(sessionId, text, new Date().toISOString()))
        .catch((err: unknown) => console.warn(`Could not store the output of ${sessionId}:`, err));
    },
    status: {
      environment: (sessionId) => ({
        SEHD_TOKEN: statusRouter.issueToken(sessionId),
        SEHD_SOCKET: statusSocket,
        SEHD_HOOK: hookPath,
      }),
      invalidate: (sessionId) => {
        statusRouter.invalidateSession(sessionId);
        monitor.ended(sessionId);
      },
      harnessArgs: (builtIn) =>
        harnessHookArgs(
          builtIn,
          ompModule,
          builtIn === 'claude-code'
            ? { helperPath: claudeStatuslinePath(app.isPackaged, app.getAppPath(), process.resourcesPath), userCommand: readUserStatuslineCommand(app.getPath('home')) }
            : undefined,
        ),
      started: (sessionId, builtIn, provider) => monitor.started(sessionId, builtIn ?? '', provider),
    },
  });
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
  // Tile thumbnails (006): refreshed every 2 s while the window is visible; changes go to the window.
  const thumbs = new ThumbnailService({
    tmux,
    store: new ThumbnailStore(db),
    now: () => new Date().toISOString(),
  });
  registerSessionIpc(ipcMain, sessions, attach, thumbs);
  // Soft delete (014): scrollback stored first, then the tmux session removed, then the session is marked deleted.
  const sessionStore = new SessionStore(db);
  const sessionOutput = new SessionOutputStore(db);
  // Workspace and project delete (014): the same steps per session; the project removal is one transaction.
  const archiveFlow = {
    end: (id: string) => sessions.end(id),
    softDelete: (id: string, at: string) => sessionStore.softDelete(id, at),
    output: sessionOutput,
    capture: (name: string) => tmux.capture(name, true).then((t) => t, () => null),
    removeTmux: (name: string) => tmux.killSession(name).then(() => undefined),
  };
  registerProjectArchiveIpc(ipcMain, {
    db,
    projects,
    sessionsOf: (workspaceId) => sessions.list(workspaceId),
    flow: archiveFlow,
    profileBuiltIn: (profileId) => profiles.get(profileId)?.builtIn ?? null,
    now: () => new Date().toISOString(),
  });
  registerStoredOutputIpc(ipcMain, sessionOutput);
  registerArchiveIpc(ipcMain, {
    get: (id) => sessions.get(id),
    end: (id) => sessions.end(id),
    softDelete: (id, at) => sessionStore.softDelete(id, at),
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
      save: (ids) => uiState.set(UNREAD_KEY, [...ids]),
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
  statusRouter.subscribe('claude', 'Stop', (d) => claudeTurns.onStop(d.sessionId));
  statusRouter.subscribe('claude', 'statusline', (d) => claudeTurns.onStatusline(d.sessionId, d.payload));
  // omp usage (013): agent_start … agent_end is one turn; the estimate is written at agent_end.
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
  statusRouter.subscribe('omp', 'agent_end', (d) => void omp.onAgentEnd(d.sessionId));
  // Price overrides (013 Q5, Q7): kept in settings, so they survive a restart and a reload of the shipped table.
  const settingsStore = new KeyValueStore(db, 'settings');
  registerOverridesIpc(ipcMain, {
    shipped: () => priceTable,
    getList: () => parseOverrides(settingsStore.get(OVERRIDES_KEY, [])),
    setList: (list) => settingsStore.set(OVERRIDES_KEY, list.map((o) => ({ ...o }))),
    store: usageStore,
  });
  registerClipboardIpc(ipcMain, clipboard);
  ipcMain.handle(IPC.appAccessibilityEnabled, () => app.accessibilitySupportEnabled);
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
  setInterval(() => {
    if (!mainWindow?.isVisible()) return;
    thumbs
      .tick()
      .then((updates) => {
        for (const update of updates) mainWindow?.webContents.send(IPC.sessionThumbnail, update);
      })
      .catch((err: unknown) => console.warn('Thumbnail refresh failed:', err));
  }, THUMBNAIL_MS);
  app.on('will-quit', () => attach.close());
  const reconcile = (): void => {
    sessions.reconcile().catch((err: unknown) => console.warn('Session reconciliation failed:', err));
  };
  reconcile();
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
        if (sessions.statesFingerprint() !== states) mainWindow?.webContents.send(IPC.sessionsChanged);
      });
  };
  setInterval(drainAndNotify, EVENT_DRAIN_MS);
  const reconcileAndStore = (): void => {
    const states = sessions.statesFingerprint();
    const before = sessions.runningPanes();
    sessions
      .reconcile()
      .then(() => storeEnded(before))
      .catch((err: unknown) => console.warn('Session reconciliation failed:', err))
      .finally(() => {
        if (sessions.statesFingerprint() !== states) mainWindow?.webContents.send(IPC.sessionsChanged);
      });
  };
  setInterval(reconcileAndStore, RECONCILE_MS);
  powerMonitor.on('resume', reconcileAndStore);
  // On quit every running session's screen is stored once, then the app quits (006: on app exit).
  let screensStored = false;
  app.on('before-quit', (event) => {
    if (screensStored) return;
    event.preventDefault();
    Promise.all(sessions.runningPanes().map((pane) => thumbs.captureNow(pane).catch(() => null)))
      .catch(() => undefined)
      .finally(() => {
        screensStored = true;
        app.quit();
      });
  });

  mainWindow = createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
  });
}

// Packaging smoke mode: prove that a PTY works inside the packed app, then exit. No window, no database.
async function runPackagingSmoke(): Promise<void> {
  await app.whenReady();
  const result = await runPtySmoke(
    (file, args, options) => pty.spawn(file, args, options),
    '/bin/sh',
    ['-c', `echo ${SMOKE_MARKER}`],
    process.env,
  );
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
