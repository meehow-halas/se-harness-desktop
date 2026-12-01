# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-11-30 | architect | spec | First spec and prompt. Part of the v1 split 001–015 derived from brainstorming/requirements.md §11. |
| 2026-11-30 | architect | user decision | Q1: v1 scope comes from brainstorming/requirements.md (§11 + §2–9) with decisions from brainstorming/open-risks.md, brainstorming/feasibility.md and brainstorming/poc-prompt.md; docs/prd.md is the frame. User: "tak, oraz z @brainstorming/poc-prompt.md" |
| 2026-11-30 | architect | user decision | Q2: v1 split into 001–015 approved. User: "Tak, zatwierdzam" |
| 2026-11-30 | architect | decisions | Aggregation in main, priority from requirements.md §5; placed starting with working and unknown below idle (not stated in requirements; architect choice). Unread persisted. depends: 004, 009. relates: 010, 012. |
| 2026-11-30 | designer | user decision | Q1: Unread cleared only when the session is Visible (open in viewport and window focused). User: "Tak (rec.)" |
| 2026-11-30 | designer | user decision | Q2: Frame header status slot flexible up to 176 px so counters are visible. User: "Tak (rec.)" |
| 2026-11-30 | designer | user decision | Q3: Counters use "needs input" wording and Error gets its own label. User: "Tak (rec.)" |
| 2026-11-30 | designer | user decision | Defaults C4–C6 (open-view bar, tree session slot, tree node attention number) approved. User: "Tak, zatwierdzam" |
| 2026-11-30 | designer | user decision | Approval of the UX section and UX criteria. User: "Tak, zatwierdzam" |
| 2026-11-30 | designer | decision | D1: One StatusBadge from one label/icon map (010 D8 + Error + Unknown) — consistent wording, one place to fix. |
| 2026-11-30 | designer | decision | D2: Tile header Badge max 88 px, short forms Input/Input?, accessible name with ", unread" (extends 006 D1) — fits the 32 px header, one button. |
| 2026-11-30 | designer | decision | D3: Open-view bar: full-text Badge plus reason text, "Exited (<code>)" (adapts 006 D6) — fits the 40 px bar. |
| 2026-11-30 | designer | decision | D4: Tree session slot: labelled icon (+ "Input"/"Error" when it fits) and dot — fits 64 px, not colour only. |
| 2026-11-30 | designer | decision | D5: Aggregate = top Badge + counters in priority order; max 3 segments in the header; one attention number in the tree; full text in tooltip/description. |
| 2026-11-30 | designer | decision | D6: Counters say "needs input" not the spec's "waiting" (user answer Q3) — matches 010 labels. |
| 2026-11-30 | designer | decision | D7: Frame header status slot flexible up to 176 px (user answer Q2; changes 004 D21) — counters must be visible. |
| 2026-11-30 | designer | decision | D8: Unread = 8 px ringed dot with text alternative, any status, no bolding — shape not colour, no clash with selection. |
| 2026-11-30 | designer | decision | D9: Visible = open in viewport AND window focused; thumbnails, hover, selection never clear (user answer Q1) — matches the Architect note and 012. |
| 2026-11-30 | designer | decision | D10: Unread persists and shows right after restart with Unknown status — spec, 007. |
| 2026-11-30 | designer | decision | D11: Polite batched live region for Needs input/Error of non-Visible sessions; no toast or sound — a11y without duplicating 012. |
| 2026-11-30 | designer | decision | D12: States: reserved slots while loading; "May be out of date" plus Banner when updates stop; Status off ranks as unknown — non-blocking. |
| 2026-11-30 | designer | decision | D13: "Error" label with alert icon added (gap in 010 D8; spec status error had no label; user answer Q3). |
| 2026-11-30 | designer | decision | D14: Accessibility baseline: contrast 4.5:1/3:1, status tokens, focus tooltips, targets ≥ 24 px, central strings — WCAG 2.2 AA, 003/004. |
| 2026-11-30 | designer | decision | D15: Reuse Badge, Banner, Tree slots; new StatusBadge, UnreadDot, AggregateSummary — no parallel design system. |
| 2026-11-30 | designer | note | C5 (from 014): archived sessions and workspaces leave 011 aggregates, unread markers and counts at once on delete (014 D17). |
| 2026-11-30 | architect | user decision | Q4: idle set by the 60 s rule (009 Q4, 010 Q9) shows the Idle Badge with "May be out of date" in tooltip and accessible description; aggregates as idle. User answer relayed by the coordinator, verbatim from the question: "Idle po 60 s (rec.)" |
| 2026-11-30 | architect | spec | Q4 applied, read back (status todo). Added requirement and acceptance criterion; UX/UI section not changed (reuses the existing "May be out of date" tooltip suffix). User answer relayed by the coordinator, verbatim from the question: "Idle po 60 s (rec.)" |
| 2026-11-30 | architect | user decision | Q5: the 60 s idle "may be out of date" requires no hook event AND no tmux output change (window_activity); this is the one permitted use of tmux activity, as a guard keeping working, never a source of another status. User answer relayed by the coordinator, verbatim from the question: "Tak, i sprawdzaj wyjście (rec.)" |
| 2026-11-30 | architect | spec | Q5 applied, read back (status todo). Q4 requirement: "after 60 s with no turn-end event" → "after 60 s with no hook event and no tmux output change (window_activity unchanged; Q5: the one permitted use of tmux activity …)". Q4 criterion: added "a session whose tmux output keeps changing never gets that annotation and stays Working (Q5)". The rule "must not use tmux activity heuristics as a status source" (new output) is unchanged. User answer relayed by the coordinator, verbatim from the question: "Tak, i sprawdzaj wyjście (rec.)" |
| 2026-11-30 | architect | prompt | Consistency review against the spec: steps omitted approved decisions; added the Visible rule (open in viewport AND window focused, blurred window marks unread, what never clears), rendering in tile, bar, frame header (176 px) and tree from one label/icon map, "may be out of date" (Q4, Q5), Status off ranking, live region; reuse list gets StatusBadge, UnreadDot, AggregateSummary. User: "1. rekomendacja; 2. zleć przegląd; 3. ustal" |
| 2026-11-30 | architect | user decision | Q10: review findings D1 and D5 (011 item) applied as recommended. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | D1 applied, read back (status todo). Requirement example "2 working · 1 waiting" → "1 needs input · 2 working"; criterion "counters 2 working, 1 waiting" → "counters \"1 needs input · 2 working\"". Reason: counters use "needs input" everywhere (UX/UI aggregation). User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | D5 applied, read back (status todo). Frontmatter only: depends [004, 009] → [004, 006, 009, 010]; 010 removed from relates (now in depends). Reason: tile/view slots (006) and Cursor statuses (010) are used. User approval: "zatwierdzam rekomendacje" |
