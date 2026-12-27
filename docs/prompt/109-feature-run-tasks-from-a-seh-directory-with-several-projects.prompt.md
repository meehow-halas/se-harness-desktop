# Implementation prompt

## Goal

Tasks of a seh project can be run, named, linked and checked for dependencies from the Tasks tab, with commands that name the project. Spec: `docs/features/109-feature-run-tasks-from-a-seh-directory-with-several-projects.feature.md`.

## Order

1. Task identity with the project, across the shared types, rows, palette, starting state and links.
2. Commands, start directory, offered workspaces and the reasons that disable actions; Run in new session.
3. Plain prompts for projects without seh, with the information line of 107 and its **Copy install command** for the three cases in a seh directory.
4. Recognising submitted commands and prompt files; session names; the message for a key held by two projects; the starting project of a session, also of a child session; the line that names the task of another project, with **Show <project>**.
5. Dependencies across projects.
6. The guide.

Build it after task 114. 108, 114, 109 and 110 are released together.

## New dependencies

None.

## Existing code to reuse

- The locator and the composed config of `108-feature-show-tasks-of-a-seh-directory-with-several-projects` (add `agents.git` to the values it gives and to its contract test); the project choice and the selector of `114-feature-tasks-tab-for-the-projects-of-a-seh-directory`; the task running and takeover modules of `113-feature-extract-task-running-and-session-takeover-from-projectsview`; the plain prompts, their paths, their recognition and the information line of `107-feature-task-actions-without-seh-skills`.
- `src/renderer/tasks/taskRules.ts` (`taskActions`, `commandText`, `reasonLines`), `TaskActions.tsx`, `tasksModel.ts` (`rowId`), `paletteTasks.ts`.
- `runTask`, `startForTask`, `startingTaskKey`: in the module of task 113, no longer in `ProjectsView.tsx`; `showPaletteTask` in `src/renderer/projects/ProjectsView.tsx`.
- `src/main/seh/sessionTasks.ts` (`candidate`, `taskOfPrompt`, `taskSessionName`, `SessionTaskStore`), `src/main/seh/ipc.ts` (`sehTasksContext`), `src/main/sessions/ipc.ts` (`taskOf`).
- `src/main/orchestration/commands.ts` (`start`) — child sessions; the child runs in its parent's directory.
- `localState` and the `depends` loop in `src/main/seh/sehProject.ts`.
- seh's rules: `.seh/references/orchestration.md` R10 (Project selection, Task names, `depends`, Closed but not done); `.seh/scripts/dep-state`.
- Tests: `tests/main/{sessionTasks,sehTasks,orchestrationCommands}.test.ts`.
- UI parts of the **UX/UI decisions**: `reasonLines` and the soft-disabled `SplitButton` in `TaskActions.tsx`; `STRINGS.tasks` in `src/renderer/projects/strings.ts` (`needsDone`, `couldNotCheck`, `noWorkspace`, `workspacesUnread`); the project select of 114.

Watch for:

- An unmet dependency disables Run it and Do it, never Check it (`taskActions` in `src/renderer/tasks/taskRules.ts`). **Run in new session** follows the reason of each action, not one reason for the whole task.
- `StartSessionInput` and `sessionStart` already take a `directory`.
- A task key is one path segment. Split a typed key at the first `/` only, and only in a seh directory.
- With `artifacts` the statuses, `agents.git` and the prefix come from the composed config, not from one file.
- `sessions.directory` holds only a directory chosen for the session; `null` is usual. Use the rule `sessionService` uses to start and resume (`session.directory ?? workspace.directory ?? project.directory`), not a reading of the column and not the directory the harness reports with a prompt. Compare resolved paths. Start task sessions with `directory` set to the seh directory; their child sessions inherit it (`src/main/orchestration/commands.ts:225`). No migration.
- `workspacesOf` in `src/main/main.ts` gives no workspaces for a session today: give the ones of the sidebar project of the session's workspace, and let `sehTasksContext` in `src/main/seh/ipc.ts` filter them by seh directory through the locator of 108. In an ordinary project the session view must still get none.
- The last named task of a session is not the newest row of `session_tasks`: a link is stored once, when the task is first named. Keep it in memory.
- `.seh/references/AGENTS.project.md`: never an install in a project of a workspace. The install command is for the seh directory only.
- The sign of a missing merge reads local refs only: no fetch, no `gh`.
- The project of a child session comes from the prompt given to `start`, so it is known when the session is created; the hook's report of that prompt changes nothing.

## What not to change

- The command, name and link rules in ordinary projects.
- `src/main/db/migrations.ts`.
- What `sehd` accepts from agents, and its limits.
- A session name the user gave.
