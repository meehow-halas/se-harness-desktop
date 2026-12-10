# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-10 | architect | user decision | Q1: running shell gets `cd -- '<path>'` via shell.input (best effort; foreground-program risk documented in spec). |
| 2026-12-10 | architect | user decision | Q2: shell not running starts in the target dir via optional `cwd` on shell.open; missing dir gives today's error. |
| 2026-12-10 | architect | user decision | Q3: scope mode gets a menu with only "Open in terminal"; "Insert path" stays session-only. |
| 2026-12-10 | architect | user decision | Q4: target is the clicked row (focused row for keyboard). |
| 2026-12-10 | architect | spec | First spec and prompt from docs/backlog/files-context-menu-open-in-terminal.md; title confirmed by user; ui: true; depends none.<br>Version: change is under src/, minor bump proposed to user (not applied). |
| 2026-12-10 | designer | design | User approval: "Zatwierdzam".<br>D1: reuse shared Menu/useMenu, no new component or style — consistent behaviour.<br>D2: "Open in terminal" first, "Insert path into session" second in session mode; scope mode has the single item (Architect Q3) — keeps the existing order, no new items.<br>D3: after choosing, focus goes into the terminal; the row gets focus only on Esc or outside click — the user's intent is to type there.<br>D4: no success toast, item never disabled, no directory pre-check; the error comes from the existing shell start — one source of truth, no race between check and use.<br>D5: menu only on entry rows, not on empty area or loading/error/empty rows — nothing to target there.<br>D6: visible typed `cd` in a running terminal accepted as feedback; no extra UI beyond the guide note — best effort is already in the spec. |
