---
id: 007-background-run-and-app-exit
title: Background run and app exit
status: done
type: feature
depends: [006-terminal-view-and-session-actions, 008-status-endpoint, 009-claude-code-and-omp-status-adapters]
relates: [012-notifications-badge-and-tray]
tracker:
ui: true
---

# Background run and app exit

> **WiP (Linux):** Linux support is deferred (user decision 2026-12-04): its requirements and criteria in this task are not tracked as open work until the topic is taken up again. Requirements and code are unchanged.

## Abstract

The core promise of the app is that agents keep working while the user is not looking. This feature makes the app keep running when its last window closes, lets the user choose on quit whether sessions stay in the background or end, reattaches to surviving sessions after the app restarts, and offers an opt-in to keep the system awake while agents work.

## Requirements

- Closing a session view, switching workspace or project, closing the window or minimizing never stops a harness process (hard requirement).
- Closing the last window does not quit the app: it stays in the dock (macOS) or tray (Linux) and keeps tracking statuses; reopening shows the window again. Quitting happens only through an explicit Quit.
- On Quit, the app asks: "Leave sessions in background" or "End all sessions". "End all" ends the harness process of every live app session as End session does (005, 006): the tmux pane is kept (dead pane) and each session ends as `exited` with reason `killed`; the session list on the app's tmux socket does not change until the user deletes a session (014). "Leave" detaches only.
- On app start, sessions that still exist on the app's tmux server are shown as live and reattach on open; their status is `unknown` until a status event arrives. Sessions that no longer exist are `exited` (reconciliation in 005).
- Setting (off by default, stored in the 001 `settings` table): while any session is `working`, prevent idle system sleep (`powerSaveBlocker`, `prevent-app-suspension`). The setting text says it does not prevent sleep on lid close.
- Minimal tray icon on Linux so the app is reachable with no window; richer tray content is 012.

## Acceptance criteria

- Closing the last window leaves the app running and sessions working; clicking the dock icon (macOS) or tray (Linux) reopens it.
- Quit → "Leave sessions in background" → after restart, earlier sessions are listed, reattach and show their current screen.
- Quit → "End all sessions" → the harness process of every live session ends; each tmux pane is kept (dead pane, status `killed`), and the session list on the app's tmux socket is unchanged until the user deletes a session (014).
- With the setting on and a session `working`, a no-idle-sleep assertion is active; it is released when no session is `working` or the setting is turned off. With the setting off, no assertion is created.
- Reattached sessions show `unknown` until their first status event.
- UX: Closing the last window while sessions are live shows no error and no quit prompt; the app stays in the dock (macOS) or tray (Linux) and sessions keep running.
- UX: The first window close shows a one-time Dialog "Sessions keep running" with buttons "Cancel" and "Close window" (initial focus); it is not shown again after it was shown once (persisted in UI state).
- UX: The Linux tray icon has the tooltip "<app name>" and a native menu with exactly "Show window" and "Quit". (Superseded by 012, which adds the sessions needing attention above these items.)
- UX: Quit with at least one live (starting or running) session opens a Dialog titled "Quit <app name>?" with buttons, left to right, "Cancel", "End all sessions", "Leave sessions in background"; initial focus is on "Leave sessions in background".
- UX: The Quit dialog states the number of running sessions and the consequence of each option (Leave: sessions keep running, open the app again to continue; End all: stops all <n> sessions, output stays readable read-only).
- UX: "End all sessions" uses the destructive token and its label is text, not colour alone; there is no second confirmation.
- UX: Esc or "Cancel" in the Quit dialog closes it and the app keeps running with all sessions untouched.
- UX: Quit with no live session exits at once, without a dialog.
- UX: While Leave or End all is processing, the dialog buttons are disabled, the dialog shows "Leaving sessions in background…" or "Ending <n> sessions…", and has `aria-busy`.
- UX: When End all fails for some sessions, a Banner "Could not end <k> of <n> sessions. <reason>" with "Try again" is shown and the app does not quit.
- UX: After a restart, restored sessions are listed with their stored thumbnail and a Badge "Unknown" (tooltip "Waiting for the first status update") until the first status event; no modal and no blocking spinner is shown.
- UX: One dismissible info Banner per start reads "Restored <n> session(s). <m> ended while the app was closed." (second sentence only when m > 0), has a "Dismiss" button, and is not persisted.
- UX: When tmux is unreachable (not "no server"), a Banner "Could not check background sessions. <reason>" with "Retry" is shown.
- UX: The reopened window restores project, workspace and column width, and lands on the canvas, not in a terminal view.
- UX: Settings > General (created by 006, the first section) holds, added by this feature, a native checkbox "Keep the system awake while agents are working", unchecked by default, with the description "Prevents the system from sleeping when idle while any session is working. Does not prevent sleep when you close the lid."; a change is saved immediately with no Save button, and on failure it reverts and shows "Could not save this setting. Try again."
- UX: The status line (`role="status"`) under the setting reads "Currently keeping the system awake." while the assertion is active, "Not active: no session is working." when the setting is on and no session is working, nothing when the setting is off, and "Could not keep the system awake." when the assertion cannot start.
- UX: On macOS, Cmd+W closes the window and the app stays in the Dock; Cmd+Q opens the Quit flow. No Quit shortcut exists on Linux (menu and tray only).
- UX: All new controls (dialogs, buttons, checkbox, Banner actions, tray menu) are operable by keyboard with a visible focus indicator, and targets are at least 24 px.

