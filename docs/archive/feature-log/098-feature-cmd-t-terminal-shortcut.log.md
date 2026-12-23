# Log: 098-feature-cmd-t-terminal-shortcut

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-23 | architect | spec | First spec and prompt; status todo; ui: true; depends: none; no new dependencies.<br>One macOS-only toggleShell row in the shortcut table; Linux unchanged. User: "Dodaj ⌘T na macOS". |
| 2026-12-23 | architect | user decision | Q1: title, spec and prompt approved as proposed. User: "Zatwierdzam". |
| 2026-12-23 | designer | user decision | Q2: UX/UI decisions section and UX: criteria approved as proposed. User: "Zatwierdzam". |
| 2026-12-23 | designer | spec | D1: list row shows ⌘J or ⌘T or ⇧⌘T, same row and label — one action, one row.<br>D2: tooltips, context menus, macOS menu stay ⌘J, no new item — one shown chord.<br>D3: no new feedback or state; behaves as Cmd+Shift+T, also with dialog, palette or menu open — alias.<br>D4: one guide row, Linux Ctrl+Shift+T stated explicitly — the page's Ctrl-for-Cmd note would mislead. |
| 2026-12-23 | implementer | start | Inline run in launch checkout (git worktree disabled); Mode autonomous. |
| 2026-12-23 | implementer | phase plan | phases: 1 shortcut table and tests; 2 guide page |
| 2026-12-23 | implementer | implemented | Branch: launch checkout. macOS-only Cmd+T toggleShell row; guide row. Files: src/shared/shortcuts.ts, tests/renderer/shortcuts.test.ts, docs/guide/keyboard-shortcuts.md.<br>C1: continue (pass 1) — C1.1 fixed<br>C2: continue (pass 1) — no findings |
| 2026-12-23 | reviewer | review started | Round 1; Mode autonomous; launch checkout. |
| 2026-12-23 | reviewer | review | review: accepted<br>typecheck ok; npm test 264 files, 2761 tests passed. |
| 2026-12-23 | reviewer | version | version: 0.25.0 → 0.25.0 (minor) — 0.25.0 is untagged and already a minor set; entry extended, no new bump. |
