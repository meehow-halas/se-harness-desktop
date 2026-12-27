# Implementation prompt

## Goal

Changes, Worktrees and the marks in Files follow the seh project chosen for the view; the Terminal lists the worktrees of all projects. Spec: `docs/features/113-feature-changes-files-and-worktrees-for-the-chosen-seh-project.feature.md`.

## Order

1. The view root with a project: resolving and refusing, for Changes, Files, Worktrees and terminals.
2. Changes, with commit and push bound to what was shown; base branch; the numbers per project; the line about git of the seh directory.
3. Worktrees tab, the selects of Changes and Files, the palette group; the Terminal's Worktree select with the worktrees of all projects, grouped.
4. The Files root for the chosen project; marks across repositories; reveal.
5. Kept state per project; review notes; the missing directory.
6. The guide.

Build it after `112-feature-run-tasks-from-a-seh-directory-with-several-projects`. 110, 111, 112 and 113 are released together.

## New dependencies

None.

## Existing code to reuse

- The locator and the composed config of `110-feature-show-tasks-of-a-seh-directory-with-several-projects`, and its state about git of the seh directory; the project choice and selector of `111-feature-tasks-tab-for-the-projects-of-a-seh-directory`; the line about a task of another project of `112-feature-run-tasks-from-a-seh-directory-with-several-projects`; the takeover module of `108-feature-extract-task-running-and-session-takeover-from-projectsview`.
- `src/main/worktrees/viewRoot.ts` (`resolveViewRoot`, key suffix), used by `src/main/changes/ipc.ts`, `src/main/files/ipc.ts` and `src/main/shells/shellService.ts` (`worktreeCwd`).
- `src/main/worktrees/{ipc,gitWorktrees}.ts`, `src/main/changes/gitChanges.ts` (`readChangeMarks`).
- `commitAndPush` in `src/main/changes/gitChanges.ts:281-286`: its failed result does not say whether the commit succeeded; the UX toast "Committed, but not pushed" needs that.
- `src/renderer/worktrees/{WorktreeSelect,WorktreesPanel}.tsx`, `viewKey.ts` (`viewScopeKey`), `viewState.ts`.
- `src/renderer/changes/comparisonStore.ts`, `ChangesPanel.tsx`; `src/renderer/files/useChangeMarks.ts`.
- `viewWorktrees`, `setViewWorktree`, `worktreeItems` in `src/renderer/projects/ProjectsView.tsx`.
- `src/shared/reviewNotes.ts` (`NoteRef`, `isForeignNote`), `src/renderer/notes/useReviewNotes.ts`.
- `Select` of `ui/Forms` (flat options today; add groups with a heading, a text for the closed state, and a row that can be focused but not chosen, on top of the option detail of task 111), the "seh project" select and the palette's "Tasks · <name>" heading of task 111, `ForeignWorktreeBar`, the existing toasts.
- Tests: `tests/main/{viewRoot,viewRootIpc,changeMarks,gitChanges,worktrees,shellService}.test.ts`.

Watch for:

- The tests of 110 for the state in Changes and Worktrees (its criteria 3 and 5) change here as the spec says under "Replaces part of 110"; those for refused commits, marks and dimming stay.
- `null` as the worktree means the session's own directory today, in the stored comparison (`''`) and in notes. In a seh directory it needs the project beside it.
- The git queue key in `src/main/changes/ipc.ts` must differ per repository.
- The registry can change between the read and a commit: resolve the project again for every call.
- The Files root can be above, below or beside the chosen project's directory: marks, reveal and the refusal check must hold for all three.
- `WorktreeSelect` reports a chosen worktree missing from its list as vanished. In the Terminal the list holds the worktrees of every project; one that is missing only because its project could not be read has not vanished. The Terminal's choice is kept apart from `viewWorktrees` already (`shellWorktreeOf`, `setShellWorktree` in `ProjectsView.tsx`); a choice there now needs its project beside the path.
- The Terminal reads the worktrees of all projects: do it when the select is shown or opened, side by side, so a slow repository does not hold up the others.
- A disabled option of the select is skipped by the arrow keys today, so the row with the reason of an unreadable project cannot be a disabled option as it is. Check it with a real keyboard in the hidden Electron window.
- `ForeignWorktreeBar` gets only a branch today; in the Terminal with several projects it needs the project too.
- Check headers with a second select at 320 px in a hidden Electron window: `docs/lessons/general/verification.md`.

## What not to change

- The exclusion of the seh directory's repository from `110-feature-show-tasks-of-a-seh-directory-with-several-projects`.
- What each tab shows and stores in ordinary projects.
- The Files listing contract, watchers and hidden-files setting.
