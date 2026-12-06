# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-06 | architect | user decision | Q1: canvas (no open session) Next / Previous unchanged — user: "Tak, bez zmian" |
| 2026-12-06 | architect | approval | Title and spec approved — user: "Yes, save it" |
| 2026-12-06 | architect | spec | First spec and prompt; type feature, ui: true, no depends.<br>Supersedes 018 project-wide cycling for the session view; cycle scoped in `src/renderer/projects/shortcutTargets.ts:36`.<br>Assumption: open session missing from loaded list → first/last of its workspace, else no-op. |
| 2026-12-06 | designer | approval | UX section and UX: criteria approved — user: "Tak, zatwierdź" |
| 2026-12-06 | designer | ux | D1: silent navigation, no toast/spinner/animation — scope change needs no explanation.<br>D2: one-session workspace is a silent no-op — no new string, no error for a valid chord.<br>D3: wrap uses the same transition, no indicator, targets follow tile order — consistent with canvas.<br>D4: palette and menu equal the chord, labels unchanged — one behaviour per command.<br>D5: focus/scroll unchanged, no message for an unloaded target, no new strings, reuse the existing session-switch path — minimal change. |
