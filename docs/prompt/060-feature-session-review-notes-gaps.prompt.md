# Implementation prompt

## Goal

Close the known gaps of review notes (058 Changes, 059 Files): omp gate, Changes header count button, and the missing shared DOM tests.

## Order

1. Verify with real omp (`--approval-mode=always-ask`, fake `SEHD_HOOK`): which event arrives after a tool approval (`tool_approval_resolved`, `tool_execution_start`?), payload, subagents. Log the result. Decide (b) event, else (a) screen read.
2. omp gate: (b) hook event list `resources/status/omp-hook.ts`, `ompStatus` in `src/main/status/adapters.ts`; tests in `tests/main/statusAdapters.test.ts`, `tests/main/ompHook.test.ts`. Or (a) IPC over `inputLineEmpty` / `omp.json` pattern feeding `ompInputEmpty` in `ChangesPanel.tsx:509` and the Files wiring. DOM gate test per pane.
3. Changes header count as button (`ChangesPanel.tsx` ~1012), mirroring the Files count button; DOM test.
4. DOM tests: multi-file reference menu, popover resize, ProjectsView owner placement, popover anchor at selection start (both panes). Mutation-check each.

## New dependencies

None.

## Existing code to reuse

- `insertGate` (`src/shared/reviewNotes.ts`), `inputLineEmpty` (`src/main/orchestration/wake.ts`), `tests/main/ompHook.test.ts`, `tests/renderer/reviewNotesPersistence.dom.test.ts`, `tests/renderer/changesNotes.dom.test.ts`, the 059 Files count button.

## What not to change

- 058 / 059 behaviour beyond the above; Claude Code status mapping; spec files of 058 and 059.
