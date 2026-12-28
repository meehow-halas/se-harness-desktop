# Implementation prompt

## Goal

Rows of the Tasks tree are named by title, with the file name as the fallback; a task row shows its number as a separate, distinct element; the row tooltip is only the path of the file.

## Order

1. The name, number and file of a task as pure helpers, with tests.
2. Task and backlog rows, their tooltips and the look of the number, with tests. Check the layout at narrow pane widths in a real browser window, since jsdom has no layout.
3. Guide text.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/tasks/TasksPanel.tsx` — draws both rows; the task label is also the tooltip today
- `src/renderer/tasks/tasksModel.ts` — pure helpers of the list; `originChips` adds the tracker key chip and is also used by the palette
- `src/shared/sehTasks.ts` — `SehTaskDto.tracker` has the item's key, `SehTaskDto.docs` each document's state and path, `SehItemDto.path` the item's path
- `src/main/seh/sessionTasks.ts` — `taskSessionName` is a reference only for the order (tracker key first, then the key's own number). Do not copy its `/^\d+/`: it gives `2` for `2fa-login` and nothing for an unbound `GG-2455-login`, against criterion 3
- `src/main/seh/sehConfigValues.ts` — the form of a Jira key; a reference for the pattern, not a renderer import
- `.palette__status-text` in `src/renderer/styles/app.css` — how a chip's text is cut with an ellipsis: `.chip` is `inline-flex`, so `text-overflow` needs an inner element around the text
- `src/renderer/styles/sessions.css`, `src/renderer/styles/tokens.css` — row styles and tokens
- `tests/renderer/tasksPane.dom.test.ts`, `tests/renderer/tasksBacklog.dom.test.ts`, `tests/renderer/tasksSehDirectory.dom.test.ts`, `tests/renderer/tasksTracker.dom.test.ts`, `tests/renderer/paletteTasks.test.ts` — some tests find rows by key, `tasksBacklog.dom.test.ts` checks the old tooltip, and `tasksTracker.dom.test.ts:404` takes the first `.chip` of a row, which will be the number
- `src/renderer/styles/base.css` — the shared `.chip` and its variant `.chip--square`: the base for the number label

## What not to change

- `src/main/seh/` and `src/shared/sehTasks.ts` — titles, keys and paths are already there
- What the palette shows (`src/renderer/tasks/paletteTasks.ts`, `src/renderer/projects/CommandPalette.tsx`), including its tracker key chip
- Search, grouping, and the content and order of the other chips in `src/renderer/tasks/tasksModel.ts`
- The document header in `src/renderer/tasks/TasksPanel.tsx`
- What existing tests check, apart from the expectations criterion 16 names: change only how a row or a chip is found. This includes checks that a row is absent: `tasksPane.dom.test.ts:1005` looks for the text `002-login`, which no titled row holds any more, so it would always pass. Find such rows by `data-row` (`task:002-login`)
- `.claude/rules/ux-chips.md` and `docs/designs/ux-conventions.md` — the spec records both exceptions
