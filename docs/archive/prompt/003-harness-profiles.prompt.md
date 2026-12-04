# Implementation prompt

## Goal

Harness profiles in the database with built-in omp, Claude Code and Cursor Agent profiles, path resolution, tmux and harness minimum-version checks, and a profile management screen. Spec: `docs/archive/features/003-harness-profiles.feature.md`.

## Order

1. Schema migration for profiles, including the `provider` column and the model / initial prompt argument templates (built-in values from each tool's `--help`); built-in seed on first start (omp profile gets a provider).
2. Path resolution and version probing (`--version`) on the imported environment from 001; minimum-version table as data.
3. Session-start guard API for tmux (used by 005) and profile warnings.
4. Settings view shell (section navigation, no tabs; sections added later by 006, 012, 015) and the profile list and edit UI, including the Provider field (helper text per spec) and the two template fields.
5. "Restore built-in profiles": recreate the three built-ins (with provider for omp) and resolve their paths again.
6. Delete with replacement: when projects or workspaces reference the profile, the chosen replacement is written to them before the profile is deleted.
7. Tests: stub `--version` outputs to vary versions (below, equal, above minimum) for tmux and each harness; provider persists after restart; restore re-resolves paths; delete with replacement leaves no reference to the deleted profile.

## New dependencies

- `which` (or equivalent path lookup on the imported PATH).

## Existing code to reuse

- Database and environment modules from 001.

## What not to change

- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
- Migration history from 001: add a new migration, do not edit existing ones.
