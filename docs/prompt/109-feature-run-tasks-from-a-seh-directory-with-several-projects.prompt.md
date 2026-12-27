# Implementation prompt

## Goal

Tasks of a seh project can be run, named, linked and checked for dependencies from the Tasks tab, with commands that name the project. Spec: `docs/features/109-feature-run-tasks-from-a-seh-directory-with-several-projects.feature.md`.

## Order

1. Task identity with the project, across the shared types, rows, palette, starting state and links.
2. Commands, start directory, offered workspaces and the reasons that disable actions.
3. Plain prompts for projects without seh.
4. Recognising submitted commands and prompt files; session names; the session's project, also for child sessions.
5. Dependencies across projects.
6. The guide.

## New dependencies

None.

## Existing code to reuse

- The locator, the composed config and the project choice of `108-feature-show-tasks-of-a-seh-directory-with-several-projects`; the plain prompts, their paths and their recognition of `107-feature-task-actions-without-seh-skills`.
- `src/renderer/tasks/taskRules.ts` (`taskActions`, `commandText`, `reasonLines`), `TaskActions.tsx`, `tasksModel.ts` (`rowId`), `paletteTasks.ts`.
- `runTask`, `startForTask`, `startingTaskKey`, `showPaletteTask` in `src/renderer/projects/ProjectsView.tsx`.
- `src/main/seh/sessionTasks.ts` (`candidate`, `taskOfPrompt`, `taskSessionName`, `SessionTaskStore`), `src/main/seh/ipc.ts` (`sehTasksContext`), `src/main/sessions/ipc.ts` (`taskOf`).
- `src/main/orchestration/commands.ts` (`start`) — child sessions; the child runs in its parent's directory.
- `localState` and the `depends` loop in `src/main/seh/sehProject.ts`.
- seh's rules: `.seh/references/orchestration.md` R10 (Project selection, Task names, `depends`, Closed but not done); `.seh/scripts/dep-state`.
- Tests: `tests/main/{sessionTasks,sehTasks,orchestrationCommands}.test.ts`.
- UI parts of the **UX/UI decisions**: `reasonLines` and the soft-disabled `SplitButton` in `TaskActions.tsx`; `STRINGS.tasks` in `src/renderer/projects/strings.ts` (`needsDone`, `couldNotCheck`, `noWorkspace`, `workspacesUnread`); the project select and its switching behaviour of 108.

Watch for:

- `StartSessionInput` and `sessionStart` already take a `directory`.
- A task key is one path segment. Split a typed key at the first `/` only, and only in a seh directory.
- With `artifacts` the statuses, `agents.git` and the prefix come from the composed config, not from one file.
- The prompt of a child session may reach the app before or after the session is stored.

## What not to change

- The command, name and link rules in ordinary projects.
- `src/main/db/migrations.ts`.
- What `sehd` accepts from agents, and its limits.
- A session name the user gave.
