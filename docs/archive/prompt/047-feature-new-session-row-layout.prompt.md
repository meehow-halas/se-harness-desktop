# Prompt: 047-feature-new-session-row-layout

## Goal
When a session is created, widen its workspace frame one column at a time (up to N columns, setting, default 3) while the frame is a single full row, so tiles form rows instead of a tall column. Spec: `docs/features/047-feature-new-session-row-layout.feature.md`.

## Order (phases)
1. Pure decision function + unit tests in `src/shared/canvasLayout.ts` (inputs: frame, tile count after creation, N, other frames; output: new width or unchanged; uses `columnsFor`, `frameWidthForColumns`, `overlaps`/`isFree`).
2. Setting: key, default, clamp helper (model on `MAX_CHILDREN_*` in `src/shared/orchestration.ts` and `src/renderer/settings/GeneralView.tsx`, strings in `src/renderer/projects/strings.ts`), field in Settings > General.
3. Wire into session creation in main (find the place that calls `fitFrames` in `src/main/projects/ipc.ts` / `sessionService.ts`), persist via `projectStore.setGeometry`; notify the renderer as other geometry changes do.
4. Manual check of the canvas with N=1,2,3 and the 2x2 case.

## Dependencies
None new.

## Reuse
`src/shared/canvasLayout.ts` (geometry, `fitLayout`, `isFree`), `src/main/projects/projectStore.ts` (`fitFrames`, `setGeometry`), existing settings get/set (`window.seh.settings`), `NumberField` in `src/renderer/ui/Forms`.

## Do not change
Frame resize/drag behaviour, `hugLayout` at start, push-down rules, stored geometry of existing frames, `NEW_FRAME_COLUMNS` (new frame stays 1 column), DB schema. Per project rules a shipped-path change bumps the version and extends `CHANGELOG.md` (minor: new setting; propose and wait for approval).
