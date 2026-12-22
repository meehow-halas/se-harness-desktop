# Implementation prompt

Spec: `docs/features/090-bug-folder-watchers-test-flaky-under-load.feature.md`

## Goal

Make the one change-notification test in `tests/main/folderWatchers.test.ts` reliable without weakening it.

## Order

1. Change the test and run that file.
2. Run the full suite repeatedly.

## New dependencies

None.

## Existing code to reuse

- `tests/main/viewRootIpc.test.ts` — its rewrite-until-notified loop (around line 142)

## What not to change

- `src/`, including `src/main/files/watchers.ts`
- other tests, `vitest.config.ts`, `package.json`, `CHANGELOG.md`
- files of tasks 088 and 089 (uncommitted work in this checkout)
