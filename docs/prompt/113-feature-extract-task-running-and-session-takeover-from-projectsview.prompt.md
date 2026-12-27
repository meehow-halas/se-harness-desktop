# Implementation prompt

## Goal

Task running and the session takeover leave `src/renderer/projects/ProjectsView.tsx` for modules of their own, with no change in behaviour. Spec: `docs/features/113-feature-extract-task-running-and-session-takeover-from-projectsview.feature.md`.

## Order

1. Tests for what is not covered yet, against the present code.
2. The takeover.
3. Task running.

Build it before `107-feature-task-actions-without-seh-skills`, which changes task running. It may run in parallel with `112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change` only while 112 does not touch `ProjectsView.tsx`.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/ProjectsView.tsx`: `takeoverSource`, `takeoverSourceRef`, `takeOver` (from line 719); `insertTaskCommand`, `runTask`, `startForTask`, `startingTasks`, `showHarnessOf` (from line 2450); `startAndShow`, which both use.
- `takenOverLayout`, `layoutKey`, `copyExpansion`, `quickStartFor`.
- Tests: `tests/renderer/{sessionTakeover.dom,tasksPane.dom,projectsViewOwner.dom}.test.ts`.

Watch for:

- The refs hold the newest render's values for callbacks of earlier ones; a plain function argument would freeze them.
- `startingTasksRef` blocks a second press before the next render; state alone does not.
- `createdId`, `userMovedId` and `quietShellId` are also read by the focus handling that stays in the view.

## What not to change

- Any text, announcement, stored key, preload call or its order.
- The assertions of existing tests.
- Other parts of `ProjectsView.tsx`; the main process.
