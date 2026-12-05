---
id: 005-tmux-session-backend
title: tmux session backend
status: done
type: feature
depends: [003-harness-profiles, 004-projects-and-workspaces]
relates: [006-terminal-view-and-session-actions, 007-background-run-and-app-exit, 008-status-endpoint]
tracker:
ui: false
---

# tmux session backend

## Abstract

Each session is one harness process running in tmux on the app's own tmux server, so agents keep working when the view, the window or the whole app is closed. This feature owns the session entity, starting and ending harness processes in tmux, and detecting when a process has exited, including after a tmux server kill or a system restart. The terminal UI is in 006.

## Requirements

- Session: belongs to a workspace; harness pre-filled from the workspace (user may change); working directory from the workspace; optional model when the profile supports it; optional initial prompt (016); name.
- Model and initial prompt reach the harness through the 003 profile templates; each substituted value is quoted in the tmux shell command so it arrives as one unchanged argument (no shell expansion). A value without a template is not passed.
- Session name: stored with the session and editable after start (the change is stored). When none is given at start, the default is generated as "<harness name> <n>", numbered per workspace (for example "Claude Code 1", "Claude Code 2"). Names need not be unique within a workspace. The name is not the tmux session name; renaming does not touch tmux.
- A new session is created with `new-session -x <cols> -y <rows>` set from the viewport size given by the caller (006).
- All sessions run on a dedicated tmux server (`tmux -L <app socket name>`), never on the user's default server, with `remain-on-exit on`, `mouse on`, `history-limit 50000`, `status off`, `set-clipboard external` (default; must not be `on`), `window-size latest` (set by the app), and hooks `pane-died` and `session-closed` reporting to the app.
- The first command that starts the tmux server runs with `stdio: 'ignore'`.
- Session environment is passed by an `env VAR=… <cmd>` prefix in the session command (not `new-session -e`); it includes the imported PATH/locale from 001 and the extra variables the caller gives at spawn. The status variables `SEHD_TOKEN`, `SEHD_SOCKET` and `SEHD_HOOK` are one such set: 008 owns their names and per-session values and gives them at spawn; 005 only passes them into the session environment and does not depend on 008 for them. Because they include the token, they are the exception to the `env` prefix: they travel in the tmux client's environment, `update-environment` copies them into the new session, they are removed from the server's global environment, and attach uses `-E`.
- Session start is refused when the tmux guard from 003 says tmux is missing or < 3.4.
- End session: kills the harness process only (a signal to the pane process, `#{pane_pid}`); the tmux session and its pane are kept (`remain-on-exit on`), so the dead pane, its scroll and history search stay available (006). End session never runs `kill-session`, and not `kill-pane` (it removes the pane even with `remain-on-exit`). The session ends as `exited` with reason `killed` through `pane-died` (the app records that it sent the signal). The tmux session is removed only when the session is deleted (014), after its scrollback is stored.
- `exited` detection, three layers: `pane-died` → `exited` with exit code (reason `killed` after End session); `session-closed` → `exited` with reason `lost`, no code (the tmux session and its pane are gone, whether the server still runs or not); reconciliation (`list-sessions`) at app start, after system resume, every 30 s, and when the PTY client of the open view (006) ends (`has-session` for that session) → missing session → `exited` with reason `lost`.
- Tmux server missing at reconciliation: every session that has not ended becomes `exited` with reason `lost`, never `killed`, also when a `session-closed` event arrived for it.
- A session is `killed` only while its dead pane is kept (End session). A session whose tmux session no longer exists is `lost`: reconciliation also marks an ended session (`exited` with code, or `killed`) whose tmux session is missing as `lost`, because there is no pane left to show (006 shows it without a terminal, with its last stored thumbnail).
- The backend exposes, per session, an attach command for the PTY client (006) and `capture-pane` access (screen and full history) for other features.
- Sessions persist in the database with their tmux session name; the app never touches tmux sessions it did not create.

## Acceptance criteria

- A started session appears in `tmux -L <app socket> ls` and not on the default server.
- The server options listed above are set (`show-options -g`).
- A harness that exits with code 7 ends as `exited` with code 7.
- `tmux kill-session` on a session, with the tmux server still running, ends it as `exited`, reason `lost` (its pane is gone).
- An ended session whose tmux session is removed by hand is shown as `lost` after the next reconciliation.
- `tmux kill-server` ends all sessions as `exited`, reason `lost` (never `killed`, also when `session-closed` events arrived), within 30 s, and at next app start.
- End session stops the harness process and ends the session as `exited`, reason `killed`; the tmux session is still listed (`tmux -L <app socket> ls`), its pane is dead (`#{pane_dead}` = 1) and `capture-pane` still returns its output.
- When the PTY client of the open view ends and its tmux session no longer exists, the session ends as `exited`, reason `lost`, without waiting for the 30 s timer.
- An env variable given to a session is visible inside its process; non-ASCII output is not replaced with `_` when attached with `-u`.
- With tmux 3.3 (stubbed), session start is refused.
- A session started with a model and an initial prompt that contain spaces, quotes and `$` passes each as one unchanged argument (checked with a stub harness that prints its argv).
- A session started without a name gets "<harness name> <n>" with n numbered per workspace; a session started with a name keeps it.
- Renaming a session stores the new name (still there after app restart) and leaves its tmux session name unchanged; two sessions in one workspace may have the same name.
- A session started with a given size (for example 132x41) has `tmux display -p '#{window_width}x#{window_height}'` equal to that size before any client attaches.
- A tmux session on the user's default server and a session created by hand on the app's socket are left untouched by session start, end and reconciliation: they are still listed and never killed or recorded as app sessions.

## Architectural decisions

- tmux (not a custom daemon, not resume flags) for persistence (requirements.md §10 B rejected 2026-11-30).
- Plain `attach` in a PTY, not control mode `-CC` (feasibility.md PoC pt 4).
- tmux activity/silence/bell heuristics are out of v1 (requirements.md §5). tmux is the session store and the source of `window_activity` and `capture-pane` for thumbnails (006) and the dialog check (009, 010).
- End session stops the process, not the tmux session (user decision Q5): the kept dead pane gives scroll and history search after End; `kill-session` and `kill-pane` would remove it.
- Sessions do not survive a system restart; they are marked `exited` (resume is post-v1).
