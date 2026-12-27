# Implementation prompt

## Goal

Tasks are shown in projects without seh, and their actions insert a plain English prompt instead of a skill command. Spec: `docs/features/109-feature-task-actions-without-seh-skills.feature.md`.

## Order

1. Finding the project without a config, "seh is present", the three cases without it, the exception under a registry, default statuses, the prefix for the setup command, watching.
2. The prompt texts, with the open changes, and the reasons that disable actions, as pure functions.
3. Inserting, paths per session, the copyable message, the information line with Copy install command, the warning about two tasks in one checkout.
4. Recognising a submitted plain prompt; names and links.
5. The guide.

Build it after `107-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change` and `108-feature-extract-task-running-and-session-takeover-from-projectsview`, never in parallel: 107 changes `sehProject.ts`, `sehTasks.ts` and `taskRules.ts` too, and 108 moves task running.

## New dependencies

None.

## Existing code to reuse

- `src/main/seh/sehProject.ts` (`locateSeh`, `readSehConfig`, `readSehSnapshot`, `STEPS`), `sehWatch.ts` (`targets`), `ipc.ts`; `SehSnapshotDto` in `src/shared/sehTasks.ts`.
- `src/renderer/tasks/taskRules.ts` (`taskActions`, `commandText`, `commandInMessage`, `whyNone`), `TaskActions.tsx`, `TasksPanel.tsx`, `paletteTasks.ts`.
- `runTask`, `startForTask`, `insertTaskCommand`: in the task running module of 108, no longer in `ProjectsView.tsx`; `src/main/sessions/insertCommand.ts`.
- `src/main/seh/sessionTasks.ts` (`candidate`, `taskOfPrompt`, `taskSessionName`).
- `src/shared/fileReference.ts` and `src/main/sessions/insertedPaths.ts` — how 105 decides between a relative and an absolute path.
- The open-change reading of task 107 with the texts of the changes, for the prompts; its contract test, for the criterion about the log rows; `parseLog` and `changeOpen` in `.seh/scripts/task-state.cjs`, in the test only.
- `SehTaskContextDto` (`src/shared/sehTasks.ts`) and `sehTasksContext` in `src/main/seh/ipc.ts` — the open sessions of tasks, for the warning.
- `src/main/seh/trackerService.ts` — must stay idle without seh.
- `STRINGS` in `src/renderer/projects/strings.ts`.
- UX: toast actions (`src/renderer/ui/Toasts.tsx`), `window.seh.clipboard.writeText`, `.files-panel__notice` and `.tasks-actions__reason` in `src/renderer/styles/sessions.css`.
- Tests: `tests/main/{sehTasks,sessionTasks,insertCommand,sehTracker}.test.ts`, `tests/renderer/{tasksPane.dom,paletteTasks}.test.ts`.
- Existing tests that must change, and no others for this reason:
  - `sehRepo` in `tests/fixtures/sehProject.ts` writes no `.seh/`, so its project would count as one without seh. Give it a `.seh/VERSION` with the declared major version of 107; git does not keep an empty directory. It is used by `tests/main/{sehTasks,sessionTasks}.test.ts` and `tests/renderer/tasksPane.dom.test.ts`. `tests/fixtures/sehTracker.ts` has `.seh/scripts` already. Tests that write a config into a directory of their own need `.seh/` too where they expect commands.
  - `tests/renderer/tasksPane.dom.test.ts` checks "No harness.config.json in this directory, so there are no tasks." in three tests (lines 293, 304 and 351, and that it is absent at 302); it becomes the text of criterion 23. The first of them only removes the config, but the specs stay, so the tab would stay too: it must remove the specs as well.

Watch for:

- `commandInMessage` replaces only the first line break; these prompts have several.
- A harness may collapse a long paste in its input. Do the check of criterion 33 early, with the longest prompt and the method of `docs/lessons/general/verification.md` (real CLI, private tmux, dummy key, unreachable API). When a harness reports a shortened text, stop and report it; do not invent another way to recognise the prompt.
- `insertCommand` refuses a text with a tab or another control character (`UNSAFE`). Change texts come from a log anyone may write: clean them before they go into a prompt.
- `.seh/references/AGENTS.project.md` forbids an install in a project of a workspace, and `.seh/scripts/workspace.cjs` refuses the registry for it.
- `candidate` decides from the text alone whether a project is read. Keep ordinary prompts cheap: only the three first-line forms count.
- A pasted log row starts with `|`: check that the harness inputs take it as text.
- The line about the last review and the list of unmet criteria (Check it and Run it) are plain text for the agent; the app reads neither. The row with the list must stay one line.
- A review row counts only when its note begins `review: accepted` or `review: rejected`.
- The action's paths depend on the session that gets the prompt; `docs.*.path` in the snapshot is relative to the view.
- Without a config the watcher has no root today, so `docs/features` along the searched directories is not watched. `fs.watch` tests: `docs/lessons/typescript/fs-watch-tests.md`.

## What not to change

- Anything a project with seh present shows, inserts or recognises, and anything under a directory with `seh.workspace.json`.
- `.seh/` and its scripts.
- The safety check of `insertCommand` and the rule that Enter is never sent.
- `src/main/db/migrations.ts`.
