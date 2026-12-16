# Implementation prompt

## Goal

Add a session limit (global default 30, project and workspace overrides, 0–100, 0 = no limit) and archive the oldest active session(s) in the workspace automatically when adding a session would exceed it. Spec: `docs/features/045-feature-session-limit-auto-archive-oldest.feature.md`.

## Order

1. Settings model and validation in main (global, project, workspace override; effective-limit resolution; range 0–100 enforced on save).
2. Enforcement in the session creation path (count active only, oldest by `createdAt`, archive via existing soft delete, loop until within limit).
3. Settings UI: global field, project and workspace override with inherit/clear (UI stage per `ui: true`).
4. Tests for resolution, boundaries, archived-not-counted, limit 0, every creation path.

## New dependencies

None.

## Existing code to reuse

- `src/main/sessions/sessionService.ts` — session creation (`startOne`, line ~149); put the rule where all paths pass
- `src/main/sessions/sessionStore.ts` — soft delete (`deletedAt`, line ~112)
- `src/main/projects/projectStore.ts` — project/workspace persistence
- `src/shared/api.ts` — settings and IPC types

## What not to change

- Archive/restore semantics (014) and sidebar ordering (042).
- Do not archive retroactively when the limit changes.
- Do not decide the open question on running sessions silently; ask first.
