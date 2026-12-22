| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-22 | architect | user decision | Q1: choosing Changes focuses the first file; Left/Right that file, Shift all (also from tab strip); tabs switch only from the strip.<br>User: "Przyjmuję rekomendację" |
| 2026-12-22 | architect | user decision | Q4: two tasks and titles approved. User: "Zatwierdzam" |
| 2026-12-22 | architect | user decision | Q5: spec and prompt approved. User: "Zatwierdzam" |
| 2026-12-22 | architect | spec | Spec and prompt. Pane focus and key handling only; no new shortcuts or dependencies.<br>depends: none; relates 050, 079. |
| 2026-12-22 | designer | user decision | Q6: UX/UI section and UX criteria approved. User: "Zatwierdzam" |
| 2026-12-22 | designer | spec | D1: focus the first file's chevron — it exposes the expanded state.<br>D2: focus ring visible also after a mouse click — arrows act on that row.<br>D3: loading and empty states keep focus on the Changes tab — one predictable, keyboard-usable place.<br>D4: no new UI, texts or tab-order change — bug fix only. |
| 2026-12-22 | designer | user decision | Q7: post-critique revision approved; 079 chords unchanged, first-file focus only when the pane is shown or switched to Changes (and on tab click). User: "Zatwierdzam" |
| 2026-12-22 | designer | spec | D5: chord with Changes already shown follows 079 — hiding and return to last focus stay.<br>D6: ring on programmatic focus after choosing by mouse, direct clicks as today — only then is the target unclear.<br>D7: Cmd+` shares the default target; Worktrees row menu keeps focus on the selector — existing behaviour.<br>D8: a list appearing later does not move focus, Shift+arrows without a list do nothing — no surprise jumps.<br>D9: name the Shift+Tab path and both header areas — makes criteria checkable. |
