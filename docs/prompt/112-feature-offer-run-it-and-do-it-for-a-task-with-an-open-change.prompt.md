# Implementation prompt

## Goal

The Tasks tab offers Run it and Do it for a built task whose spec was changed, marks it in the list and the palette, and shows what was changed. Spec: `docs/features/112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change.feature.md`.

## Order

1. The declared seh version and its comparison with `.seh/VERSION`.
2. Reading the log and the open-change rule, with the contract test; the "log not read" fact.
3. The offered actions and the version line.
4. The mark in the list and the palette; the text of the change and the way to the log document.
5. The guide.

This task comes first; the order is 112, 113, 107, 108, 114, 109, 110, 111. Task 107 changes the same files: do not build them in parallel. Task 113 may run in parallel only while this task does not touch `src/renderer/projects/ProjectsView.tsx`.

## New dependencies

None.

## Existing code to reuse

- `src/main/seh/sehProject.ts` (`readSehSnapshot`) — task files and tracker content; `SehTaskDto` in `src/shared/sehTasks.ts`.
- `src/renderer/tasks/paletteTasks.ts` and the row of the list for the mark; the document tabs of `TasksPanel.tsx` for opening the log.
- `STEP_SKILLS` and `taskActions` in `src/renderer/tasks/taskRules.ts`.
- `.seh/scripts/task-state.cjs` (`parseLog`, `changeOpen`, both exported; `isChange`, `isCloseOut`, `isReport` beside them) — the rule to match; import them in the contract test only.
- `.seh/references/log.log.md` — both log forms.
- Tests: `tests/main/{sehTasks,sehTracker}.test.ts`.

Watch for:

- A row counts by its `agent` column and by how an item starts, a close-out by `action` being exactly `implemented`.
- `src/main/seh/sehWatch.ts` already watches the log folders.
- "After **Stop reading** the log is unread" is there already: `TrackerService.snapshot` gives `NOT_READ` for every item without consent, and `withdraw` drops what was held. Build no separate state for it; only test it.
- `parseLog` also returns the header row of the table as an entry; it matches nothing.
- Tests of the version must not use only the declared value as a fixture.
- `runOnly` in `taskRules.ts`: a tracker task without a readable spec offers only Run it. Keep that.

## What not to change

- The actions of other statuses, their order and modes.
- `src/renderer/projects/ProjectsView.tsx`.
- `.seh/` and its scripts.
