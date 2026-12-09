# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-09 | architect | spec | First spec and prompt from docs/backlog/sidebar-session-menu-parity.md; interactive.<br>Model: src/renderer/sessions/sessionMenu.ts; open-view menu ProjectsView.tsx:2321; tile SessionTile.tsx:222.<br>type feature; ui: true; relates 044 (same entry points), no depends. |
| 2026-12-09 | architect | user decision | Q1: entry point (... and right-click) in scope — yes (user approval).<br>Q2: all items per status, Open excluded — yes.<br>Q3: no depends on the Archive rename; spec states both places show the new label. Title approved. |
| 2026-12-09 | designer | decision | D1: button in tree-menu-slot, hover/focus/selection, width reserved — as workspace row.<br>D2: open-view set for all rows, no Open — row click opens.<br>D3: entry points incl. ContextMenu key/Shift+F10 — parity with TreeRow and 044.<br>D4: focus into menu, back to row on close; no open, no selection change.<br>D5: confirmation dialogs name the target session — may not be open one.<br>D6: name "Session actions", aria-haspopup/expanded — same as 044.<br>D7: labels/order/danger only from sessionMenu.ts — no drift.<br>D8: menu fixed at open time; handler validates — avoids flicker.<br>D9: CONFLICT with 044: it gives non-open rows tile set with Open; flagged, spec follows 043 requirement. |
