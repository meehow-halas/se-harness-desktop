# Implementation prompt

## Goal

App survives window close, asks on Quit (leave or end all), reattaches after restart, and has an opt-in sleep blocker. Spec: `docs/archive/features/007-background-run-and-app-exit.feature.md`.

## Order

1. Window lifecycle: `window-all-closed` handling, dock reopen, minimal Linux tray (tooltip, menu "Show window" and "Quit" only; 012 replaces this tray menu with the session list above "Show window" and "Quit", so implement the minimal menu here only as the first version and do not treat it as final), one-time "Sessions keep running" dialog on first close (persisted in UI state), macOS Cmd+W closes the window and Cmd+Q opens the Quit flow; the reopened window lands on the canvas.
2. Quit dialog (only with a live session; none → quit at once) and "end all" through the 005 backend (End session for each live session: harness process ends, tmux pane kept as dead pane, no tmux session removed), progress and partial-failure Banner; system-initiated quit (logout, shutdown) behaves as Leave without a dialog.
3. Startup reattach and `unknown` status for surviving sessions; the per-start "Restored <n> session(s)…" Banner and the "Could not check background sessions" Banner when tmux is unreachable.
4. Settings > General (section created by 006; add to it, do not create it again): the checkbox saved at once, its status line, and `powerSaveBlocker` wiring to session status.
5. Tests: quit paths against a throwaway tmux socket; blocker start/stop driven by status changes.

## New dependencies

None expected.

## Existing code to reuse

- `brainstorming/poc/risk-tests/electron/power-save-blocker.js` — working blocker usage; reference only.
- Session backend (005) and terminal view (006).
- Button, Dialog, Badge, Banner, Field (003); toast and Tree (004/006). New feature components: QuitDialog, CloseHintDialog, GeneralSettings, RestoredSessionsBanner (spec Reuse).

## What not to change

- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
