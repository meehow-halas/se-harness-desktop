# Implementation prompt

## Goal

Per-session hook injection for Claude Code and omp, and the event → status mapping, persisted and published. Spec: `docs/archive/features/009-claude-code-and-omp-status-adapters.feature.md`.

## Order

1. Status store and publishing (session status, timestamp) shared with 010; adapter config files `resources/adapters/claude-code.json` and `resources/adapters/omp.json` (trust dialog pattern, Stop fallback patterns).
2. Claude Code: build `--settings` per session with hooks calling `sehd-hook claude <event>`; mapping with required events (`PermissionRequest` → `needs_input`, `Stop` → `idle`) and optional ones (`Notification`, `StopFailure`); 10 s trust-dialog check (spec Requirements: Trust dialog).
3. Stop fallback and the 60 s idle rule with the tmux `window_activity` check (spec Requirements: Fallback, Failed turn).
4. omp: hook module shipped with the app calling `sehd-hook omp <event>`, `--hook` injection, mapping with `willContinue`.
5. Tests with recorded payloads, the 10 s trust check and the 60 s rule; manual live checks for both harnesses, with the fired Claude Code events recorded in the log.

## New dependencies

None expected.

## Existing code to reuse

- `brainstorming/poc/make_settings.py` — `--settings` hook shape; reference only.
- `brainstorming/poc/omp-hook.ts`, `brainstorming/poc/risk-tests/omp/omp-events.log` — omp hook module and event order.
- Endpoint and event bus from 008; profiles from 003.

## What not to change

- `~/.claude/**`, `~/.omp/**` and any user config.
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
