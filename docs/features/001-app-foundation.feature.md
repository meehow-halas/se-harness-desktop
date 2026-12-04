---
id: 001-app-foundation
title: App foundation
status: done
type: feature
depends: []
relates: [002-packaging-and-signing, 004-projects-and-workspaces, 006-terminal-view-and-session-actions, 007-background-run-and-app-exit, 012-notifications-badge-and-tray, 016-agent-session-orchestration]
tracker:
ui: false
---

# App foundation

## Abstract

Create the application skeleton every other v1 feature builds on: an Electron main process, a React renderer, a typed IPC bridge, a local SQLite database with migrations, and a correct user environment (PATH, locale) when the app is started from Finder or a desktop launcher. Without it, no session, status or cost feature has a place to live. For software engineers who run several AI agent sessions in parallel (docs/prd.md).

## Requirements

- Electron 45 app with a React renderer. Main and renderer talk only through IPC; the preload exposes named functions with `contextBridge` (no raw `ipcRenderer` in the renderer, `contextIsolation` on, `nodeIntegration` off).
- SQLite through `better-sqlite3` 13.2.0, opened in the main process, stored under the Electron `userData` directory.
- Schema migrations: versioned, applied in order at startup, each applied once; a failed migration leaves the database at the previous version and the app reports the error instead of starting half-migrated.
- At startup, import `PATH`, `LANG` and `LC_*` from the user's login shell (`shell-env`). When no `LANG` results, sessions get `LANG=en_US.UTF-8`. The imported environment is available to later features through one main-process module.
- Native modules (`better-sqlite3`, and later `node-pty`) are rebuilt for Electron with `@electron/rebuild` in the dev setup.
- One main window. Platforms: macOS and Linux (requirements.md §9).
- Single instance: launching the app again while it runs shows the existing window (restored if minimized, focused; created again if the last window was closed, the case of 007). The second launch starts no second instance: its process exits.
- Persisted UI state: a SQLite table `ui_state` (`key` text primary key, `value` JSON), created by a 001 migration, read and written through one main-process module and the preload bridge. Later features keep view state there: 004 (left column width, tree expansion, selection, canvas pan and zoom per project), 006 (dismissed hints, including the copy hint), 007 (the first-close hint; the per-start "Restored" banner is not persisted).
- App settings: a SQLite table `settings` (`key` text primary key, `value` JSON), created by a 001 migration, read and written through one main-process module and the preload bridge; a key never written returns the default given by the feature that owns it. Later features keep user settings there: 006 (screen reader toggle), 007 (keep the system awake), 012 (notification checkboxes), 016 (max child sessions per orchestrator). `ui_state` holds view state only; prices are not settings (013 price table).
- Colour tokens: defined once in the renderer as CSS custom properties, each with a light and a dark value. UI code uses tokens only, no hex literals.
- Theme: v1 follows the operating system theme (Electron `nativeTheme`, CSS `prefers-color-scheme`) and switches live when it changes; there is no manual light / dark choice in v1 (backlog: `docs/backlog/light-dark-system-theme.md`).

## Acceptance criteria

- The app starts on macOS and Linux and shows a React window.
- A renderer call through the preload bridge reaches the main process and returns a value; `window.require` and `ipcRenderer` are not reachable from the renderer.
- On first start the database file is created and migrated to the latest version; a second start applies no migration twice.
- A migration that throws leaves the schema version unchanged and the error is reported.
- Started with a minimal environment (`env -i HOME=… open …` on macOS, equivalent on Linux), the main process has the login-shell `PATH` (CLIs such as `tmux` resolve) and a UTF-8 `LANG`.
- Without `LANG` in the login shell, the session environment exposes `LANG=en_US.UTF-8`.
- With the app running (window open, minimized, or closed with the app still in the dock / tray), a second launch focuses and shows the existing app's window; the second process exits and only one app process remains.
- A value written to `ui_state` under a key through the bridge is returned for that key after an app restart; a key never written returns no value.
- A value written to `settings` under a key through the bridge is returned for that key after an app restart; a key never written returns the owning feature's default.
- With the OS in dark mode the renderer uses the dark token values, in light mode the light ones; changing the OS theme while the app runs switches the tokens without a restart.
- Colour tokens exist as CSS custom properties with a light and a dark value each; the renderer source has no hex colour literals outside the token definitions.

## Architectural decisions

- PTY and database live in the main process, not `utilityProcess` (feasibility.md §6 pt 2: `utilityProcess` with native addons is undocumented).
- `better-sqlite3` instead of `node:sqlite` (not stable in Node 24 bundled with Electron 45).
- `shell-env` style login-shell import instead of relying on `launchctl` (open-risks.md pt 14: Finder start has system PATH only).
- React chosen for the renderer (feasibility.md, decisions 2026-11-30).
- Windows is out of scope for v1.
- User settings live in their own `settings` table, apart from `ui_state` view state, so each setting has one store and one default (consistency review 2026-12-01).
- System theme only in v1; a manual theme switch is parked in the backlog (user decision 2026-12-01).
