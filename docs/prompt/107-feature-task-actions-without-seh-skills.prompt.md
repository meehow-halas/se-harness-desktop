# Implementation prompt

## Goal

Tasks are shown in projects without seh, and their actions insert a plain English prompt instead of a skill command. Spec: `docs/features/107-feature-task-actions-without-seh-skills.feature.md`.

## Order

1. Finding the project without a config, "seh is present", default statuses, watching.
2. The prompt texts and the reasons that disable actions, as pure functions.
3. Inserting, paths per session, the copyable message, the information line.
4. Recognising a submitted plain prompt; names and links.
5. The guide.

## New dependencies

None.

## Existing code to reuse

- `src/main/seh/sehProject.ts` (`locateSeh`, `readSehConfig`, `readSehSnapshot`, `STEPS`), `sehWatch.ts` (`targets`), `ipc.ts`; `SehSnapshotDto` in `src/shared/sehTasks.ts`.
- `src/renderer/tasks/taskRules.ts` (`taskActions`, `commandText`, `commandInMessage`, `whyNone`), `TaskActions.tsx`, `TasksPanel.tsx`, `paletteTasks.ts`.
- `runTask`, `startForTask`, `insertTaskCommand` in `src/renderer/projects/ProjectsView.tsx`; `src/main/sessions/insertCommand.ts`.
- `src/main/seh/sessionTasks.ts` (`candidate`, `taskOfPrompt`, `taskSessionName`).
- `src/shared/fileReference.ts` and `src/main/sessions/insertedPaths.ts` — how 105 decides between a relative and an absolute path.
- `src/main/seh/trackerService.ts` — must stay idle without seh.
- `STRINGS` in `src/renderer/projects/strings.ts`.
- UX: toast actions (`src/renderer/ui/Toasts.tsx`), `window.seh.clipboard.writeText`, `.files-panel__notice` and `.tasks-actions__reason` in `src/renderer/styles/sessions.css`.
- Tests: `tests/main/{sehTasks,sessionTasks,insertCommand,sehTracker}.test.ts`, `tests/renderer/{tasksPane.dom,paletteTasks}.test.ts`.

Watch for:

- `commandInMessage` replaces only the first line break; these prompts have several.
- A harness may collapse a long paste in its input. Check with real Claude Code and omp that the submitted prompt reaches the app's hook in full, so that the first line is still found: `docs/lessons/general/verification.md`.
- `candidate` decides from the text alone whether a project is read. Keep ordinary prompts cheap: only the three first-line forms count.
- The action's paths depend on the session that gets the prompt; `docs.*.path` in the snapshot is relative to the view.
- Without a config the watcher has no root today, so `docs/features` along the searched directories is not watched. `fs.watch` tests: `docs/lessons/typescript/fs-watch-tests.md`.

## What not to change

- Anything a project with seh present shows, inserts or recognises.
- `.seh/` and its scripts.
- The safety check of `insertCommand` and the rule that Enter is never sent.
- `src/main/db/migrations.ts`.
