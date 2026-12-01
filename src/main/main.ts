import { app, BrowserWindow, dialog, ipcMain, nativeTheme } from 'electron';
import path from 'node:path';
import { openDatabase, type Db } from './db/database';
import { KeyValueStore } from './db/keyValueStore';
import { runMigrations } from './db/migrate';
import { importLoginShellEnv } from './env';
import { registerIpc } from './ipc';
import { ensureSingleInstance } from './singleInstance';
import { showMainWindow } from './singleInstance';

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

  mainWindow = createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
  });
}

const isPrimary = ensureSingleInstance(app, () => {
  mainWindow = showMainWindow(mainWindow, createWindow);
});

if (isPrimary) {
  void bootstrap();
}
