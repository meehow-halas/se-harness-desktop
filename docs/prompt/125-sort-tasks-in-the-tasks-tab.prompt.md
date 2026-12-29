# Implementation prompt

## Goal

The user can sort the tasks inside every group of the Tasks tab by Finished, Created, Modified or Name, in both directions, and the choice is remembered for the whole app.

## Order

1. Dates of a task from its log, given with the task in the snapshot.
2. The order inside groups for tasks and Backlog items, including missing and equal values.
3. The sort control and the saved choice, by the spec's UX/UI decisions.
4. The user guide.

## New dependencies

None.

## Existing code to reuse

- `src/main/seh/sehLog.ts` — `parseLog` splits a log into entries (it drops the date today); `isReport` shows how a review report is recognised
- `src/main/seh/sehProject.ts` — `readTasks` builds the tasks for a project and for a seh directory; `readChanges` already reads some of the logs, so do not read the same file twice
- `src/main/seh/sehWatch.ts` — already watches the log folders
- `src/renderer/tasks/tasksModel.ts` — `taskRows` builds the groups and rows, `taskName` is the shown name
- `src/renderer/notes/footerExpanded.ts` — one app-wide `ui_state` value shared by mounted views
- `src/renderer/ui/Menu.tsx` — the shared menu, to get the checked state; `src/renderer/find/ListSearchRow.tsx` — the toolbar that takes the sort button

## What not to change

- The order of `tasks` in the snapshot, and `src/renderer/tasks/paletteTasks.ts`
- `openChanges` in `src/main/seh/sehLog.ts` — a contract test compares it with `.seh/scripts/task-state.cjs`
- `.seh/`, and the task and log files of the projects shown
- Tracker reading and its consent
- The database schema
