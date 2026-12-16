# Implementation prompt

## Goal

Files and Changes can show, and Changes can commit/push in, any worktree of the session's repo, chosen by a select or from the Worktrees tab, without touching `session.directory`.

## Order

1. Main: one validator "worktree path -> real root" against `git worktree list --porcelain` of `rootFor(scope)`'s repo; add an optional worktree argument to the Files and Changes IPC (`src/main/files/ipc.ts`, `src/main/changes/ipc.ts`, `src/preload/preload.ts`, `src/shared/api.ts`); watcher key and `serial` queue key include the root. Tests per handler with real temp repos and a linked worktree, including rejection cases.
2. Renderer state: selected worktree per session in `ProjectsView` (next to `reviewNotes`), passed to Worktrees, Files and Changes; cache/stale/refresh/diff keys include the root; late responses and events of the previous root are dropped.
3. Select in Files and Changes headers, branch shown, foreign-worktree note with "Back to session directory", branch/path in commit and push confirmations, locked line. Reveal (054) uses the selected root. Review notes behaviour for a foreign root (see spec; ask `Q<n>` if the cost is high).
4. Worktrees tab: "Files" / "Changes" per row (buttons, dropdown, right-click and keyboard menu) with a reusable accessible menu; disabled for a missing worktree.
5. Strings in `src/renderer/projects/strings.ts`, styles, version bump and CHANGELOG (propose level first), DOM tests (late response, switch, menu keyboard).

## New dependencies

None.

## Existing code to reuse

- `src/main/worktrees/gitWorktrees.ts` (`readWorktrees`, `containingPath`, real-path comparison), `src/shared/worktrees.ts` (`parseWorktreePorcelain`, `worktreeEntries`)
- `src/main/changes/gitChanges.ts` (`repoRoot`, `runGit`, `commitAll`, `pushCurrent`, `commitAndPush`), `src/main/changes/ipc.ts` (`serial`)
- `src/main/files/watchers.ts` (`FolderWatchers`), `src/main/files/fileTree.ts` (`resolveListableDirectory`)
- `src/renderer/worktrees/WorktreesPanel.tsx`, `worktreeRows.ts`; `src/renderer/shells/shellDirectory.ts`
- Any existing menu / popover component under `src/renderer/ui/`; check before writing a new one.
- `docs/designs/ux-conventions.md`, the ux-a11y rules for the menu.

## What not to change

- `ShellService.cwdFor` and `session.directory`; the harness, shell and tmux behaviour.
- The git scripts and seh worktree creation (`.seh/scripts/`); no worktree add, remove, lock or prune from the app.
- 059 / 060 spec files; their behaviour except where the root is now a parameter.
- The default (no worktree chosen) behaviour and keys of Files and Changes.

## Status of the steps (update)

Steps 1 to 5 above are mostly done in the working tree (branch `feature/061-worktree-view-files-changes`); do not re-implement. Evidence: `src/main/worktrees/viewRoot.ts` + `tests/main/viewRoot.test.ts`, `tests/main/viewRootIpc.test.ts`; `src/renderer/worktrees/WorktreeSelect.tsx`, `viewKey.ts` + `tests/renderer/worktreeView.dom.test.ts`; `tests/renderer/worktreesRowActions.dom.test.ts`.

Added work (spec section "Additional requirements from implementation review"):

6. DONE - tab order Terminal, Changes, Files, Worktrees (R1, `ProjectsView.tsx`).
7. DONE - boxed `.record` Worktrees row, "..." menu, missing state (R2, `WorktreesPanel.tsx`, `sessions.css`).
8. DONE - Files/Changes single-line header (R3, `sessions.css`).
9. DONE - Terminal worktree select, new terminal per worktree (R4; `shellScope.ts`, `shellService.ts`, `shells/ipc.ts`, `ShellPanel.tsx`; `tests/main/shellScope.test.ts`, `tests/main/shellService.test.ts`).
10. DONE - non-compact tab bar (R5, `Tabs.tsx`, `SidePane.tsx`, `controls.css`; `tests/renderer/styleStates.test.ts`).
11. DONE - visual check in the running app by the user (R8): all 9 checks pass, light and dark.
12. DONE - Consultant pass 1 (REWORK: focus restore selector, ShellPanel state reset on key change, WorktreeSelect re-read and scoped focus, menu entry clear, stale comment); fixed. Pass 2 not run (deferred).
13. DONE - tab labels reserve the bold width, so selecting a tab does not shift neighbours (R10, Q10 fixed).
14. DONE - Q1: notes record their worktree; foreign notes marked, jump off, stale check skipped (known limit: preview markers still show on a file existing in both worktrees). R13: session end ends its worktree shells; renderer prunes per-session state.
15. OPEN (decision Q11) - version bump: minor proposed; user deferred to the Reviewer. No CHANGELOG entry yet.

Known failures NOT caused by this task, do not fix here: `tests/renderer/archiveDeleteWorkspace.dom.test.ts` (14), `tests/renderer/tokens.test.ts` (literal font-weight 600 in `sessions.css` at HEAD), `tests/renderer/uiWrappers.scan.test.ts` (raw buttons in `FilePreviewer.tsx`, `WorktreesPanel.tsx` at HEAD), `tests/main/projectIpc.test.ts`, `tests/main/thumbnails.test.ts` (tmux, environment). Run the narrowest tests for your changes and report these separately.

Also do not change: the row click (046 Open in terminal) behaviour, which keeps reusing the session shell with `cd` (R7); no new design tokens; do not edit the UX/UI decisions section.
