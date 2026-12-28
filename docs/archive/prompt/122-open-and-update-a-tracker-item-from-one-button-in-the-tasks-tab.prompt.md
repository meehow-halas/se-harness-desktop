# Implementation prompt

## Goal

The tracker actions of the shown task are one right-aligned split button in the action row: "Open <KEY>" as an icon, "Update from <tracker>" in its menu, with a clear end of each update.

## Order

1. The split button with an icon as its main part, and its single-action form.
2. The button in the action row; "Open <KEY>" beside the title and "Show <tracker> item" go away. The row is also there when the tracker button is its only content.
3. Focus: after "Not now", after "Back to local files", and when controls go away.
4. The name "Update from <tracker>" and the sentence in its view; existing tests follow the new name.
5. Update feedback.
6. User guide.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/ui/SplitButton.tsx` — its main part takes only a text label today; `src/renderer/ui/Button.tsx` — `iconOnly`; `src/renderer/ui/Icon.tsx` — the icon set
- `src/renderer/tasks/TaskActions.tsx` — the action row; the condition that renders no row; `useKeptFocus`: its `PASSING` holds every `.split-button` and its fallback takes the first `.split-button__main`, which with no run action would be the tracker's "Open"
- `src/renderer/tasks/TasksPanel.tsx` — `link` (opens the item through `window.seh.shell.openExternal`), `showItem`, and `onBack`, which focuses `[data-action="show-item"]`, a control that goes away
- `src/renderer/tasks/trackerModel.ts` — `canShowItem`
- `src/main/seh/trackerService.ts` — `show` returns before the read ends. The end shows in the task's `tracker.item`: a new `readAt` is a success, `failure` without `reading` a failure. A dropped call ends with neither
- `src/renderer/tasks/TrackerParts.tsx` — `TrackerItemView` already announces "<Tracker> item read" in a hidden status: with the toast it would be said twice
- `tests/renderer/tasksTracker.dom.test.ts`, `tasksPane.dom.test.ts`, `tests/main/sehTracker.test.ts`, `sehPlain.test.ts` — existing test setups, with the old name

## What not to change

- What the update reads, tracker consent, and "Back to local files"
- How tracker item addresses are built, and the http/https check on opening external links
- The text buttons "Open <KEY>" in messages in place of a document and in the tracker view
- Look and behaviour of the run split buttons
- Links in the front matter and the back control: they belong to 121-open-related-tasks-from-the-front-matter-in-the-tasks-tab
- Task files: the Tasks tab stays read-only
