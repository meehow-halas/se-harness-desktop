# Architecture

Layout is taken from `src/` directories and imports. Items marked Unverified were not traced in code.

## Processes

| Layer | Path | Built by | Role |
|-------|------|----------|------|
| Main | `src/main/` | `tsc -p tsconfig.main.json` to `dist/main/` | Electron main process. Owns the database, tmux sessions, status server, usage, notifications, tray, IPC handlers. Entry: `src/main/main.ts` (`package.json` `main`: `dist/main/main.js`). |
| Preload | `src/preload/preload.ts` | `scripts/build-preload.mjs` (esbuild) to `dist/preload/preload.js` | Sandboxed preload. Bridges IPC to the renderer. Bundled into one file because sandboxed preloads can only `require('electron')`. |
| Shared | `src/shared/` | Compiled into main and bundled into preload and renderer | Types and IPC channel names used by all three. `src/shared/api.ts` holds the `IPC` channel map ("Channel names and the bridge shape live here only"). |
| Renderer | `src/renderer/` | Vite (`vite.config.mts`, root `src/renderer`) to `dist/renderer/` | React UI. Loaded from `file://` (`base: './'`). |

Main creates the window with `win.loadFile(.../renderer/index.html)` (`src/main/main.ts`).

### Renderer modules

Directories under `src/renderer/`: `app/` (quit, close hint, lifecycle banners), `projects/` (canvas, tree, command palette, project views), `sessions/` (session tiles, history search, lost view), `terminal/` (xterm view, key chords, screen reader), `status/` (status badges, needs-input, announcements), `settings/` (general, harnesses, prices, notifications, theme), `cost/` (cost summary and formatting), `ui/` (shared controls on React Aria Components, see `src/renderer/ui`), `styles/` (CSS and tokens).

## Main process modules

| Directory | Responsibility |
|-----------|----------------|
| `src/main/db/` | SQLite store. `database.ts` opens the DB with `better-sqlite3`; `migrate.ts` and `migrations.ts` run schema migrations; `keyValueStore.ts` stores key/value settings. Main opens `seh.db` in Electron's `userData` directory (`src/main/main.ts`). |
| `src/main/sessions/` | Session backend. `tmuxServer.ts` wraps the tmux CLI on the app's own server (`tmux -L <socket>`, argv only, no shell). `sessionService.ts` starts sessions and puts the `sehd` bin dir first on their PATH. `sessionStore.ts` and `outputStore.ts` persist records and output. `attach.ts` attaches terminal views. `archiveFlow.ts` handles archive and restore. |
| `src/main/harness/` | Harness profiles (`profiles.ts`), CLI resolution and args (`resolve.ts`, `argTemplates.ts`), version probing against tmux and harness CLIs (`probe.ts`, `versions.ts`), and `service.ts`, which gates session start on tmux 3.4. |
| `src/main/status/` | Status. `adapters.ts` and `adapterConfig.ts` read the per-harness adapter definitions in `resources/adapters/`. `server.ts` is the status socket (idle timeout 5 s); `router.ts` routes hook messages; `monitor.ts` applies the idle rule for Claude Code and Cursor sessions (60 s without a hook event and no pane activity). `aggregate.ts` rolls status up to workspace and project. `cursorHooks*.ts` manage Cursor hook installation. `unread.ts`, `tokenStore.ts`, `publish.ts`, `summary.ts`. |
| `src/main/usage/` | Usage and cost. `recorder.ts` records usage per session; `pricing.ts` is a pure price table and cost function (`null` cost for an unpriced model, never zero); `priceFile.ts` loads `resources/pricing/<version>.json`; `overrides.ts` for user price overrides; `claudeTurns.ts`, `claudeStatusline.ts`, `userStatusline.ts` read Claude Code data; `ompEstimate.ts` gives a rough omp estimate; `usageStore.ts` and `costQueries.ts` query it. |
| `src/main/notify/` | Desktop notifications (`notifier.ts`, `delivery.ts`, `content.ts`), tray icons and tray model (`trayIcons.ts`, `trayModel.ts`), notification open requests (`openRequest.ts`). |
| `src/main/orchestration/` | Agents that start child sessions. `commands.ts` handles `sehd` commands; `turns.ts` tracks turn ends; `wake.ts` wakes a waiting parent; `agentLinks.ts` stores parent/child links. |
| `src/main/projects/` | Projects and archive (`projectStore.ts`, `archiveList.ts`, `archiveRestore.ts`, `hardDelete.ts`, `directoryPicker.ts`). |
| `src/main/lifecycle/` | Quit and shutdown, close hint, keep-awake, window state, startup report, system quit. |
| `src/main/ipc.ts`, `src/main/*/ipc.ts` | IPC handlers registered per feature. |

## Helper binaries and resources

| Path | What it is |
|------|------------|
| `resources/bin/sehd` | Bash CLI for agents running inside a seh session (orchestration). It sends one request line to the status socket with a session token (`SEHD_TOKEN`, `SEHD_SOCKET` from the session env) and prints JSON. Exit codes: 0 ok, 1 refused or app error, 2 usage, 3 not in a seh session or no reply. Uses `nc -U`. The app decides the caller from the token. |
| `resources/status/sehd-hook` | Hook helper for harness events (`sehd-hook <harness> <event>`), sends to the status socket. Harness name is `claude` or `omp` (`src/main/main.ts`). |
| `resources/status/omp-hook.ts` | omp hook script. Unverified: how omp loads it. |
| `resources/status/claude-statusline.sh` | Claude Code statusline helper. |
| `resources/adapters/{claude-code,omp,cursor}.json` | Per-harness adapter definitions used by `src/main/status/adapters.ts`. |
| `resources/pricing/<date>.json` | Price table, loaded by `src/main/usage/priceFile.ts`. |

Packaged builds keep the helpers outside `app.asar` through the `asarUnpack` list in `package.json` (`sehd-hook`, `sehd`, `omp-hook.ts`, `claude-statusline.sh`, `node-pty`). `src/main/status/paths.ts` resolves them.

## Data flow in brief

1. The renderer calls the main process through the preload bridge on channels from `src/shared/api.ts`.
2. Main starts a harness in a tmux session on the app's tmux server. Session PATH includes `resources/bin`, so `sehd` is available to agents.
3. Harness hooks and `sehd` send messages to the status socket. The router updates status and usage.
4. Main persists to SQLite, and pushes updates to the renderer.

Step 4 "pushes updates" and the exact event names: Unverified (not traced in this pass).

## Scripts

`scripts/` holds build and check helpers used by `package.json` scripts: `build-preload.mjs`, `fix-spawn-helper.mjs`, `check-electron-dist.mjs`, `check-packaged.mjs`, `smoke-packaged.mjs`, `release-tag.mjs`, and `lib/packaged-checks.mjs`. Commands are in [Development](development.md).
