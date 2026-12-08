---
id: 039-update-two-stale-tests-that-fail-on-clean-head
title: Update two stale tests that fail on clean HEAD (IconName set, default frame width)
status: done
type: bug
depends: []
relates: [037-live-git-branch-status-line-in-omp-and-claude-code-sessions]
tracker:
ui: false
---

# Update two stale tests that fail on clean HEAD (IconName set, default frame width)

## Abstract

Two tests fail on a clean `dev` HEAD because they still assert values that later, intended changes replaced: the IconName set (extended in 032) and the default width of a new workspace frame (reduced to one tile column in f2eb4eb). The failures block the full test run of task 037. This task updates both tests to the values the code is meant to have, without weakening them.

## Requirements

1. Steps to reproduce: on a clean `git archive HEAD` copy of `dev`, run `npx vitest run tests/main/projectStore.test.ts tests/renderer/criteria.dom.test.ts`.
2. Expected behaviour: both files pass.
3. Actual behaviour:
   - `tests/main/projectStore.test.ts` "stores frame geometry on the workspace and rejects sizes off the 8 px grid": expected width 784, received 272 (line 73).
   - `tests/renderer/criteria.dom.test.ts` "IconName is today's set plus restore, check, folder, trash and the Files pane icons (028 D11, 031)": the received set has extra names `view-source`, `view-formatted`, `view-pretty`, `view-raw`, `view-table`.
4. Environment: macOS (darwin), vitest from the repo; Node version unknown.
5. The correct values come from the code and its history, not from the failing test:
   - New frame default width is 272 px (one tile column: 2·8 + 240 + 16), height 224 px. Source: f2eb4eb "fix(canvas): new frame defaults to one tile column" (`NEW_FRAME_COLUMNS` 3 → 1 in `src/shared/canvasLayout.ts`), which updated `canvasLayout.test.ts` and `projectIpc.test.ts` but missed `projectStore.test.ts`.
   - The IconName set includes the five previewer view-switch icons added in 032 (9a43b86, `src/renderer/ui/Icon.tsx`; user decision Q6 in `docs/archive/feature-log/032-preview-files-in-the-side-pane.log.md`).

## Acceptance criteria

- The new-workspace assertion in `tests/main/projectStore.test.ts` expects width 272 and height 224.
- The rest of that test (stored geometry, off-grid x allowed, width off the 8 px grid rejected with /multiple of 8/) is unchanged.
- The IconName test still compares the exact sorted key set with `toEqual` (no `arrayContaining` or subset check) and lists `view-source`, `view-formatted`, `view-pretty`, `view-raw`, `view-table` in addition to the current names.
- The IconName test title names 032 as the source of the view icons.
- No file under `src/`, `resources/`, `package.json`, `package-lock.json` or `CHANGELOG.md` changes; no version bump (tests are outside shipped paths).
- `npx vitest run tests/main/projectStore.test.ts tests/renderer/criteria.dom.test.ts` passes.

## Architectural decisions

- Fix the tests, not the code: 272 and the `view-*` icons are intended behaviour from f2eb4eb and 032.
- Assert 272 as a literal, not via `NEW_FRAME_COLUMNS` / `frameWidthForColumns`, so the test still catches an accidental change of the default width.
- Keep the exact-set icon assertion so an unintended added or removed icon still fails.
