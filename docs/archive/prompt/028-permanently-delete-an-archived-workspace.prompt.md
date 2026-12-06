# Prompt: Permanently delete an archived workspace

## Goal

Implement the spec `docs/features/028-permanently-delete-an-archived-workspace.feature.md`: "Delete permanently…" for an archived workspace in the project details Archive list, removing all its app data and cost history.

## Order (phases)

1. Main: workspace counts + permanent delete in one transaction, with the refusals from the spec; tests on database rows.
2. IPC + preload + shared API types: counts and delete channels with id validation; drop per-session state of the removed sessions before the rows go (as project hard delete does); tests.
3. Renderer: button on the archived-workspace group heading, confirmation dialog (loading counts, error with "Try again", busy state), list and cost refresh on success; DOM tests.
4. Version and changelog: new behaviour = minor bump (0.5.0 -> 0.6.0). Propose it to the user and wait for approval (CLAUDE.md, Versioning).

## New dependencies

None.

## Reuse

- `src/main/projects/hardDelete.ts` (`projectCounts`, `hardDeleteProject`): same shape and table order for a workspace.
- `src/main/projects/archiveProjectIpc.ts`: `requireId`, `forgetSession`, the `projectDeleteCounts` / `projectDeleteHard` handlers as the pattern.
- `src/shared/api.ts` (`IPC`), `src/preload/preload.ts` (`projects.*`).
- `src/renderer/projects/ProjectDetailsView.tsx`: the "Restore" button and state on the archived-workspace group heading.
- `src/renderer/sessions/SessionDialogs.tsx`: `DeleteProjectDialog` shape without the name field.
- `src/renderer/projects/ArchivedProjectsView.tsx`: "Delete permanently…" button style and accessible name.
- Strings in `src/renderer/projects/strings.ts`.
- `src/renderer/ui/Icon.tsx` (add `trash`), `src/renderer/ui/Button.tsx` (`danger` variant, `iconOnly`, `title`), `src/renderer/styles/base.css:241` (`button.destructive`).
- Tests next to `tests/main/hardDelete.test.ts`, `tests/main/projectArchiveIpc.test.ts`, `tests/renderer/archiveDialogs.dom.test.ts`.

## Do not change

- "Delete workspace…" (soft delete) behaviour and texts, workspace and project Restore, project archive and project hard delete.
- Shipped migrations in `src/main/db/migrations.ts` (no new migration is needed).
- Any file on disk outside the app database (workspace `directory`, `.cursor/hooks.json`).
