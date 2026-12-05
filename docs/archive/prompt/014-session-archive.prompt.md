# Implementation prompt

## Goal

Soft delete of sessions and workspaces into an archive, archive hidden in the tree, and confirmed hard delete of a project with Cursor hook cleanup. Spec: `docs/archive/features/014-session-archive.feature.md`.

## Order

1. Soft-delete services (session, workspace) using `deleted_at` columns from 004/005; process end through 005. On delete, the tmux session is removed (005 app socket) after the scrollback is stored (step 3), so it is no longer in `tmux ls`.
2. Tree filtering and archive listing API for project details; delete dialogs (session, workspace) and focus / live-region rules after a delete.
3. Scrollback capture on session end (from the dead pane after exit or End session; on delete before the tmux session is removed), 5 MB cap dropping oldest lines, stored in table `session_output` (one row per session, `body` TEXT, `truncated` flag); project details view with the Archive list (archived sessions plus ended, not-yet-archived ones) and the read-only stored output viewer (shared ANSI renderer from 006), and a reserved cost region for 015.
4. Hard delete of a project, in this order: (1) confirmation (project name typed); (2) end running sessions, each storing its scrollback first; (3) delete all rows in one transaction (rollback on failure: nothing removed); (4) close the dialog, remove the project from the tree, toast; (5) for each Cursor hooks.json still holding app entries, the 010 removal dialog one file at a time ("File <i> of <n>"), each with its own consent. Hook paths are kept in memory from step 1. A step 5 failure or "Keep entries" never undoes the deletion.
5. Tests: records survive soft delete, scrollback cap keeps newest lines, cascade on hard delete, failed step 2 or 3 leaves the project, declining hook removal still deletes the project, foreign hook entries untouched.

## New dependencies

None expected.

## Existing code to reuse

- Projects/workspaces (004), session backend (005), terminal actions (006), Cursor hooks merge/unmerge (010), usage records (013).
- Button, Dialog, Badge, Banner, Field (003), Tree (004), toast (004/006), shared ANSI renderer (006), HooksDiff in "Remove" mode (010). New feature components (not shared): DeleteSessionDialog, DeleteWorkspaceDialog, DeleteProjectDialog, ProjectDetailsView, ArchiveList, StoredOutputViewer. No Restore or Undo in v1.

## What not to change

- Non-app entries in `.cursor/hooks.json`.
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
