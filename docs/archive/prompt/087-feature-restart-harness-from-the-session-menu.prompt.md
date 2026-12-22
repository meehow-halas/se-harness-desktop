# Implementation prompt

## Goal

A "Restart harness" item in the session ··· menu (tile, tree row, open view). It is shown for running sessions that have a stored conversation id. After a confirmation, one main-process operation stops the harness and resumes it on the same conversation without waking the orchestrator. The task spec is the contract.

## Order

1. Main: a session-service restart operation (stop like `end`, then resume like `resumeOne`, through the start queue; no child-ended orchestration event for this stop). Add the IPC channel, the preload API and the DTO flag for "restartable". Tests against the service with stubbed tmux and signals.
2. Renderer: the `restart` menu action in the shared menu model, the confirmation dialog, and the wiring in the tile, tree row and open view handlers. On a failure after the stop, show the existing resume failure UI. Tests for the menu actions and the dialog.

## New dependencies

None.

## Existing code to reuse

- `src/main/sessions/sessionService.ts` — `end`, `resume` / `resumeOne`, `agentIdFlagKind`, `startQueue`.
- `src/main/sessions/ipc.ts` — `toSessionDto` (`resumable`), the `resume` handler.
- `src/main/orchestration/commands.ts` — `childEnded`, which the restart stop must not trigger.
- `src/shared/api.ts`, `src/preload/preload.ts` — the sessions API and the IPC names.
- `src/renderer/sessions/sessionMenu.ts` — `menuActionsFor`, `openViewActionsFor`, `rowMenuItems`, `sidebarActionPlan`, `LABEL`.
- `src/renderer/sessions/SessionDialogs.tsx` — `EndSessionDialog`, the model for the confirmation dialog.
- `src/renderer/sessions/useSessionResume.ts` — the in-flight guard and the failure state shown in the open view.
- `src/renderer/projects/ProjectsView.tsx` — `onTileAction`, `onSidebarAction`, the open view menu. `setAnnouncement` and the resume failure `Banner`.
- `src/renderer/ui/Dialog.tsx` — `Modal` (`busy`).
- `src/renderer/projects/strings.ts` — `STRINGS`, for the new copy.

## What not to change

- The behaviour of End session, of Resume, and of the automatic resume on open (036).
- `childEnded` semantics for every other way a child ends (harness exit, End session, lost).
- The harness command building for a normal start (`--session-id`), and which harnesses get a stored conversation id.
