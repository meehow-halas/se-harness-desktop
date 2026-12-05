# Implementation prompt

## Goal

Session entity and a tmux backend on a dedicated socket that starts, ends and tracks harness processes, with three-layer `exited` detection. Spec: `docs/archive/features/005-tmux-session-backend.feature.md`.

## Order

1. Migration for sessions (name, status, exit code, exit reason, tmux name, `deleted_at`).
2. tmux server module: socket name, server options, hooks, server start with `stdio: 'ignore'`.
3. Session start/end (End signals the pane process and keeps the tmux session and dead pane, the session ends as `exited` reason `killed`; no `kill-session` or `kill-pane` for End) with the `env` prefix (imported PATH/locale plus the extra variables the caller gives at spawn; the `SEHD_*` names and values are owned and supplied by 008, 005 only passes them through), the tmux guard from 003, `new-session -x/-y` from the caller's viewport size, model and initial prompt from the 003 templates (each quoted as one argument), the generated default name and rename; per-session attach command for the 006 PTY client and `capture-pane` access (screen and full history).
4. `exited` detection: hook events (`pane-died` → exit code, or `killed` after End; `session-closed` → `lost`), client PTY end → `has-session`, reconciliation timer and `powerMonitor` resume; no server → every live session `lost`, never `killed`; an ended session whose tmux session is missing → `lost`.
5. Tests against a real tmux on a throwaway socket (exit code, End keeps the dead pane, End → `killed` with the dead pane kept, kill-session with the server alive → `lost`, ended session removed by hand → `lost` at reconciliation, kill-server → `lost` only, PTY end → `has-session`, env, UTF-8, window size from `-x/-y` before attach, default name per workspace, rename leaves the tmux name unchanged, template values with spaces, quotes and `$` arrive as one argument).

## New dependencies

- `node-pty` 1.1.0 (pinned) if not yet added; used here for the client attach API consumed by 006.

## Existing code to reuse

- `brainstorming/poc/risk-tests/tmux-suite/suite.sh`, `attach.js` — checks for hooks, exit codes, env, `-u`; reference only.
- `brainstorming/poc/risk-tests/tmux-kill-hooks.log` — which hook fires for which kill.
- Profiles and the tmux guard from 003; workspaces from 004.

## What not to change

- The user's default tmux server and `~/.tmux.conf`.
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
