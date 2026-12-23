# Implementation prompt

## Goal

The command palette matches `docs/features/095-command-palette-cleanup-and-worktree-switching.feature.md`: trimmed and hide-instead-of-disable actions, new empty-query order, and a Worktrees group that switches the open session's viewed worktree.

## Order

1. Action list: removals, platform-dependent Quit, hiding unavailable actions, Archive session only for a query.
2. Empty-query groups and order, including session actions above Recent sessions.
3. Worktrees group: data, matching, activation, side pane kind, focus and announcement, loading and error states.
4. User guide.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/shortcutTargets.ts` — `PaletteItem`, `filterPalette`; the `destructive` flag already gives "query only, last in group" (Archive session does not set it today).
- `src/renderer/projects/ProjectsView.tsx` — `buildPaletteItems` / `runPaletteItem`; the "Select a workspace first" fallback for every disabled action; `setViewWorktree`, `setShellWorktree`, `worktreeChoice`; the Worktrees pane's `onChoose` / `onOpenView` wiring.
- `src/renderer/projects/CommandPalette.tsx` — rows, loading skeleton, error with Retry.
- `window.seh.worktrees.list(scope)`, `src/shared/worktrees.ts`, `src/renderer/worktrees/worktreeRows.ts` — list and availability.
- `src/renderer/projects/strings.ts` — new UI text.
- `tests/renderer/paletteEmptyQuery*.ts`, `tests/renderer/palette*.dom.test.ts` — expectations that change with this task.

## What not to change

- `src/shared/shortcuts.ts` bindings and the shortcut list, `src/main/appMenu.ts` — shortcuts and menu stay.
- `src/main/worktrees/`, IPC in `src/shared/api.ts` — no new IPC.
- The session record, its directory, harness and running shells.
- Archived sessions behaviour, "Show all sessions", typed-query ranking (022, 025).
