# Implementation prompt

## Goal

Projects can be archived; archived projects and workspaces can be restored with the sessions archived together with them, from the UI, without schema changes.

## Order

1. Main process: project archive (stop, store output, shared `deleted_at`), restore workspace and restore project (one transaction each, free-position placement for restored frames), archived-projects list query, hard delete working on archived projects; IPC + preload + `src/shared/api.ts` types. Tests on a real SQLite DB.
2. Renderer: Archive project dialog and menu items, archived projects list in the sidebar with Restore / Delete permanently, Restore on archived-workspace groups in the project details Archive list, updated 014 texts, refresh of tree/canvas/costs after restore.
3. Tests for the acceptance criteria (observable rows, tmux calls stubbed at the boundary, rendered UI).

## New dependencies

None.

## Existing code to reuse

- `src/main/sessions/archiveFlow.ts` — stop + store output + soft delete of a session
- `src/main/projects/archiveProjectIpc.ts` — workspace archive flow, hard delete flow
- `src/main/projects/projectStore.ts` — `archiveWorkspace`, `archiveProject` (unused so far)
- `src/main/projects/archiveList.ts`, `src/renderer/projects/ProjectDetailsView.tsx` — Archive list
- `src/main/projects/hardDelete.ts` — counts and hard delete
- `src/shared/canvasLayout.ts` — `findFreePosition`, `isFree`
- `src/renderer/sessions/SessionDialogs.tsx` — `DeleteWorkspaceDialog` shape for the archive project dialog

## What not to change

- DB schema and `src/main/db/migrations.ts` (no migration)
- Session-level archive behaviour and its "cannot be restored" text
- Hard delete semantics (014) other than finding archived projects
- `src/main/usage/**` cost computation
