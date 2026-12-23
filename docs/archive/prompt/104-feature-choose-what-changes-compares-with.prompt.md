# Implementation prompt

## Goal

Changes names what it compares and can show uncommitted changes, all changes since a base branch, or one commit's own changes, separately for each worktree. Commit, Push and review notes stay correct in each comparison.

## Order

1. Git and shared model: default base, branch list, merge-base file list and diff, and uncommitted and unpushed state apart from the listed files. Test against real temporary repositories.
2. Commit list, and one commit's file list and diff.
3. IPC and preload: the comparison as a validated argument of status and diff, next to the worktree argument.
4. Changes pane: comparison trigger and menu under the Worktree select, searchable lists, persistence per session and worktree and its cleanup, vanished choice, empty and error states, commit form count.
5. Review notes and Show in Files: the comparison on references, in markers, checks, jumps and inserted text.
6. CHANGELOG, and the user guide where it describes the side pane.

## New dependencies

None.

## Existing code to reuse

- `src/main/changes/gitChanges.ts`, `src/main/changes/gitParse.ts` — git runner, limits and parsers
- `src/main/changes/ipc.ts` — scope and worktree validation, per-root queue
- `src/main/worktrees/viewRoot.ts` — pattern for accepting only values git itself lists
- `src/main/seh/sehProject.ts` (`locateSeh`, `readSehConfig`) — config lookup with the local override; it does not expose `agents.baseBranch` yet
- `src/shared/changes.ts` — readiness functions
- `src/shared/reviewNotes.ts` (`NoteRef`, `refLabel`, `noteBlock`, `checkStale`) and the line markers used by `src/renderer/changes/ChangesPanel.tsx`
- `src/renderer/ui/Menu.tsx`, `src/renderer/ui/Forms.tsx` (`SearchField`, `ComboBox`) — menu and search controls
- `src/renderer/worktrees/WorktreeSelect.tsx` — vanished notice and announcement pattern
- `src/renderer/worktrees/viewKey.ts` — key per session and worktree; the pane remounts when it changes
- `src/main/main.ts:570,586` — where a deleted session's `ui_state` key is removed
- `tests/main/gitChanges.test.ts`, `tests/main/gitParse.test.ts`, `tests/main/viewRootIpc.test.ts`, `tests/renderer/changesNotes.dom.test.ts`
- `.worktree-select .select__trigger` in `src/renderer/styles/sessions.css` — compact look for the comparison trigger
- `.list-popover`, `.list-item`, `.menu__item` in `src/renderer/styles/controls.css` and `base.css` — popover, row highlight and radius
- `src/renderer/ui/Banner.tsx` — inline notice for a vanished choice
- `.chip` — the `default` chip
- `countText` in `src/renderer/changes/ChangesPanel.tsx` and `.changes-panel__head`, `.changes-panel__count` in `src/renderer/styles/sessions.css` — line-total format and the header rows
- `STRINGS.changes` and `STRINGS.review.fileNotFound` in `src/renderer/projects/strings.ts`

## What not to change

- What Uncommitted lists and shows
- What Commit and Push do in git: commit-all, push to the existing upstream, never forced
- Refresh intervals, the 512 KB diff limit and the Expand all cap
- The format of stored review notes, other than an optional addition
- `src/renderer/worktrees/WorktreeSelect.tsx` behaviour, and its use in Files (061)
