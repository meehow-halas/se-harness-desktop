# Feature log: 039-update-two-stale-tests-that-fail-on-clean-head

| date | agent | action | note |
|------|------|--------|------|
| 2026-12-08 | architect | user decision | Q1: title "Update two stale tests that fail on clean HEAD (IconName set, default frame width)", type bug, ui false — user approval: "Tak, zatwierdzam". |
| 2026-12-08 | architect | user decision | Q2: spec and prompt draft approved as presented — user approval: "Tak, zatwierdzam". |
| 2026-12-08 | architect | spec | First spec and prompt. Read back: present, status todo.<br>272 intended: f2eb4eb NEW_FRAME_COLUMNS 3→1 (src/shared/canvasLayout.ts); missed tests/main/projectStore.test.ts:73.<br>view-* icons intended: 9a43b86 (032) src/renderer/ui/Icon.tsx:49-54, 032 log Q6.<br>depends none; relates 037 (blocked by these failures). Tests only, no version bump. |
| 2026-12-08 | implementer | start | Worktree off: work in launch checkout. Status in progress. Phases: both test updates (one phase). |
| 2026-12-08 | implementer | reproduction | repro: `npx vitest run tests/main/projectStore.test.ts tests/renderer/criteria.dom.test.ts` → 2 failed: expected 784 got 272; IconName set has extra view-*.<br>Cause: tests/main/projectStore.test.ts:73 not updated by f2eb4eb (src/shared/canvasLayout.ts NEW_FRAME_COLUMNS 1); tests/renderer/criteria.dom.test.ts:268-274 not updated by 032 (src/renderer/ui/Icon.tsx:49-54). |
| 2026-12-08 | implementer | implementation | repro: fixed — `npx vitest run tests/main/projectStore.test.ts tests/renderer/criteria.dom.test.ts`, 31 passed; typecheck exit 0.<br>Consultant phase 1: continue. C1.1 (commit hash in test comment): skipped, the hash names the source of 272.<br>Launch checkout (worktree off). Files: tests/main/projectStore.test.ts, tests/renderer/criteria.dom.test.ts. |
| 2026-12-08 | reviewer | review started | Round 1. Status in review. Launch checkout (worktree off). |
| 2026-12-08 | reviewer | review | Round 1 ✅, no ❌. Accepted: "Tak, akceptuję".<br>✅ tests/main/projectStore.test.ts:74 width 272, :75 height 224, rest unchanged; tests/renderer/criteria.dom.test.ts:273-277 exact toEqual + 5 view-*, title names 032; vitest 2 files / 31 tests pass; repro entries complete.<br>⚠️ uncommitted src/, resources/, package*.json, CHANGELOG.md changes in checkout belong to 037, not 039. |
