# Implementation prompt

## Goal

In a seh directory the Tasks tab and the palette list and preview the tasks of a chosen seh project, the choice is remembered, and the selector shows where work is waiting. Spec: `docs/features/114-feature-tasks-tab-for-the-projects-of-a-seh-directory.feature.md`.

## Order

1. Snapshot, documents and watching per project.
2. The project choice: storage, starting value of a new session, fallback.
3. Selector, registry and project problems, palette.
4. The counts of all projects and their updates.
5. The guide.

Build it after `108-feature-show-tasks-of-a-seh-directory-with-several-projects`. `109-feature-run-tasks-from-a-seh-directory-with-several-projects` follows it; 108, 114, 109 and 110 are released together. The information line and **Copy install command** of 107 are 109's work in a seh directory.

## New dependencies

None.

## Existing code to reuse

- UX: the Worktree select look and its announcement (`src/renderer/worktrees/WorktreeSelect.tsx`, `.worktree-select` styles); `State` and the error `Banner`s of `TasksPanel.tsx`; `useToasts`.
- The locator, the composed config and the registry problems of `108-feature-show-tasks-of-a-seh-directory-with-several-projects`; the takeover module of `113-feature-extract-task-running-and-session-takeover-from-projectsview` (what a new session takes from the open one); "seh is present" and the rule for naming the setup command of `107-feature-task-actions-without-seh-skills`; the mark, the change text and the version line of `112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change`.
- `src/main/seh/sehProject.ts` (`readSehSnapshot`, `DOC_PATH`) and `src/main/seh/sehWatch.ts`.
- `src/main/seh/ipc.ts` — document access check.
- `src/renderer/changes/comparisonStore.ts`, `comparisonsKey` in `src/shared/changes.ts`, `src/main/sessions/sessionUiState.ts` — a stored choice per session and its removal.
- `src/renderer/tasks/{tasksModel,paletteTasks,viewState,useSehTasks}.ts`, `TasksPanel.tsx`; `src/renderer/ui/Forms.tsx` (`Select`); `STRINGS`.
- `.seh/skills/moveit/SKILL.md` for the states of a move.
- Tests: `tests/main/sehTasks.test.ts`, `tests/renderer/{tasksPane.dom,paletteTasks,sessionTakeover.dom}.test.ts`.

Watch for:

- `paletteTaskItems` in `src/renderer/tasks/paletteTasks.ts` drops every `archived` task. With `artifacts` an unfinished archived task must stay; decide "finished" once, for the list, the palette and the counts.
- A missing shared file and a broken one look alike in the composed config, but are a setup case and an error.
- The counts need only the statuses of every project: read them with a light reading of the task files (status line, archive, and the task worktree where the files live there), not with a full `readSehSnapshot` per project, which also reads documents, dependencies and the tracker.
- One watcher per project, shared by all views of the seh directory. A change in one project reads that project again, not all of them. Drop the watchers of the projects that are not chosen when the last Tasks tab closes.
- Registry and composed config come from the cache of 108, checked by file time and size; do not read them again per project and event.
- `fs.watch` tests: `docs/lessons/typescript/fs-watch-tests.md`. A missing directory is reported by its parent's watcher.
- Check the selector's layout in a hidden Electron window: `docs/lessons/general/verification.md`.

## What not to change

- Behaviour in ordinary projects, with one exception: config, folder and read errors above the list are lines of one banner with one Retry there too (**UX/UI decisions**, Project problems). With one problem it looks as today.
- The locator's rules and the exclusion of the seh directory's repository from `108-feature-show-tasks-of-a-seh-directory-with-several-projects`.
- `.seh/` and its scripts.
- The `session_tasks` table and `src/main/db/migrations.ts`.
- Tracker reading (`trackerService`, `trackerRunner`, `trackerConsent`) beyond not using it in a seh directory.
