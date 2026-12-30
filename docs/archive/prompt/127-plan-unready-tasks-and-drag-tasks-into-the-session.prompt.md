# Implementation prompt

Spec: `docs/features/127-plan-unready-tasks-and-drag-tasks-into-the-session.feature.md`.

## Goal

Unready tasks are planned from the Tasks tab and stand out in the list, and tasks and backlog items can be dragged onto the harness.

## Order

1. The readiness rule and the actions it gives.
2. The **Plan it** text with and without seh, the session link and the session name.
3. The mark and the row menu.
4. Dragging tasks and backlog items.
5. The guide.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/tasks/taskRules.ts` — action rules, `hasPrompt`, `noPrompt`, `itemReason`
- `src/renderer/tasks/ItemActions.tsx`, `src/renderer/tasks/TaskActions.tsx` — the split button, workspace menu and "Run in new session"
- `src/renderer/tasks/useTaskRunner.ts`, `src/renderer/tasks/plainPrompt.ts` — inserting a command or a plain prompt
- `src/shared/itemPrompt.ts` — the mode sentences of the plain planning prompt
- `src/shared/sehTasks.ts`, `src/main/seh/sessionTasks.ts`, `src/main/sessions/ipc.ts` — the skill list, prompt recognition, session names and links
- `src/renderer/tasks/tasksModel.ts` — `rowChips`; `src/renderer/tasks/trackerModel.ts` — `trackerPart`, `trackerPromptLine`
- `src/renderer/files/filesModel.ts` (`FILES_DRAG_TYPE`), `onDragStart` in `src/renderer/files/FilesPanel.tsx`, `harnessDrop` in `src/renderer/projects/ProjectsView.tsx` — the drag and the drop
- `insertIntoHarness` in `src/renderer/projects/ProjectsView.tsx`, `.files-drag-image` in `src/renderer/styles/sessions.css` — the menu insert and the drag image

## What not to change

- The **Plan it** texts of backlog items
- `src/main/sessions/insertedPaths.ts` — the reference format
- `.seh/` and the seh skills
- The drags from Files, Artifacts and the OS
