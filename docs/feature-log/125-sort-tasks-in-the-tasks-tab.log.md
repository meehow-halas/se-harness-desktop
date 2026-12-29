# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-29 | architect | user decision | Q1: dates come from the rows of the task's log, without a time.<br>User: "Tak, z dziennika / Daty z wpisów dziennika, bez godzin; potem kolejne pytania do opisu zadania" |
| 2026-12-29 | architect | user decision | Q2: tasks without a finish date are ordered by number, newest first; in a mixed group they come last.<br>User: "Tak, po numerze" |
| 2026-12-29 | architect | user decision | Q3: one remembered sort for the whole app.<br>User: "Jedno dla aplikacji" |
| 2026-12-29 | architect | user decision | Q4: Backlog follows the sort where it has the data (Created, Name).<br>User: "Tak, gdzie są dane" |
| 2026-12-29 | architect | user decision | Q5: title, spec, prompt and gate G1 approved, with "todo" in the request's finish date read as done, a reversible direction, and the palette order unchanged.<br>User approval: "Zatwierdzam" |
| 2026-12-29 | architect | spec | First spec and prompt, read back; status `todo`.<br>Dates read in the main process, order made in the renderer, choice in `ui_state`; snapshot order stays by number. No new dependencies.<br>relates: 099, 102, 115; depends: none. |
| 2026-12-29 | designer | user decision | Q6: the sort control is an icon button next to Refresh with a menu; the UX section and criteria approved with it.<br>User approval: "Tak, ikona z menu" |
| 2026-12-29 | designer | spec | D1: sort button after Refresh, always enabled; name and tooltip state the choice — fits the toolbar, costs no list height.<br>D2: shared `Menu` with two `menuitemradio` groups (criterion, direction); `Menu` gets a checked state — one control, state exposed.<br>D3: a choice closes the menu, returns focus, is announced politely — matches view switches (ux-conventions)<br>D4: after a choice the selected row in an open group is scrolled into view — the user does not lose it.<br>D5: a reorder from a log change is silent and keeps focus on the task — no unasked jumps.<br>D6: the saved choice is applied before the first rows — no visible reorder.<br>D7: a failed save shows nothing — the requirement keeps the choice for the run; differs from the settings convention.<br>D8: no dates or "no date" mark on rows — not required.<br>UX section and 7 `UX:` criteria (15-21) added, read back; prompt got two reuse pointers; status unchanged. |
