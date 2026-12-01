import { app, BrowserWindow, dialog, ipcMain, nativeTheme, powerMonitor } from 'electron';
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
import { SessionService } from './sessions/sessionService';
import { SessionStore } from './sessions/sessionStore';
import { TmuxServer } from './sessions/tmuxServer';
import { runPtySmoke, SMOKE_MARKER } from './packagingSmoke';
import { ensureSingleInstance } from './singleInstance';
import { showMainWindow } from './singleInstance';

const TMUX_SOCKET = 'seh';
const EVENT_DRAIN_MS = 1000;
const RECONCILE_MS = 30_000;

let mainWindow: BrowserWindow | null = null;
let db: Db | null = null;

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

  registerIpc(ipcMain, {
    uiState: new KeyValueStore(db, 'ui_state'),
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
  registerDirectoryPicker(ipcMain, dialog);
  await harness.seedBuiltIns();
  void harness.refreshAll();

  // Harness sessions in tmux (005): dedicated server socket, events from hooks, reconciliation timers.
  const events = new EventLog(path.join(app.getPath('userData'), 'tmux-events.log'));
  events.skipExisting();
  const sessions = new SessionService({
    store: new SessionStore(db),
    tmux: new TmuxServer(TMUX_SOCKET),
    events,
    profiles,
    projects,
    guard: () => harness.tmuxGuard(),
    baseEnv: getSessionEnv,
  });
  const reconcile = (): void => {
    sessions.reconcile().catch((err: unknown) => console.warn('Session reconciliation failed:', err));
  };
  reconcile();
  setInterval(() => {
    try {
      sessions.drainEvents();
    } catch (err) {
      console.warn('Session events failed:', err);
    }
  }, EVENT_DRAIN_MS);
  setInterval(reconcile, RECONCILE_MS);
  powerMonitor.on('resume', reconcile);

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
