# Implementation prompt

## Goal

A parked item can be handed to an agent that turns it into a plan, and the item shows the sessions that work on it.

## Order

1. Before the UI: write the longest seh text and check criterion 14 in the real Claude Code and omp. Drafts passed in both, but the final text has to be checked again. If either harness does not take the command, stop and report it.
2. The texts with and without seh, the disabling reasons, insertion and its messages.
3. New sessions: their name, project and link to the item; recognising a submitted text; "Sessions: N".
4. Guide, then a click-through in the dev build for an ordinary project, a project without seh and a seh directory.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/tasks/TaskActions.tsx`, `taskRules.ts`, `useTaskRunner.ts`, `plainPrompt.ts` — modes, reasons, Run in new session, insertion, copying a refused text
- `src/renderer/projects/ProjectsView.tsx` — where `runTask` is wired
- `src/main/sessions/ipc.ts` (`taskOf`), `src/shared/api.ts` — a session start takes only a task skill and key today
- `src/main/seh/sessionTasks.ts`, `src/main/sessions/sessionName.ts` — session names, `SessionTaskStore` for the links of items, recognising a submitted prompt; `apply` also drives the notice "This session works on <task>.", which an item must not set. A line that starts with `/` gives no automatic name
- `src/main/seh/ipc.ts` — the sessions given to the tab
- `src/main/sessions/insertedPaths.ts` — `promptPathTexts`, paths for a plain prompt
- `resources/status/omp-hook.ts` — reports a typed `/` line as it was pasted
- `tests/main/sehFixtures.ts`, `tests/renderer/tasksPane.dom.test.ts`, `tests/renderer/tasksSehDirectory.dom.test.ts` — fixtures and DOM tests
- `src/renderer/ui/SplitButton.tsx`, the `.tasks-actions` styles; new strings in `STRINGS.tasks`

## What not to change

- The first lines of the plain task prompts, which the app recognises
- The names and links that task commands and prompts give a session
- `.seh/`, the skills and `harness.config.json`
