---
group: typescript
topic: fs-watch-tests
paths:
  - "tests/main/**/*.test.ts"
---

# Tests that wait for fs.watch

## Rule

- A test that waits for an `fs.watch` notification repeats the change until it arrives, within a deadline shorter than the test timeout; it never relies on a single write right after `fs.watch()`.

## Why

- On macOS under load the watch starts with a delay, so the first write can be lost and the test fails at random.

## In this project

- Retry loop to reuse — `tests/main/folderWatchers.test.ts`, `tests/main/viewRootIpc.test.ts`

## Evidence

- `tests/main/folderWatchers.test.ts` (task 090) — 18 of 60 runs failed under file churn before the fix, 0 of 60 after.
