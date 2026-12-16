# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-16 | architect | user decision | Q1: mode autonomous, no questions (user: "nie pozostawiaj otwartych zagadnień"). Linux plan split into 063–068; this task first, because Linux CI runs `npm test` before packaging. |
| 2026-12-16 | architect | user decision | Q2: fix rule per failure = stale / environment / defect, decided against the latest accepted spec; no skip or loosening (AGENTS.md "Tests", user CLAUDE.md). |
| 2026-12-16 | architect | spec | First spec and prompt.<br>Evidence: CI run 49844410255 linux-x64 = 30 failed; local macOS run of the same 7 files = 26 failed (projectIpc 16, archiveDeleteWorkspace 7, sidePaneTone 2, uiWrappers.scan 1).<br>Linux-only 4: `Author identity unknown` in gitChanges, viewRoot, viewRootIpc. Status todo, ui false, no depends. |
