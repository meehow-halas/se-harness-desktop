# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-18 | architect | user decision | Q1: focus region = area (harness or side pane) of the last keyboard focus or last mouse press; presses on non-focusable pane content count as pane. User: "Tak, przyjmij". |
| 2026-12-18 | architect | user decision | Q2: canvas Terminal / Files chord target = selected workspace, else selected project (not the project's only workspace). Approved with the spec. |
| 2026-12-18 | architect | approval | Title, spec and prompt approved. User: "Zatwierdzam". |
| 2026-12-18 | architect | spec | Spec, prompt and log created; status todo; ui: true (Designer adds the indicator UX).<br>Scope extended by user: canvas chords run "Open shell" / "Browse files"; Cmd+W in those views returns to the canvas.<br>One task, not two: both parts change runAction / togglePaneKind / menuItemEnabled.<br>Root cause noted: Cmd+W pane check uses document.activeElement (src/renderer/projects/ProjectsView.tsx:1155), which misses presses on non-focusable pane content.<br>relates: 075 (Artifacts tab is a new pane kind). No new dependencies. |
| 2026-12-18 | designer | approval | User approval: "Zatwierdzam". |
| 2026-12-18 | designer | design | D1: indicator = 2px accent line on active region header — quiet, no ring (R15).<br>D2: no layout shift; D3: strong title weight, not colour alone; D4: Split only; D5: <=120 ms, none on reduced motion.<br>D6: purely visual, not announced; D7: focus after chords; D8: toast reuses disabled-reason string; D9: reuse menu chord slot; D10: existing tokens only.<br>Added 10 `UX:` criteria; ux-conventions has no matching rules. |
| 2026-12-18 | designer | design | Critique round: indicator placement made concrete (D1: `.side-pane__bar--tabs` and `.open-view__session`, harness has no title).<br>D3 rewritten: presence/absence of the line, no title-weight change (code has none for harness).<br>D7 gets a per-kind focus table; D8/D9 and UX criteria cite STRINGS and menu path:line; contrast surfaces named for both themes. |
