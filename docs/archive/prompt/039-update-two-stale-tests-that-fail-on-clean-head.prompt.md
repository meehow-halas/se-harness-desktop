# Prompt: 039-update-two-stale-tests-that-fail-on-clean-head

Spec: `docs/features/039-update-two-stale-tests-that-fail-on-clean-head.feature.md`.

## Goal

Make the two stale tests match the intended code values (272 px default frame width; IconName set with the 032 `view-*` icons) without weakening them.

## Order

1. `tests/main/projectStore.test.ts`: update the default-width expectation of the new workspace (around line 73) to 272; keep everything else in the test.
2. `tests/renderer/criteria.dom.test.ts`: add the five `view-*` names to the expected IconName set (around lines 268-274), keep `toEqual` on the sorted keys, and mention 032 in the test title.
3. Run only `npx vitest run tests/main/projectStore.test.ts tests/renderer/criteria.dom.test.ts` and report the real output.

## New dependencies

None.

## Reuse

- Source of truth: `src/shared/canvasLayout.ts` (`NEW_FRAME_COLUMNS`, `frameWidthForColumns`), `src/renderer/ui/Icon.tsx` (`ICONS`).
- Reference for the width change: commit f2eb4eb and `tests/main/canvasLayout.test.ts`.

## What not to change

- No application code: `src/`, `resources/`.
- No version bump: `package.json`, `package-lock.json`, `CHANGELOG.md` stay as they are.
- Task 037 files (spec, prompt, log, and its in-progress working-tree changes).
- Do not use subset matchers, `.skip`, or delete assertions.
