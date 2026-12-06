# Feature log: 028-permanently-delete-an-archived-workspace

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-06 | architect | user decision | Q1: Two steps: "Delete workspace…" stays soft (archive); "Delete permanently…" on an archived workspace in project Archive. User: "A: Archiwum + trwałe" |
| 2026-12-06 | architect | user decision | Q2: Permanent delete removes the workspace's usage_records; project cost drops. User: "Tak, kasuj koszty" |
| 2026-12-06 | architect | user decision | Q3: Confirmation dialog with session counts and "cannot be undone", no name typing. User: "Okno bez nazwy" |
| 2026-12-06 | architect | approval | Title, spec and prompt approved. User: "Zatwierdzam" |
| 2026-12-06 | architect | spec | First spec and prompt, status todo.<br>Reuse project hard delete shape (src/main/projects/hardDelete.ts:24); no migration, no new dependency; app data only, no files on disk.<br>depends: none; relates: 014, 019, 015. Minor bump 0.6.0 needs user approval at implementation. Input: untracked docs/plans/workspace-hard-delete/ (background only). |
| 2026-12-06 | designer | user decision | Q1: Delete permanently is a red icon-only button with tooltip, then confirm dialog. User: "może być ta ikona czerwona aby sygerować powage operacji. poza tym pewnie ma tooltip a potem jeszcze confirm" |
| 2026-12-06 | designer | approval | UX section and criteria approved. User: "Zatwierdzam" |
| 2026-12-06 | designer | ux | D1: red icon-only trash button after Restore, archived only — user decision, ux-conventions.<br>D2: aria-label "Delete workspace <name> permanently", tooltip "Delete permanently…" — icon needs a name.<br>D3-D7: modal dialog without name field; states loading/error/Try again; focus on Cancel; success focus on heading plus live status — spec Q3, DeleteProjectDialog pattern.<br>D8: plain English strings in strings.ts — no i18n library in the project.<br>D9-D13: reuse Modal/Banner/Button tokens; colour not sole signal; add trash icon (Icon.tsx); targets 24px; flow icon-tooltip-confirm. |
