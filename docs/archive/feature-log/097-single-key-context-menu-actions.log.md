# Log: 097-single-key-context-menu-actions

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-23 | architect | spec | First spec and prompt. User asked to plan now and review afterwards ("zobaczmy, co zostanie zaplanowane [...] i najwyżej wtedy będziemy się nad tym zastanawiać i modyfikować"). |
| 2026-12-23 | architect | user decision | Q1: fixed letters, only for frequent and important actions, intuitive letter; others (e.g. Restart harness, Resume) click only. |
| 2026-12-23 | architect | recommendation | Q2: item/key table in the spec is the Architect's recommendation, followed for now, open to change after user review; not approved by the user. |
| 2026-12-23 | architect | decisions | Architect choices, not asked: letters without an item do nothing in menus with keys; physical-key match; shared menu component.<br>Open for Designer: chord vs menu key on one item, enabled must not look disabled. No dependencies. |
| 2026-12-23 | designer | user decision | Q3: grey global chord, boxed menu key. User approval of the UX design: "Zatwierdzam szary". Accessibility details and the full UX criteria list were not shown one by one. |
| 2026-12-23 | designer | decisions | D1: uppercase letter in a bordered keycap, chord stays muted text — told apart at a glance.<br>D2: keycap column at the right edge in menus with keys — one column to scan.<br>D3: disabled item fully muted, weak keycap border; its key leaves focus unchanged — reads as disabled.<br>D4: no flash or delay on key press — same as click.<br>D5: keycap out of the accessible name, `aria-keyshortcuts` on the item — WCAG 2.2 SC 2.1.4 met, keys act only with menu focus.<br>D6: shared menu and existing theme tokens, no new strings — consistency.<br>D7: "menu with keys" judged by items currently shown — Artifacts empty-space menu keeps type-to-focus. |
| 2026-12-23 | designer | user decision | Q4: add the two "should" points of the critique, do not start the build. User: "tylko dopisz". Points were shown summarised, not the exact sentences. |
| 2026-12-23 | designer | decisions | D8: "Disabled" includes soft-disabled items (Artifacts Copy reference, Export) — `src/renderer/styles/base.css:569` mutes only `[data-disabled]`.<br>D9: mono family set after the `font` shorthand, keycap minimum width — `src/renderer/styles/app.css:806` shorthand overrides the family. |
| 2026-12-23 | implementer | start | autonomous run; work in launch checkout (worktree disabled) |
| 2026-12-23 | implementer | phase plan | phases: 1 menu keys (mechanism, per-menu assignment, style, tests); 2 guide page |
| 2026-12-23 | implementer | implemented | dev checkout (branch made at commit). Menu.tsx menuKey, keys in all menus, base.css keycaps, guide page, tests; typecheck + 2757 tests pass.<br>C1: continue (pass 1) — C1.1 applied, C1.2 applied, C1.3 applied<br>C2: continue (pass 1) — C2.1 applied, C2.2 applied<br>Real input checked in hidden Electron window (light/dark screenshots, held key adds nothing). |
| 2026-12-23 | reviewer | review started | Review round 1, autonomous run. |
| 2026-12-23 | reviewer | review | review: accepted<br>Requirements and AC met; typecheck and 2757 tests (264 files) pass; close-out check passed (C1, C2 all applied, no open items).<br>⚠️ Item/key table is the Architect's recommendation (Q2), not yet approved by the user. |
| 2026-12-23 | reviewer | version | version: 0.25.0 → 0.25.0 (minor) — new behaviour; 0.25.0 untagged and already a minor bump, its CHANGELOG entry extended |
| 2026-12-23 | architect | user decision | Q2: user approved the recommended item/key table ("zatwierdzam klawisze zaproponowane przez architekta"). |
