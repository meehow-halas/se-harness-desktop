# Implementation prompt

## Goal

The artifact store in `seh.db` with the scope rule, visibility, versions, limits and lifecycle from the spec, reachable by agents through `sehd artifact` (content on stdin), plus a "tree changed" event for the renderer.

## Order

1. Migration and data model (nodes, scope, version, content), with the pure scope-rule and visibility logic.
2. Operations in the main process: create, write, move, scope (`--cascade`), context, delete (`--recursive`), list, find, read; versions and limits.
3. `sehd artifact` commands in the CLI and socket dispatch (content from stdin), harness check.
4. Lifecycle: archive / restore (with the ` (restored)` rule) and hard delete of session, workspace and project.
5. "Tree changed" event.

## New dependencies

None.

## Existing code to reuse

- `resources/bin/sehd` — CLI shape, request/reply, exit codes, JSON escaping.
- `src/main/orchestration/commands.ts` — `RefusedError`, caller from token, `ORCHESTRATOR_HARNESSES` for the harness check.
- `src/main/status/router.ts`, `src/main/status/server.ts` — socket and token routing.
- `src/main/db/migrations.ts`, `src/main/db/database.ts` — migrations.
- `src/main/sessions/archiveFlow.ts`, `src/main/sessions/sessionArchiveRestore.ts`, `src/main/projects/archiveRestore.ts` — archive and restore flows.
- `src/main/projects/hardDelete.ts`, `src/main/projects/workspaceHardDelete.ts` — hard delete.

## What not to change

- Existing `sehd session` commands and their output.
- The socket protocol and the token scheme (008, 016).
- The project directory: nothing is written there.