## Architectural decisions

- Persistence across app exit comes from tmux (005); the app holds no process state that must survive.
- The sleep blocker depends on `working` status, which arrives with 009/010; until then the setting is present but inert. This is acceptable and not a reason to reorder tasks.
- No "Paused" state (requirements.md §5).

## UX/UI decisions

- **Option names.** "Leave sessions in background" and "End all sessions", as in the requirements. Quit with no live session exits at once, without a dialog.
- **Quit shortcuts.** macOS: Cmd+Q quits through the dialog, Cmd+W closes the window (app stays in the Dock). Linux: no Quit shortcut (menu and tray only); the 006 D9 chord list is unchanged.
- **Quit dialog** (only with a live session: starting or running). Title "Quit <app name>?". Body: "<n> session(s) running." then "Leave sessions in background: sessions keep running; open the app again to continue." and "End all sessions: stops all <n> sessions. Their output stays readable (read-only)." Buttons left to right: "Cancel", "End all sessions" (destructive by token and by text), "Leave sessions in background" (primary, initial focus). Esc = Cancel. No second confirmation. Initial focus on the non-destructive primary action deviates from 006 D13 (there: focus on the safe choice in destructive dialogs); here the safe choice is Leave and it is also the primary one, and Cancel stays one Esc away.
- **Progress and failure.** While processing, buttons are disabled and the dialog shows "Leaving sessions in background…" or "Ending <n> sessions…" with `aria-busy`. End all failure: Banner "Could not end <k> of <n> sessions. <reason>" with "Try again"; the app does not quit.
- **System-initiated quit** (logout, shutdown): no dialog, behaves as Leave.
- **Closing the last window.** No harness is touched and status tracking continues. macOS: Dock click reopens the window. Linux: tray click opens or focuses it. The window returns to the canvas.
- **First close.** One-time Dialog "Sessions keep running": "Closing the window does not stop your sessions. The app stays in the <dock / tray>. To stop the app, use Quit in the <app menu / tray menu>." Buttons "Cancel" and "Close window" (initial focus). Shown once, persisted in the UI state from 001.
- **Single instance.** Launching the app again while it runs shows the existing window. Specified in 001 (requirement and acceptance criterion).
- **Linux tray.** Icon with tooltip "<app name>" and a native menu with only "Show window" and "Quit"; monochrome, no status (012 replaces it).
- **Reattach after restart.** Restored sessions appear normally with the stored thumbnail; the status Badge is "Unknown" with the tooltip "Waiting for the first status update" until a status event arrives (in the 011 slot until 011 takes over). No modal, no blocking spinner; the tree and canvas use the 004 loading state until the state is known. One dismissible info Banner per start: "Restored <n> session(s). <m> ended while the app was closed." (second sentence only when m > 0), "Dismiss", not persisted. Missing sessions show exited/lost per 005 and 006 D15. tmux unreachable (not "no server"): Banner "Could not check background sessions. <reason>" with "Retry". Missing or old tmux keeps the 003 D4 banner.
- **Reopened window.** Restores project, workspace and column width; the terminal view is not restored and the window lands on the canvas.
- **Settings > General** (section created by 006, first one; 007 adds this checkbox next to the 006 screen-reader toggle). One native checkbox "Keep the system awake while agents are working", off by default, with the description "Prevents the system from sleeping when idle while any session is working. Does not prevent sleep when you close the lid." Saved immediately (no Save button); on failure it reverts with "Could not save this setting. Try again." Status line (`role="status"`): "Currently keeping the system awake." while active; "Not active: no session is working." when on and none working; no line when off; "Could not keep the system awake." if the assertion cannot start. No global indicator (012 owns the tray).
- **Accessibility.** 003/004 rules apply. Targets at least 24 px (28 preferred). Status never by colour alone. Tokens only. Strings centralized, no i18n library. Dialog text is linked through `aria-describedby`. Progress and Banners are announced politely. No new animation.
- **Reuse.** Button, Dialog, Badge, Banner, Field (003); toast and Tree (004/006). New feature components: QuitDialog, CloseHintDialog, GeneralSettings, RestoredSessionsBanner. Tabs are not used.
