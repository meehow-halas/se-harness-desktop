---
id: 009-claude-code-and-omp-status-adapters
title: Claude Code and omp status adapters
status: done
type: feature
depends: [008-status-endpoint]
relates: [003-harness-profiles, 010-cursor-status-adapter, 011-status-display-aggregation-and-unread, 013-usage-collection-and-pricing]
tracker:
ui: false
---

# Claude Code and omp status adapters

## Abstract

To show what each agent is doing, the app maps harness hook events to session statuses. This feature injects hooks per session into Claude Code (through `--settings`) and omp (through `--hook`), without touching user config, and turns their events into `starting`, `working`, `needs_input`, `idle`, `error` and `exited`.

## Requirements

- Status set (requirements.md §5): `starting`, `working`, `needs_input`, `idle`, `error`, `exited`, `unknown`. Spawn sets `starting`.
- Claude Code adapter: per-session `--settings` with `command` hooks calling `sehd-hook claude <event>`:
  - `UserPromptSubmit`, `PreToolUse` → `working`
  - `PermissionRequest` → `needs_input` (required input)
  - `Stop` → `idle` (required input); `SessionEnd` → `exited`.
  - Optional inputs (Q3): `Notification` with `permission_prompt` or `elicitation_dialog` → `needs_input`; `StopFailure` → `error`. Status must not depend on them alone: `needs_input` comes from `PermissionRequest` and `idle` from `Stop`; when an optional event does not fire, the status stays as the required events set it.
  - Fallback (Q3): if a required event never fires in the live check, the status for that case falls back to the screen-pattern detection worded in 010 (`capture-pane -p` poll inside a candidate window, patterns from the adapter config file, match → `needs_input`, no match after 4 s → possible waiting / "Maybe needs input" as 010 D10 and 011); not a tmux activity heuristic (011).
  - Failed turn without `Stop` and `StopFailure` (Q4): a session in `working` moves to `idle` only when for 60 s it receives no hook event and its tmux output does not change (`window_activity` of its pane unchanged) (Q5); it then moves to `idle` with the annotation "may be out of date" (shown by 011); the next hook event clears the annotation.
- omp adapter: per-session `--hook <module>` (a TypeScript module using `pi.on(...)`, not a shell command) calling the helper as `sehd-hook omp <event>`:
  - `agent_start` → `working`; `tool_approval_requested` → `needs_input`
  - `agent_end` with `willContinue !== true` → `idle` (`session_stop` is not an idle marker)
  - `session_shutdown` → `exited`.
- Trust dialog: a Claude Code session in `starting` longer than 10 s → read the screen (`capture-pane -p`); the trust dialog pattern (kept in the adapter config file, not in code) → `needs_input`. This check, the required/optional event split above (`PermissionRequest` → `needs_input`, `Stop` → `idle`, `Notification` / `StopFailure` optional), the Stop fallback and the 60 s idle rule with the tmux output check are the spec the 009 prompt steps implement.
- Adapter config files: patterns and per-harness settings live in `resources/adapters/claude-code.json` and `resources/adapters/omp.json` (same role as 010's `cursor.json`), not in code. 016 adds its empty-input pattern and orchestrator flag to these files.
- Status changes are stored with a timestamp and published to the renderer.
- No user config file (`~/.claude/settings.json`, `~/.omp`) is written; global user hooks may still fire and must not break the adapter.
- The built-in profiles from 003 get status adapter `hooks` with these mappings.
- omp sessions carry the `provider` from their 003 profile (Q6), which 013 stores on omp usage records.

## Acceptance criteria

- An omp subagent's `agent_start`, `agent_end` and `session_shutdown` do not change the session status; its approval requests do.

- With recorded event payloads fed through the endpoint, each mapping above produces the stated status (tests vary the event, not the expected value).
- omp `agent_end` with `willContinue: true` keeps `working`; with `null` or `false` → `idle`.
- A live Claude Code session reports `working` after a prompt, `idle` after the reply, `needs_input` on a permission prompt, `exited` after `/exit`.
- A live omp session in `always-ask` approval mode reports `needs_input` on a tool approval.
- After a session, `~/.claude` and `~/.omp` are byte-identical to before.
- Live check during implementation (Q3): in a live Claude Code session, trigger a permission prompt and a failing turn, and record in the log which hook events fired (`PermissionRequest`, `Notification`, `Stop`, `StopFailure`) with their payload fields. The permission prompt reports `needs_input` and the failing turn ends in `idle` or `error`, never stays `working`; if `PermissionRequest` or `Stop` did not fire, the 010-worded fallback is in place for that case. A failing turn with neither `Stop` nor `StopFailure` shows `idle` with "may be out of date" after 60 s with no hook event and no tmux output change (Q4, Q5); while output keeps changing it stays `working`.
- A Claude Code session whose screen shows the trust dialog pattern while in `starting` becomes `needs_input` once it has been `starting` for more than 10 s; before 10 s its screen is not read for this check.
- An omp session started from a profile with `provider` `anthropic` carries `anthropic` as its provider; after changing the profile field, a new session carries the new value (Q6).

## Architectural decisions

- Hooks are the status source, no tmux heuristic (requirements.md §5, PoC pt 8). Only exceptions: the 010-worded screen-pattern fallback when a required Claude Code event never fires in the live check (Q3), and tmux `window_activity` as a guard that keeps `working` in the 60 s idle rule (Q5).
- Codex is not a v1 harness (brainstorming/poc-prompt.md pt 10); no adapter or profile in v1.
- omp `--hook` takes a TS module (PoC pt 7 correction).
- One adapter config file per harness under `resources/adapters/` (`claude-code.json`, `omp.json`, `cursor.json`), so patterns change without code changes.
- `idle` vs `needs_input` is distinguished only by approval events; a question in plain text ends the turn as `idle` (requirements.md §5).
- Former open risk, resolved (Q3): Claude Code `Notification` and `StopFailure` were not triggered in the PoC (brainstorming/poc-prompt.md pt 6, feasibility.md PoC pt 6), while `UserPromptSubmit`, `PermissionRequest`, `Stop` and `SessionEnd` were. So they are optional inputs only; the required events are the ones the PoC saw, and the live check records what fires.
