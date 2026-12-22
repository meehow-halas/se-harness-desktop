# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-21 | architect | spec | First spec and prompt. Test-only fix (retry the write, no fixed delay); no `src/` change, no dependencies.<br>User approval of the proposal: "Yes, don't ask again". |
| 2026-12-21 | implementer | start | Run started in launch checkout (worktree off). |
| 2026-12-21 | implementer | reproduction | repro: `vitest run tests/main/folderWatchers.test.ts` x60 under 6 fs-churn processes: 18 failures, `expected undefined to deeply equal {...}`.<br>Root cause: tests/main/folderWatchers.test.ts:46 writes once, before macOS has armed the fs.watch of src/main/files/watchers.ts:15; that event is never delivered. |
| 2026-12-21 | implementer | phase plan | phases: 1 retry the write in the test; 2 verify under load and full suite |
| 2026-12-21 | implementer | implemented | Launch checkout. tests/main/folderWatchers.test.ts: rewrite until notified (10 s bound), same assertion.<br>repro: fixed — 60 runs under 6 fs-churn processes, 0 failures (was 18); 5 full `npm test` 2628/2628; silent watcher still fails the assertion.<br>C1: continue (pass 1) — no findings<br>C2: continue (pass 1) — no findings |
| 2026-12-21 | reviewer | start | Review started (round 1). |
| 2026-12-21 | reviewer | review | review: accepted<br>Verified: 5 full `npm test` 2628/2628; 30 loaded runs of the test file 0 failures; typecheck OK.<br>⚠️ close-task adds the seh change-record line to CHANGELOG.md [Unreleased]; spec AC "no changelog change" read as covering the implementation diff. |
