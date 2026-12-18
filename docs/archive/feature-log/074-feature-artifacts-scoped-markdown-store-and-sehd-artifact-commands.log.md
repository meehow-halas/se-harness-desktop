# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-17 | architect | user decision | Q1: Split into 5 tasks: 074 store+sehd, 075 tab, 076 context, 077 notes (after 075), 078 export (after 074, 075). |
| 2026-12-17 | architect | user decision | Q2: Artifacts (tree, metadata, content) live in seh.db. |
| 2026-12-17 | architect | user decision | Q3: Per-node scope, child ≤ folder in same owner chain; narrowing refused unless --cascade; widening keeps children; move into narrower folder refused. |
| 2026-12-17 | architect | user decision | Q4: Session sees P+W+S, workspace P+W, project P; sehd sees and writes what the session view sees. |
| 2026-12-17 | architect | user decision | Q7: Claude Code and omp only; other harnesses refused. Child sessions do not see the orchestrator's session artifacts. |
| 2026-12-17 | architect | user decision | Q9: Archive/restore follow the owner; restore clash returns at root with " (restored)"; hard delete removes. |
| 2026-12-17 | architect | user decision | Q10: .md only, UTF-8, 256 KB, case-insensitive unique names, depth 16, --recursive delete, no trash; per-node version, stale write refused (replaces Q11 last-write-wins). |
| 2026-12-17 | architect | user decision | Q13: write/create content on stdin, not argv. Approval of specs 074–078: "Akceptuję z poprawkami". |
| 2026-12-17 | architect | spec | First spec and prompt. depends: none; relates: 075–078, 016.<br>Minor bump proposed at implementation, one entry for 074–078. |
| 2026-12-18 | implementer | implemented | phases: 1 store+migration; 2 sehd CLI+dispatch; 3 lifecycle+event (run merged, one Consultant pass: C1.1 applied, C1.2 applied, C1.3 applied, C1.4 skipped — Reviewer owns version/CHANGELOG)<br>Mode autonomous; work in launch checkout (worktree disabled), branch dev.<br>Q: create of a file reads stdin when not a TTY (empty stdin = empty file). Name uniqueness counts every live node of the folder, hidden ones too.<br>Files: src/main/artifacts/{scope,limits,store,commands}.ts, src/main/db/migrations.ts (v15), src/main/main.ts, src/main/{projects,sessions}/*, src/shared/api.ts, resources/bin/sehd, tests/main/artifacts.test.ts |
| 2026-12-18 | reviewer | accepted | Review: all requirements and ACs met (tests/main/artifacts.test.ts 32 pass, real sehd over the socket). Close-out clean; no open items.<br>Not done: minor version bump + CHANGELOG entry (needs user approval; autonomous cannot ask). Pre-existing 26 failures elsewhere untouched. |
