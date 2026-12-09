# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-09 | architect | spec | First spec and prompt from docs/backlog/harness-input-focus-after-file-drop.md. Title and spec written on the launching skill's request (interactive).<br>Cause (read-only): `harnessDrop` pastes but never focuses the terminal (src/renderer/projects/ProjectsView.tsx:714-720); `insertIntoHarness` does (:703).<br>type bug (backlog "fix"); ui: true (interaction/focus); no depends. |
| 2026-12-09 | designer | ux decisions | User approval: "Tak, zatwierdzam".<br>D1: focus harness terminal after valid Files drop, rAF-deferred, as ProjectsView.tsx:703 — one behaviour for both entry points.<br>D2: ignored drop leaves focus, no feedback — nothing inserted.<br>D3: highlight cleared as before (setHarnessDropActive(false)) — unchanged requirement.<br>D4: no new announcement or i18n; no Enter — focus is the only change.<br>D5: focus only to harness terminal, no tabindex change — keeps keyboard order.<br>Reuse: insertIntoHarness / terminalRef.current?.focus() (already in prompt). 4 UX criteria added. |
