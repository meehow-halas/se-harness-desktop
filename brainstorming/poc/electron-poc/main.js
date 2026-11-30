// PoC (jednorazowy): Electron 45 main — node-pty, better-sqlite3, powiadomienia, pty -> xterm.
const { app, BrowserWindow, ipcMain, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const MODE = process.env.POC_MODE || 'prebuilt';
const OUT = path.join(__dirname, `results-${MODE}.json`);
const results = { mode: MODE, electron: process.versions.electron, node: process.versions.node, abi: process.versions.modules, tests: {} };
const rec = (k, v) => { results.tests[k] = v; console.log('[poc]', k, JSON.stringify(v)); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ptyProc = null;
let win = null;

function finish() {
  const shot = win && !win.isDestroyed() ? win.webContents.capturePage() : null;
  const write = async () => {
    if (shot) { const img = await shot; fs.writeFileSync(path.join(__dirname, `screenshot-${MODE}.png`), img.toPNG()); }
    fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
    app.quit();
  };
  write().catch((e) => { console.error(e); app.quit(); });
}

app.whenReady().then(async () => {
  // 1. node-pty w main (bezpośrednio, bez tmux)
  try {
    const pty = require('node-pty');
    const p = pty.spawn('/bin/sh', ['-c', 'read x; echo PTY_GOT_$x'], { name: 'xterm-256color', cols: 80, rows: 24, cwd: __dirname, env: process.env });
    let out = '';
    p.onData((d) => (out += d));
    p.write('abc\r');
    await wait(800);
    rec('1a_node_pty_main', { loaded: true, pid: p.pid, io_ok: out.includes('PTY_GOT_abc') });
  } catch (e) { rec('1a_node_pty_main', { loaded: false, error: String(e.message || e).slice(0, 300) }); }

  // 2. better-sqlite3 w main
  try {
    const Database = require('better-sqlite3');
    const db = new Database(path.join(__dirname, 'data', `poc-${MODE}.db`));
    db.exec('CREATE TABLE IF NOT EXISTS t(id INTEGER PRIMARY KEY, v TEXT); DELETE FROM t;');
    db.prepare('INSERT INTO t(v) VALUES (?)').run('hello');
    const row = db.prepare('SELECT v FROM t').get();
    db.close();
    rec('2_better_sqlite3_main', { loaded: true, readBack: row.v, ok: row.v === 'hello' });
  } catch (e) { rec('2_better_sqlite3_main', { loaded: false, error: String(e.message || e).slice(0, 300) }); }

  // 11. powiadomienia i badge
  try {
    const supported = Notification.isSupported();
    const badgeRet = app.setBadgeCount(1);
    const badgeNow = app.getBadgeCount();
    let dock = null;
    if (app.dock) { app.dock.setBadge('1'); dock = app.dock.getBadge(); }
    const n = new Notification({ title: 'PoC', body: 'test' });
    const evt = await new Promise((resolve) => {
      const t = setTimeout(() => resolve('timeout-no-show-or-failed'), 3000);
      n.on('show', () => { clearTimeout(t); resolve('show'); });
      n.on('failed', (_e, err) => { clearTimeout(t); resolve('failed: ' + err); });
      n.show();
    });
    rec('11_notifications_badge', { supported, setBadgeCountReturn: badgeRet, badgeCount: badgeNow, dockBadge: dock, notificationEvent: evt });
  } catch (e) { rec('11_notifications_badge', { error: String(e.message || e).slice(0, 300) }); }

  // 3. okno xterm + pty (tmux w PTY) — renderer wykonuje testy
  const pty = require('node-pty');
  const TMUX = process.env.POC_TMUX || '/opt/homebrew/bin/tmux';
  const args = ['-L', 'poc-electron', 'new-session', '-A', '-s', 'e1', '-x', '100', '-y', '30'];
  try { ptyProc = pty.spawn(TMUX, args, { name: 'xterm-256color', cols: 100, rows: 30, cwd: __dirname, env: process.env }); } catch (e) { rec('4_pty_tmux_spawn', { ok: false, error: String(e.message || e) }); finish(); return; }
  ptyProc.onData((d) => win && !win.isDestroyed() && win.webContents.send('pty-data', d));
  ptyProc.onExit(({ exitCode }) => rec('4_pty_tmux_exit_in_app', { exitCode }));
  rec('4_pty_tmux_spawn', { ok: true, pid: ptyProc.pid, args: args.join(' ') });

  ipcMain.on('pty-write', (_e, d) => ptyProc && ptyProc.write(d));
  ipcMain.on('pty-resize', (_e, c, r) => ptyProc && ptyProc.resize(c, r));
  ipcMain.on('report', (_e, k, v) => rec(k, v));
  ipcMain.on('done', () => finish());

  win = new BrowserWindow({ width: 1000, height: 640, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  setTimeout(() => { rec('timeout', 'renderer did not finish in 60s'); finish(); }, 60000);
});

app.on('window-all-closed', () => { /* PoC: nie kończymy */ });
