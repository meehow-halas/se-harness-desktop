# Implementation prompt

## Goal

In a seh directory (a directory with `.seh/` and `seh.workspace.json`) the Tasks tab lists and previews the tasks of a chosen seh project, the choice is remembered, and the directory's own git repository is left alone. Spec: `docs/features/108-feature-show-tasks-of-a-seh-directory-with-several-projects.feature.md`.

## Order

1. The locator: registry reading, both variants, and the contract test against `.seh/scripts/workspace.cjs`.
2. The composed config per project, its errors, and the contract test against `.seh/scripts/config.cjs`.
3. Excluding the seh directory's repository; base branch through the locator.
4. Snapshot, documents and watching per project.
5. The project choice: storage, starting value of a new session, fallback.
6. Selector, registry problems, palette.
7. The guide.

## New dependencies

None.

## Existing code to reuse

- UX: the Worktree select look and its announcement (`src/renderer/worktrees/WorktreeSelect.tsx`, `.worktree-select` styles); `State` and the error `Banner`s of `TasksPanel.tsx`; `useToasts`.
- `src/main/seh/sehProject.ts` (`locateSeh`, `readSehRepo`, `readSehConfig`, `readSehSnapshot`, `readBaseBranch`, `DOC_PATH`) and `src/main/seh/sehWatch.ts`.
- `src/main/seh/ipc.ts` — document access check.
- "seh is present", default statuses and the information line of `107-feature-task-actions-without-seh-skills`.
- `src/main/changes/git.ts` (`repoRoot`) — the one place most git callers go through. `gitIgnoredNames` in `src/main/files/fileTree.ts` and `readSehRepo` do not.
- `src/renderer/changes/comparisonStore.ts`, `comparisonsKey` in `src/shared/changes.ts`, `src/main/sessions/sessionUiState.ts` — a stored choice per session and its removal.
- `takeOver` and `takeoverSource` in `src/renderer/projects/ProjectsView.tsx` — what a new session takes from the open one.
- `src/renderer/tasks/{tasksModel,paletteTasks,viewState,useSehTasks}.ts`, `TasksPanel.tsx`; `src/renderer/ui/Forms.tsx` (`Select`); `STRINGS`.
- Layout rules: `.seh/references/orchestration.md` R10; `.seh/scripts/workspace.cjs`; `.seh/scripts/config.cjs` (`locate`, `loadApart`, `compose`, `ontoShared`, `PLACES`; exported: `compose`, `load`, `home`, `merge`, `placeOf`); `.seh/references/harness.config.md`, "Shared config"; `.seh/skills/moveit/SKILL.md` for the states of a move.
- Tests: `tests/main/{sehTasks,sehBaseBranch,gitChanges,fileTree,viewRoot}.test.ts`.

Watch for:

- `locateSeh` takes the first `harness.config.json` upwards. In a seh directory with `artifacts` that is the shared file, so the registry has to be looked for first.
- `compose` works on data alone; the checks for misplaced files are in `load`, which needs real directories and git repositories in the test.
- The project-only keys (`agents.baseBranch`) and the shared-only ones (`seh.generatedPrefix`) come from different files.
- A project directory has its own `.git`, so today's search stops there and never reaches the seh directory above it. A task worktree lies under the project's git common directory.
- `workspace.cjs` refuses the whole registry for one bad entry. The app needs the readable projects as well as the reason.
- Without `artifacts` a seh directory is never the top of a git repository in seh's rules.
- `fs.watch` tests: `docs/lessons/typescript/fs-watch-tests.md`. A missing directory is reported by its parent's watcher.
- Check the selector's layout in a hidden Electron window: `docs/lessons/general/verification.md`.

## What not to change

- Behaviour in ordinary projects.
- `.seh/` and its scripts.
- The `session_tasks` table and `src/main/db/migrations.ts`.
- Tracker reading (`trackerService`, `trackerRunner`, `trackerConsent`) beyond not using it in a seh directory.
