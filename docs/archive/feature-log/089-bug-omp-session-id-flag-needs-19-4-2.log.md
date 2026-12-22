# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-21 | architect | spec | First spec and prompt. Cause: src/main/sessions/sessionService.ts:200. relates 036, 088; no depends. |
| 2026-12-21 | architect | user decision | Q1: title, spec and prompt approved — user: "Approve spec" |
| 2026-12-21 | architect | user decision | Q2: "Raise and gate" — omp minimum 19.4.2 and --session-id only for omp >= 19.4.2 |
| 2026-12-21 | architect | decision | Q3: unread omp version = older (no flag, no id). Q4: stored ids still resume at any detected version; no migration.<br>Q5: gate uses the stored detected version, no probe per start. ui: false. |
| 2026-12-21 | implementer | start | run started in launch checkout |
| 2026-12-21 | implementer | reproduction | repro: npx vitest run tests/main/agentResume.test.ts — omp 19.4.0/19.4.1/unread: argv holds --session-id (3 failed).<br>Cause: src/main/sessions/sessionService.ts:193 ignores the detected version; omp < 19.4.2 rejects the flag. |
| 2026-12-21 | implementer | phase plan | phases: 1 gate the session id by omp version; 2 raise omp minimum, tests, guide |
| 2026-12-21 | implementer | implemented | Git off (worktree disabled): launch checkout, branch dev. Gate session id by omp version; omp minimum 19.4.2; tests; guide.<br>Files: src/main/sessions/sessionService.ts, src/main/harness/versions.ts, tests/main/agentResume.test.ts, tests/main/harnessVersions.test.ts, tests/main/harnessService.test.ts, docs/guide/harnesses.md<br>C1: continue (pass 1) — C1.1 applied<br>C2: continue (pass 1) — C2.1 stale, C2.2 skipped<br>C2.1: stale — temporary real-omp probe was removed before the report (ls tests/main/tmp089*: no file)<br>C2.2: skipped — concerns a file this task does not change: CHANGELOG.md, package.json (Reviewer records)<br>repro: fixed — npx vitest run tests/main/agentResume.test.ts: 20 passed<br>repro: fixed — real omp 19.4.0 (release asset, sha256 matches) via SessionService in tmux: running, onboarding screen; with detectedVersion forced to 19.4.2 the same binary exits 2 |
| 2026-12-21 | reviewer | start | review started |
| 2026-12-21 | reviewer | review | review: accepted<br>⚠️ tests/main/folderWatchers.test.ts:49 failed once (untouched code); passed 3/3 alone and full rerun 2628/2628.<br>User acceptance: "Accept" |
| 2026-12-21 | reviewer | version | version: 0.23.0 → 0.23.1 (patch) — bug fix under shipped paths; 0.23.0 already tagged |
| 2026-12-21 | reviewer | blocked | set-status done refused: tests/main/folderWatchers.test.ts:49 failed (untouched code, intermittent). Status stays in review; rerun set-status. |
