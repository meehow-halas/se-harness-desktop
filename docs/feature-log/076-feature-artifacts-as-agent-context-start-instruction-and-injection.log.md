# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-17 | architect | user decision | Q7: Claude Code and omp only. Add a live check whether the start instruction/context reaches subagents; record the result. |
| 2026-12-17 | architect | user decision | Q8: context on/off flag (folder covers subtree), start injection via --append-system-prompt, 32 KB budget, overflow listed; no live injection; tab notice "changed since start". Later: "listed only" mode, UserPromptSubmit injection. |
| 2026-12-17 | architect | user decision | Approval of specs 074–078: "Akceptuję z poprawkami". C keeps ui: true, depends 074, 075. |
| 2026-12-17 | architect | spec | First spec and prompt. depends: 074, 075; relates: 077, 078, 016.<br>Minor bump proposed at implementation, one entry for 074–078. |
| 2026-12-18 | designer | user decision | Approval of the UX proposal: "Wszystkie trzy tak" (passed by the launching session). |
| 2026-12-18 | designer | ux | D1: banner like 075, no dismiss.<br>D2: role=status, polite.<br>D3: copy names `sehd artifact context`.<br>D4: disabled-on switch under a context-on folder.<br>D5: no notice outside Claude Code/omp session tabs.<br>D6: overflow not in UI; read error inline role=alert.<br>D7: reuse 075 parts. 7 UX: criteria added. |
| 2026-12-18 | designer | user decision | Approval of the critique revision: "076 tak" (passed by the launching session). |
| 2026-12-18 | designer | ux | D8: D1 trigger = change event, tab open and focus; no loading state (Q1).<br>D9: D2 announce on appear, no re-announce while visible, again after reappear.<br>D10: D3 English only, backticks = monospace, no copy control by decision.<br>D11: D4 aria-disabled + aria-describedby instead of native disabled.<br>D12: D5 per-session start snapshot; ended session no banner.<br>D13: D6 separate role=alert banner, order 075 banners, 076 error, changed banner; no Retry; hides changed banner (Q2). D7 no path:line until 075 built.<br>D14: rejected critique — backtick nit — resolved by the D3 note, not by a copy change. UX: criteria 7 -> 10, replaced disabled-switch, read-error, tab-scope criteria. |
