# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-11-30 | architect | spec | First spec and prompt. Part of the v1 split 001–015 derived from brainstorming/requirements.md §11. |
| 2026-11-30 | architect | user decision | Q1: v1 scope comes from brainstorming/requirements.md (§11 + §2–9) with decisions from brainstorming/open-risks.md, brainstorming/feasibility.md and brainstorming/poc-prompt.md; docs/prd.md is the frame. User: "tak, oraz z @brainstorming/poc-prompt.md" |
| 2026-11-30 | architect | user decision | Q2: v1 split into 001–015 approved. User: "Tak, zatwierdzam" |
| 2026-11-30 | architect | decisions | Notifications per status (default all on, architect choice), badge = needs_input + error + unread idle, tray on both platforms. Open risk: live Linux desktop (open-risks.md pt 3). Pending Q5: live Linux test as release criterion. depends: 007, 011. relates: 002. |
| 2026-11-30 | architect | proposed spec | Proposed change for Q5: in the acceptance criterion "Release criterion (pending Q5, recommended): notification, badge and tray verified …" replace "(pending Q5, recommended)" with "(Q5)"; rest of the sentence unchanged. No separate task 016. |
| 2026-11-30 | architect | user decision | Q5: the live Ubuntu 24.04 desktop test is a release criterion in 002 and 012, not a separate task. User approval: "Kryterium wydania" |
| 2026-11-30 | architect | spec | Spec updated for Q5 and read back: acceptance criterion now "Release criterion (Q5): …", no pending marker left. Status stays todo. |
| 2026-11-30 | designer | user decision | User approval for the UX proposal: "Zatwierdź UX 012" (whole proposal, with answers Q1–Q4). |
| 2026-11-30 | designer | user decision | Q1: keep the "Send test notification" button. User: "Tak (rec.)" |
| 2026-11-30 | designer | user decision | Q2: no Idle notification after restart from Unknown. User: "Tak (rec.)" |
| 2026-11-30 | designer | user decision | Q3: the 007 criterion "exactly Show window and Quit" is superseded by 012. User: "Tak (rec.)" |
| 2026-11-30 | designer | user decision | Q4: "Maybe needs input" counted in badge and tray list, not notified. User: "Tak (rec.)" |
| 2026-11-30 | designer | decision | D1: Notification settings in a new section after General, not in General — General holds one setting; delivery Banners and the Linux note need their own space. |
| 2026-11-30 | designer | decision | D2: Three native checkboxes, all on by default, labels from 010/011, saved at once, revert on failure — matches 007's pattern and the spec default. |
| 2026-11-30 | designer | decision | D3: Badge and tray always on, independent of notification settings — spec makes only notifications configurable; attention number equals 011. |
| 2026-11-30 | designer | decision | D4: Badge count = 011 attention number (needs input incl. maybe, error, unread idle); Visible sessions in those states still count. |
| 2026-11-30 | designer | decision | D5: Notify only when not Visible (011 definition), once per transition. |
| 2026-11-30 | designer | decision | D6: Titles reuse 011 live-region wording; body is reason or project › workspace, one line, no terminal text. |
| 2026-11-30 | designer | decision | D7: Click and tray item open the session in the viewport (006 D6); a missing session opens the canvas with a toast. |
| 2026-11-30 | designer | decision | D8: Burst over 3 transitions in 2 s collapses to one notification, as 011 batches its live region. |
| 2026-11-30 | designer | decision | D9: No custom sound or silent flag; OS controls it. |
| 2026-11-30 | designer | decision | D10: No notification for "Maybe needs input"; after restart from Unknown, Idle does not notify (user answers Q4, Q2). |
| 2026-11-30 | designer | decision | D11: Tray icon on both platforms with five shape-distinct monochrome variants, tooltip with 011 counters, macOS count text; shape risk at 16–22 px noted. |
| 2026-11-30 | designer | decision | D12: Tray menu: count header, attention list (priority, recency, no cap), Show window, Quit — replaces 007's menu (user answer Q3). |
| 2026-11-30 | designer | decision | D13: Linux badge fallback: window title "(<n>) <app name>" when setBadgeCount is unsupported. |
| 2026-11-30 | designer | decision | D14: Failure Banners: macOS with "Open System Settings"; Linux with libnotify install command and "Copy"; permanent GNOME AppIndicator line. |
| 2026-11-30 | designer | decision | D15: "Send test notification" with a status line — verifies delivery (user answer Q1). |
| 2026-11-30 | designer | decision | D16: Conflicts C1–C6 from the Designer report resolved by the user answers above; C2: General stays first, Notifications is a separate section after it. |
| 2026-11-30 | designer | spec | UX/UI decisions section and 14 UX: criteria written to the spec and read back. Status stays todo. |
| 2026-11-30 | architect | user decision | Q6: the live Linux desktop test stays a release criterion (Q5); owner made explicit: manual, by the user, before the first release. User: "Tak, zatwierdzam 1–5. rozwiążmy też ryzyka" |
| 2026-11-30 | architect | spec | Q6 applied, read back (status todo). Release criterion now starts "Release criterion (Q5, Q6): manual, by the user, before the first release: …" (test content unchanged). Open-risk bullet now points to that criterion (manual, by the user, before the first release) and states it does not block implementation or review of this task. User: "Tak, zatwierdzam 1–5. rozwiążmy też ryzyka" |
| 2026-11-30 | architect | prompt | Consistency review against the spec: steps omitted approved notification rules; added Visible rule, once per transition, none for Maybe needs input, no Idle notification out of Unknown after restart, >3 in 2 s collapse, content and click rules, Settings > Notifications, badge fallback on Linux, tray variants and Quit via 007; Linux live check marked as the user's release criterion (Q5, Q6), not a task blocker; reuse list gets the new components. User: "1. rekomendacja; 2. zleć przegląd; 3. ustal" |
| 2026-11-30 | architect | user decision | Q7: review findings D5 and D6 (012 items) applied as recommended. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | D5 applied, read back (status todo). Frontmatter only: depends [007, 011] → [006, 007, 011]. Reason: click opens the session view (006). User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | D6 applied, read back (status todo). Added acceptance criterion: after restart, Unknown → Idle raises no notification; Unknown → Needs input or Error raises one. Reason: UX decision without an acceptance criterion. User approval: "zatwierdzam rekomendacje" |
| 2026-12-01 | architect | spec | Consistency review applied, read back (status todo). Child sessions (016) raise no Idle notification; Needs input and Error unchanged; badge and tray unchanged; settings in the 001 `settings` table; AC added. Decisions (AskUserQuestion): last_reply from Stop payload; Cursor child starts with Status off; no Idle notification for children; v1 theme follows the system. User approval: "Tak, popraw" |
