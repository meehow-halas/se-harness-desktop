# Implementation prompt

## Goal

Agents can start, list, read and be woken by child sessions through the `sehd` CLI, with app-enforced limits and the canvas badges. Spec: `docs/archive/features/016-agent-session-orchestration.feature.md`.

## Order

1. Live checks first (spec list (1)–(5)) in tmux on a test socket; record results in the log. They decide the per-harness empty-input patterns, orchestrator flags and the initial-prompt fallback.
2. Data and main process: child→orchestrator relation in the session store, socket command handling (start/list/get/wait) on the 008 socket with token auth, workspace scoping and limits, child spawn through the 005 backend with the initial prompt and model through the 003 profile templates (paste fallback when the prompt template is empty); Cursor child without hook entries: start with "Status off" and a stderr warning, no dialog; `last_reply` from the turn-end hook payload, no transcript reading.
3. `sehd` executable shipped like `sehd-hook` (add it to the 002 `asarUnpack` list and its packed-app check), app directory on `PATH` in the session environment.
4. Wake engine: subscribe to status changes (011 statuses from 009/010), queue per orchestrator, batching window, deliverability check (`idle` + empty input via `capture-pane`), paste-buffer delivery, `wait` consumption, restart wake after reconciliation (005/007), drop on orchestrator end; supply the child relation to the 012 notification check (no Idle notification for children).
5. UI: child badge, child count and pending indicator on tiles (footer keeps the 015 56 px cost slot; truncation order per spec D2), "Send now" action, Settings field (after the Designer's UX section).
6. Acceptance tests from the spec.

## New dependencies

None expected.

## Existing code to reuse

- 008 socket server, request/response framing, token map and event bus; `sehd-hook` packaging.
- 001 `settings` table for the max-children setting.
- 005 spawn with `env` prefix, `capture-pane` access, reconciliation.
- 009/010 adapters and their adapter config files (`resources/adapters/*.json`) for patterns and the orchestrator flag.
- 006 tile and menu, 011 status Badge and label map, 004 frame grid placement.
- `brainstorming/feasibility.md` — PoC prompt delivery to cursor-agent via tmux; reference only.

## What not to change

- User config files (`~/.claude`, `~/.omp`, `~/.cursor`).
- The 008 token rules (no token in files or argv).
- The sidebar tree (no session nodes).
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`, and the se-harness repo.
