# Implementation prompt

## Goal

The Tasks tab offers Run it and Do it for a built task whose spec was changed. Spec: `docs/features/112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change.feature.md`.

## Order

1. Reading the log and the open-change rule, with the contract test.
2. The offered actions.
3. The guide.

## New dependencies

None.

## Existing code to reuse

- `src/main/seh/sehProject.ts` (`readSehSnapshot`) — task files and tracker content; `SehTaskDto` in `src/shared/sehTasks.ts`.
- `STEP_SKILLS` and `taskActions` in `src/renderer/tasks/taskRules.ts`.
- `.seh/scripts/task-state.cjs` (`parseLog`, `changeOpen`, both exported; `isChange`, `isCloseOut`, `isReport` beside them) — the rule to match; import them in the contract test only.
- `.seh/references/log.log.md` — both log forms.
- Tests: `tests/main/{sehTasks,sehTracker}.test.ts`.

Watch for:

- A row counts by its `agent` column and by how an item starts, a close-out by `action` being exactly `implemented`.
- `src/main/seh/sehWatch.ts` already watches the log folders.
- `runOnly` in `taskRules.ts`: a tracker task without a readable spec offers only Run it. Keep that.

## What not to change

- The actions of other statuses, their order and modes.
- `.seh/` and its scripts.
