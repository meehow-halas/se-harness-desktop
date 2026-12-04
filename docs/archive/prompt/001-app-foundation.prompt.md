# Implementation prompt

## Goal

A runnable Electron 45 + React app with a typed preload bridge, a migrated SQLite database in `userData`, and the login-shell environment imported at startup. Spec: `docs/archive/features/001-app-foundation.feature.md`.

## Order

1. Project scaffold at the repo root: Electron 45 main, preload, React renderer, dev build, `@electron/rebuild` for native modules.
2. IPC bridge: preload exposes named functions only; one sample round trip.
3. Database module: open `better-sqlite3` in `userData`, migration runner with schema version, first migration creating the `ui_state` table (`key` text primary key, `value` JSON) and the `settings` table (same shape, user settings, default per owning feature); one main-process module per table and bridge functions to get and set a key.
4. Environment module: login-shell import of `PATH`, `LANG`, `LC_*`, `LANG` fallback; exported for later features.
5. Single instance: a second launch shows and focuses the existing window (restore if minimized, create it again if it was closed) and its own process exits.
6. Colour tokens: CSS custom properties with a light and a dark value each, defined once in the renderer; the active set follows the OS theme (`nativeTheme`, `prefers-color-scheme`) and switches live; no manual theme choice.
7. Tests for the acceptance criteria (migrations idempotent, failed migration, env import with a stubbed shell, `ui_state` and `settings` values survive restart, theme follows a stubbed OS theme change, second launch exits and focuses the first).

## New dependencies

- `electron` 45.x, `react`, `react-dom`, a renderer bundler of choice.
- `better-sqlite3` 13.2.0 (pinned).
- `shell-env` (ESM only, Node >= 20).
- `@electron/rebuild` 4.2.x (dev).

## Existing code to reuse

- `brainstorming/poc/electron-poc/main.js`, `preload.js` — reference for Electron 45 setup, native module loading; reference only.
- `brainstorming/poc/risk-tests/pack-app/result-open-clean-env.json` — expected env before and after login-shell import.

## What not to change

- `brainstorming/**` — research and PoC record; read only.
- `docs/prd.md`, `harness.config.json`, `.seh/**`.
