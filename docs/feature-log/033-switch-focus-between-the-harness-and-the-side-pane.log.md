# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-07 | architect | user decision | Q1: chord Ctrl+` on macOS and Linux (via launching skill). |
| 2026-12-07 | architect | user decision | Q2: Replace with pane shown: Ctrl+` switches the body to the harness and back (via launching skill). |
| 2026-12-07 | architect | user decision | Q3: pane hidden: Ctrl+` shows the last kind and focuses it (via launching skill). |
| 2026-12-07 | architect | spec | Title, spec and prompt confirmed via launching skill. First spec and prompt; status todo; ui: true.<br>Gap: Terminal/Files chords hide a shown pane (src/renderer/shells/sessionLayout.ts:99), no focus-only swap in Split.<br>Chord-table action, renderer-only, no globalShortcut; Backquote free (src/shared/shortcuts.ts:40-61); relates 031, 032; no new dependencies. |
| 2026-12-07 | designer | user decision | User approval recorded: "Tak, zatwierdzam" (UX section proposal, via launching skill). |
| 2026-12-07 | designer | ux | D1: focus ring only, no new chrome.<br>D2: pane entry target order (last focused, shell terminal, selected/first tree row).<br>D3: harness entry always the terminal input.<br>D4: hidden/Replace: focus after pane mounted.<br>D5: one polite announcement naming destination, i18n.<br>D6: label, Terminal group, key formatter.<br>D7: WCAG 2.1.4, no hidden or inert focus, no trap.<br>D8: macOS Session menu item, Ctrl+` accelerator, disabled without session view.<br>D9: reuse chord table, 029/031 helpers, live region, i18n. Replaced earlier D1-D9 and UX: criteria with the approved text (9 UX: criteria). |
