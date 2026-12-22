# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-22 | architect | spec | First spec and prompt. Both marks are lifted on main-process resume; no new dependencies; depends none; relates 016, 036, 087. |
| 2026-12-22 | architect | user decision | Q1: also fix the resumed child that sends no second end event (user: "Fix both"); title and writing spec+prompt approved by the same answer. |
| 2026-12-22 | implementer | reproduction | repro: npx vitest run tests/main/wakeResume.test.ts → 5 failed: no paste / "the orchestrator is not running" after resume and restart; resumed child queues no second end event.<br>Root cause: src/main/orchestration/wake.ts `ended` and commands.ts `endQueued` are never cleared; resume reuses the id. |
| 2026-12-22 | implementer | phase plan | phases: 1 reset methods (wake, commands); 2 resume hook, main wiring, tests |
| 2026-12-22 | implementer | implemented | Branch dev (launch checkout), on a5cd90f. Resume lifts both marks: new revive, sessionResumed, onResumed hook.<br>Files: src/main/{main.ts,orchestration/{commands,wake,resumed}.ts,sessions/sessionService.ts}, tests/main/wakeResume.test.ts.<br>repro: fixed — npx vitest run tests/main/wakeResume.test.ts, 8 passed.<br>C1: continue (pass 1) — C1.1 applied<br>C2: continue (pass 1) — C2.1 applied |
| 2026-12-22 | reviewer | review started | Round 1, launch checkout (dev), uncommitted changes on 85ffed6. |
| 2026-12-22 | reviewer | review | review: rejected<br>❌ repro: entry names the root cause without `path:line` (files and symbols only). Add a `repro:` entry with the lines; no code change needed. |
| 2026-12-22 | implementer | reproduction | repro: root cause src/main/orchestration/wake.ts:36 (`ended`) and src/main/orchestration/commands.ts:83 (`endQueued`), lines at a5cd90f: neither was cleared on resume, so the ended mark outlived it. |
| 2026-12-22 | implementer | implemented | Review round 1 fix: added repro path:line; no code change. |
| 2026-12-22 | reviewer | review started | Round 2, launch checkout (dev), uncommitted changes on 85ffed6. |
| 2026-12-22 | reviewer | review | review: accepted<br>Round 2: npx vitest run tests/main/wakeResume.test.ts 8 passed; npm test 2664 passed; typecheck clean. User acceptance: "Accept". |
