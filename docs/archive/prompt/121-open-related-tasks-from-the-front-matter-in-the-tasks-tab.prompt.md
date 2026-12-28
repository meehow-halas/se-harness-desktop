# Implementation prompt

## Goal

`depends` and `relates` entries in a spec's front matter open the named task in the Tasks tab, and a back control returns step by step.

## Order

1. The front matter list parser and the task key matching move from the main process to `src/shared`, and the parser also gives the text offsets of each entry (without quotes, brackets, commas, `- ` and comments). The main process uses them with unchanged results.
2. Resolving entries to listed tasks (key, tracker key, project, own project), with unit tests.
3. Links in the formatted spec, from a file and from the tracker, with keyboard and accessible names.
   - Highlighting splits an entry: `099-a-b` becomes a number span and a string span, and quotes are inside the string span. So links are put around text offsets, after highlighting and sanitising, and may cover several spans. `textContent` of the block does not change.
   - The renderer drops `\r` from the block: offsets are those of the text as shown.
   - Tests: `NNN-slug`, quotes, multi-line, `- a` lines, a comment, markup in an entry.
   - Entries come from the shown text, which in the view of the tracker's version can differ from the local one. In `TrackerDocument` the memoised HTML depends on the resolver too, so links follow a new task list.
4. The stub's front matter above a tracker-kept spec. Today the snapshot does not give the stub's text to the renderer.
5. One show-task function for the palette, links, back and "Show <project>": finds by key or tracker key; opens the group; clears the search only when it hides the task; sets the Spec view for links and back; scrolls to and focuses the row, also after a project switch.
6. Back steps, kept per scope, and the one invariant that clears them. A pending project switch is not another selection.
7. User guide.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/tasks/TasksPanel.tsx` — the palette `reveal` effect (group, search, scroll, focus): the base of the shared function; `focusLater`; `showNamed` (project switch). `showNamed` cannot be used as it is: it finds by `key` only, always clears the search, does not focus the row and does not set the view
- `src/renderer/tasks/tasksModel.ts` — `matches`, `taskGroup`, `rowId`
- `src/renderer/tasks/viewState.ts` — state kept while the app runs. Its view key includes the project; back steps need the scope without it
- `src/main/seh/sehProject.ts` — `frontmatterList` and `isTaskKey`, to move to `src/shared`; `readTasks`: where the stub is read (`hasBody`)
- `src/renderer/files/markdownPreview.ts`, `src/renderer/files/FilePreviewer.tsx`, `src/renderer/tasks/TrackerParts.tsx` — where the formatted spec is rendered; the link option is passed only for the spec view
- `tests/renderer/tasksPane.dom.test.ts`, `tasksTracker.dom.test.ts`, `tasksSehDirectory.dom.test.ts`, `markdownPreview.dom.test.ts`, `tests/main/sehDepends.test.ts` — existing test setups

## What not to change

- Output of the Markdown preview for Files, Artifacts and backlog items
- Sanitising of rendered Markdown and escaping of tracker text
- How `depends` gates task actions
- Tracker reading and consent
- "Open <KEY>" beside the title and "Show <tracker> item": they belong to 122-open-and-update-a-tracker-item-from-one-button-in-the-tasks-tab
- Task files: the Tasks tab stays read-only
