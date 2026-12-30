# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-30 | architect | user decision | Q1: "Back" in the full-body pane becomes an icon button with a tooltip too.<br>User: "Akceptuję, ikona też" |
| 2026-12-30 | architect | user decision | Q2: title, spec, prompt and gates G1, G2 approved as proposed.<br>User approval: "Akceptuję, ikona też" |
| 2026-12-30 | architect | spec | First spec and prompt, read back; status `todo`.<br>One shared bar in `SidePane`, labels unchanged, hide icon left to the Designer. No new dependencies.<br>relates: 029, 038, 055, 118; depends: none. |
| 2026-12-30 | designer | user decision | Q3: UX/UI decisions and UX criteria 7-11 approved, hide icon `PanelRightClose`.<br>User approval: "Akceptuję" |
| 2026-12-30 | designer | ux | D1: buttons 4px apart, 8px right padding, 8px to overflowing tabs — the freed width goes to the tabs.<br>D2: hide / Back is the same compact icon Button as the view button — they read as a pair (ux-conventions).<br>D3: hide icon `PanelRightClose` for every tab — says the right pane is put away; `X` and `EyeOff` mislead.<br>D4: full-body pane uses the `back` arrow at the right edge — existing icon, same place.<br>D5: tooltip is the label without a chord — spec requirement 2, no new strings. |
| 2026-12-30 | implementer | start | Start in launch checkout (worktree disabled). |
| 2026-12-30 | implementer | phase plan | phases: 1 icon button with tests; 2 spacing of the pair |
| 2026-12-30 | implementer | implemented | Launch checkout, no branch. Hide / Back are icon buttons, 4px pair at the right end.<br>Changed: src/renderer/shells/SidePane.tsx, src/renderer/ui/Icon.tsx, src/renderer/styles/sessions.css; new tests/renderer/sidePaneHide.dom.test.ts.<br>C1: continue (pass 1) — C1.1 applied<br>C2: continue (pass 1) — C2.1 applied<br>G1: `npx vitest run tests/renderer/sidePaneHide.dom.test.ts && npm run typecheck`; 18 side-pane test files, 556 passed. |
| 2026-12-30 | reviewer | review started | Review round 1, launch checkout (worktree disabled). |
| 2026-12-30 | reviewer | review | review: accepted<br>Requirements 1-5 and AC 1-11 met (SidePane.tsx:73-89, sessions.css:1326-1331, G1); AC 6, 7, 9, 10 layout read from code, not seen live.<br>G1 met. G2 unmet: not waived; status stays in review until the user accepts or waives it. No close-task, bump or done. |
| 2026-12-30 | reviewer | review started | Review round 2 after the user checked the app, no code change. |
| 2026-12-30 | reviewer | review | review: accepted<br>Requirements 1-5 and AC 1-11 met; code unchanged since round 1 (G1 met, not stale).<br>G2 met: user checked in the app, "sprawdzone w apce, wszystko ok."<br>version: stays 0.25.0 (no new bump) — 0.25.0 is untagged, its CHANGELOG entry is extended. |
