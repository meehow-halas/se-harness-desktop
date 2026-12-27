# Implementation prompt

## Goal

Changes, Worktrees and the marks in Files follow the seh project chosen for the view. Spec: `docs/features/110-feature-changes-files-and-worktrees-for-the-chosen-seh-project.feature.md`.

## Order

1. The view root with a project: resolving and refusing, for Changes, Files, Worktrees and terminals.
2. Changes, with commit and push bound to what was shown; base branch; the numbers per project; the line about git of the seh directory.
3. Worktrees tab, selects and palette group; the project choice in the session's Terminal and the text about the shell that stayed.
4. The Files root for the chosen project; marks across repositories; reveal.
5. Kept state per project; review notes; the missing directory.
6. The guide.

Build it after `109-feature-run-tasks-from-a-seh-directory-with-several-projects`.

## New dependencies

None.

## Existing code to reuse

- The locator and the composed config of `108-feature-show-tasks-of-a-seh-directory-with-several-projects`, and its state about git of the seh directory; the project choice and selector of `114-feature-tasks-tab-for-the-projects-of-a-seh-directory`; the switches of `109-feature-run-tasks-from-a-seh-directory-with-several-projects`; the takeover module of `113-feature-extract-task-running-and-session-takeover-from-projectsview`.
- `src/main/worktrees/viewRoot.ts` (`resolveViewRoot`, key suffix), used by `src/main/changes/ipc.ts`, `src/main/files/ipc.ts` and `src/main/shells/shellService.ts` (`worktreeCwd`).
- `src/main/worktrees/{ipc,gitWorktrees}.ts`, `src/main/changes/gitChanges.ts` (`readChangeMarks`).
- `commitAndPush` in `src/main/changes/gitChanges.ts:281-286`: its failed result does not say whether the commit succeeded; the UX toast "Committed, but not pushed" needs that.
- `src/renderer/worktrees/{WorktreeSelect,WorktreesPanel}.tsx`, `viewKey.ts` (`viewScopeKey`), `viewState.ts`.
- `src/renderer/changes/comparisonStore.ts`, `ChangesPanel.tsx`; `src/renderer/files/useChangeMarks.ts`.
- `viewWorktrees`, `setViewWorktree`, `worktreeItems` in `src/renderer/projects/ProjectsView.tsx`.
- `src/shared/reviewNotes.ts` (`NoteRef`, `isForeignNote`), `src/renderer/notes/useReviewNotes.ts`.
- `Select` of `ui/Forms`, the "seh project" select and the palette's "Tasks · <name>" heading of task 114, `ForeignWorktreeBar`, the existing toasts.
- Tests: `tests/main/{viewRoot,viewRootIpc,changeMarks,gitChanges,worktrees,shellService}.test.ts`.

Watch for:

- `null` as the worktree means the session's own directory today, in the stored comparison (`''`) and in notes. In a seh directory it needs the project beside it.
- The git queue key in `src/main/changes/ipc.ts` must differ per repository.
- The registry can change between the read and a commit: resolve the project again for every call.
- The Files root can be above, below or beside the chosen project's directory: marks, reveal and the refusal check must hold for all three.
- `WorktreeSelect` reports a chosen worktree missing from its list as vanished. After a project change in the Terminal, the shown shell's worktree is not in the new list and must not be reset by that. The Terminal's choice is kept apart from `viewWorktrees` (`shellWorktreeOf`, `setShellWorktree` in `ProjectsView.tsx`).
- Check headers with a second select at 320 px in a hidden Electron window: `docs/lessons/general/verification.md`.

## What not to change

- The exclusion of the seh directory's repository from `108-feature-show-tasks-of-a-seh-directory-with-several-projects`.
- What each tab shows and stores in ordinary projects.
- The Files listing contract, watchers and hidden-files setting.
