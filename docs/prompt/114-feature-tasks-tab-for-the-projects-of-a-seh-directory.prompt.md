# Implementation prompt

## Goal

In a seh directory the Tasks tab and the palette list and preview the tasks of a chosen seh project, the choice is remembered, and the selector shows where work is waiting. Spec: `docs/features/114-feature-tasks-tab-for-the-projects-of-a-seh-directory.feature.md`.

## Order

1. Snapshot, documents and watching per project.
2. The project choice: storage, starting value of a new session, fallback.
3. Selector, registry and project problems, palette.
4. The counts of all projects and their updates.
5. The guide.

Build it after `108-feature-show-tasks-of-a-seh-directory-with-several-projects`. `109-feature-run-tasks-from-a-seh-directory-with-several-projects` follows it, and the two are released together.

## New dependencies

None.

## Existing code to reuse

- UX: the Worktree select look and its announcement (`src/renderer/worktrees/WorktreeSelect.tsx`, `.worktree-select` styles); `State` and the error `Banner`s of `TasksPanel.tsx`; `useToasts`.
- The locator, the composed config and the registry problems of `108-feature-show-tasks-of-a-seh-directory-with-several-projects`; the takeover module of `113-feature-extract-task-running-and-session-takeover-from-projectsview` (what a new session takes from the open one); the case line and Copy install command of `107-feature-task-actions-without-seh-skills`; the mark, the change text and the version line of `112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change`.
- `src/main/seh/sehProject.ts` (`readSehSnapshot`, `DOC_PATH`) and `src/main/seh/sehWatch.ts`.
- `src/main/seh/ipc.ts` — document access check.
- `src/renderer/changes/comparisonStore.ts`, `comparisonsKey` in `src/shared/changes.ts`, `src/main/sessions/sessionUiState.ts` — a stored choice per session and its removal.
- `src/renderer/tasks/{tasksModel,paletteTasks,viewState,useSehTasks}.ts`, `TasksPanel.tsx`; `src/renderer/ui/Forms.tsx` (`Select`); `STRINGS`.
- `.seh/skills/moveit/SKILL.md` for the states of a move.
- Tests: `tests/main/sehTasks.test.ts`, `tests/renderer/{tasksPane.dom,paletteTasks,sessionTakeover.dom}.test.ts`.

Watch for:

- A missing shared file and a broken one look alike in the composed config, but are a setup case and an error.
- The counts need the statuses of every project: read only what a status needs, and drop the watches of the other projects when the tab closes.
- `fs.watch` tests: `docs/lessons/typescript/fs-watch-tests.md`. A missing directory is reported by its parent's watcher.
- Check the selector's layout in a hidden Electron window: `docs/lessons/general/verification.md`.

## What not to change

- Behaviour in ordinary projects.
- The locator's rules and the exclusion of the seh directory's repository from `108-feature-show-tasks-of-a-seh-directory-with-several-projects`.
- `.seh/` and its scripts.
- The `session_tasks` table and `src/main/db/migrations.ts`.
- Tracker reading (`trackerService`, `trackerRunner`, `trackerConsent`) beyond not using it in a seh directory.
