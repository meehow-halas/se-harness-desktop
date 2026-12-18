# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-17 | architect | user decision | Q9 follow-up: user-only export at any time, live and archived owners; one file .md, several or a folder .zip; separate task. |
| 2026-12-17 | architect | user decision | Q14: zip library fflate 0.8.4 (MIT, no deps; npm view checked); Implementer adds it in this task with the user's consent. |
| 2026-12-17 | architect | user decision | Approval of specs 074–078: "Akceptuję z poprawkami". |
| 2026-12-17 | architect | spec | First spec and prompt. depends: 074, 075; relates: 076, 077.<br>Minor bump proposed at implementation, one entry for 074–078. |
| 2026-12-18 | designer | design | D1–D11: export menu entries + toolbar "Export all visible…", silent cancel, toast/alert feedback, disabled-with-reason for empty, Archive row button "Export artifacts…" (normal variant). 10 UX: criteria added.<br>D8: Archive export of a project includes its workspaces' and sessions' artifacts — open point for Architect. 075 D4 widened (menu no longer only "Copy reference").<br>Convention: ux-conventions.md is draft, used as hint only. |
| 2026-12-18 | designer | user decision | Approval of UX section D1–D11 incl. widening 075 D4 and D8 full-ownership reading: "076 tak, 078 tak, 077 B" (User approval line).<br>D8 now states owner plus everything it owns explicitly; D1 states the 075 D4 / criterion widening. |
| 2026-12-18 | designer | user decision | Approval of critique revision: "Tak, ścieżki drzewa" (User approval line): the zip reproduces artifact tree paths exactly, no owner folders. |
| 2026-12-18 | designer | design | D1 split (D1a: 075 D4 widening, 075 already amended per its log Q15); D2 toolbar from 075; D5/D5a/D5b feedback, busy, focus; D6 aria-disabled with reason, count query; D7 Archive surfaces incl. ProjectDetailsView.tsx:411-538; D8 tree-path zip layout.<br>D12: rejected critique — "Show in folder" — new action out of scope; file name in toast + native dialog suffice.<br>UX criteria replaced (empty set, Archive project/workspace/session, success/failure/retry, busy, focus) + new zip tree-path criterion. |
