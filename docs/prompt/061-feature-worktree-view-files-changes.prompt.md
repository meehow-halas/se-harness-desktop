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
