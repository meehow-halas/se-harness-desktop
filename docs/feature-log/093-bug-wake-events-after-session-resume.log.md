# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-22 | architect | spec | First spec and prompt. Both marks are lifted on main-process resume; no new dependencies; depends none; relates 016, 036, 087. |
| 2026-12-22 | architect | user decision | Q1: also fix the resumed child that sends no second end event (user: "Fix both"); title and writing spec+prompt approved by the same answer. |
| 2026-12-22 | implementer | reproduction | repro: npx vitest run tests/main/wakeResume.test.ts → 5 failed: no paste / "the orchestrator is not running" after resume and restart; resumed child queues no second end event.<br>Root cause: src/main/orchestration/wake.ts `ended` and commands.ts `endQueued` are never cleared; resume reuses the id. |
| 2026-12-22 | implementer | phase plan | phases: 1 reset methods (wake, commands); 2 resume hook, main wiring, tests |
