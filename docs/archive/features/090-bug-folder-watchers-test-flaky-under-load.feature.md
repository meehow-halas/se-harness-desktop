---
id: 090-bug-folder-watchers-test-flaky-under-load
title: folderWatchers change-notification test fails intermittently under full test load
status: done
type: bug
depends: []
relates: [031-browse-project-workspace-and-session-files-in-the-side-pane, 063-bug-unit-tests-green-on-macos-and-linux]
tracker:
ui: false
---

# folderWatchers change-notification test fails intermittently under full test load

## Abstract

`tests/main/folderWatchers.test.ts`, "reports a change in a watched folder with its scope key and path", fails intermittently under full `npm test` load. It writes one file right after `fs.watch()` returns. On macOS under load the watch may not be armed yet, so that event is lost. The test must pass reliably for anyone running the suite.

## Requirements

- Steps to reproduce: run the full `npm test` repeatedly on macOS.
- Expected: the test passes every run.
- Actual: it sometimes fails, with `seen[0]` undefined after about 2 s of polling.
- Environment: macOS, Node 22.
- Evidence (probe reported in the request): under 6 writer processes plus CPU load, 4 of 60 immediate writes were never delivered within 10 s. With 100 ms between watch and write, 0 of 60 were lost. Idle or CPU-only load lost 0 of 100.
- The test keeps making changes in the watched folder until the first notification arrives, within a bounded wait.
- Only `tests/main/folderWatchers.test.ts` changes. Nothing under `src/` changes, because the product code cannot observe when the watch is armed.
- The uncommitted work of tasks 088 and 089 is not touched.

## Acceptance criteria

- The final assertion is unchanged: `seen[0]` equals `{ scopeKey: 'project:p1', path: '' }`.
- The test still fails if `FolderWatchers` never notifies. Its wait ends before the 15 s test timeout, so the failure is reported by the assertion.
- The watcher is still released with `unwatch`.
- The test file passes, and 5 consecutive full `npm test` runs show no failure of this test.
- The task's diff contains no change under `src/`, and no version or changelog change.

## Architectural decisions

- Retry the write rather than add a fixed delay after `watch()`: a delay only guesses how long arming takes under load.
- No readiness signal or polling fallback in the product: `fs.watch` gives no arming notice, and this task fixes the test.
