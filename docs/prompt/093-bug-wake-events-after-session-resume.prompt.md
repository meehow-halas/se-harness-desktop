# Implementation prompt

## Goal

A resumed or restarted orchestrator gets wake events again, a resumed child reports every later end, and an ended orchestrator still gets none. Spec: `docs/features/093-bug-wake-events-after-session-resume.feature.md`.

## Order

1. Reproduce both defects with failing tests (End session + Resume is enough; 087 is not needed).
2. Fix, covering the resume path, and check the 016 and 087 behaviour still holds.

## New dependencies

None.

## Existing code to reuse

- `src/main/orchestration/wake.ts` — `WakeEngine.drop` and its `ended` set.
- `src/main/orchestration/commands.ts` — `childEnded` and `endQueued`.
- `src/main/sessions/sessionService.ts` — `resumeOne`, the single resume path; it already notifies the status side after a successful resume (`status.started`, `status.conversationResumed`).
- `src/main/main.ts` — wiring of `onEnded` and the status store `exited` branch.
- `tests/main/wake.test.ts`, `tests/main/orchestrationCommands.test.ts` — existing fakes.

## What not to change

- Uncommitted 087 (Restart harness) changes are in this checkout and in review by another session. Do not revert, rewrite or commit them; they overlap `src/main/main.ts`, `src/main/orchestration/commands.ts` and `src/main/sessions/sessionService.ts`. A task worktree starts without them, so check that 087 is committed before relying on it.
- `docs/features/087-feature-restart-harness-from-the-session-menu.feature.md` and its log.
- 016 queue behaviour: events of an ended orchestrator are dropped, not replayed.
