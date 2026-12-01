# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-11-30 | architect | spec | First spec and prompt. Part of the v1 split 001–015 derived from brainstorming/requirements.md §11. |
| 2026-11-30 | architect | user decision | Q1: v1 scope comes from brainstorming/requirements.md (§11 + §2–9) with decisions from brainstorming/open-risks.md, brainstorming/feasibility.md and brainstorming/poc-prompt.md; docs/prd.md is the frame. User: "tak, oraz z @brainstorming/poc-prompt.md" |
| 2026-11-30 | architect | user decision | Q2: v1 split into 001–015 approved. User: "Tak, zatwierdzam" |
| 2026-11-30 | architect | decisions | Renderer does no cost math; missing price shown as "no price", never 0; manual price reprices only NULL-cost records. depends: 013, 014. relates: 004, 011. |
| 2026-11-30 | designer | user decision | Q1: cost also on the session tile and the open-view bar (change to 006 D1/D2 and D6). User: "Tak" |
| 2026-11-30 | designer | user decision | Q2: cost slot stays 56 px; tokens go to tooltip and details. User: "Zostaje 56 px (rec.)" |
| 2026-11-30 | designer | user decision | Approval of the UX/UI decisions section and UX criteria (proposal v2). User: "Tak, zatwierdzam" |
| 2026-11-30 | designer | decision | D1: Cost in tree, frame header, tile footer, open-view bar, details and archive row — 56 px slots from 004 and 014, plus new slots on tile and bar (user Q1 "Tak"). |
| 2026-11-30 | designer | decision | D2: Change to 006 D1/D2: tile footer gets a 56 px cost slot right; header unchanged — header has no room (name, Badge 88 px, "⋯"), footer is text. |
| 2026-11-30 | designer | decision | D3: Change to 006 D6: bar gets a 56 px cost slot after status text, before the spacer — actions stay together right, name truncates first. |
| 2026-11-30 | designer | decision | D4: Slot shows cost only in compact format; tokens go to tooltip, description and details — user Q2 "Zostaje 56 px (rec.)". |
| 2026-11-30 | designer | decision | D5: Marks are text glyphs "~", "~…*", "≥" with hidden text — colour is not the only carrier; estimate differs visibly from a mix. |
| 2026-11-30 | designer | decision | D6: "—" = no records; "No price" = records without a price; "No cost data yet" only as details empty state — keeps "never $0", reason explicit. |
| 2026-11-30 | designer | decision | D7: Cost sentence in accessible description; tooltip duplicates; slots are not tab stops; table is the keyboard route. |
| 2026-11-30 | designer | decision | D8: Live updates in place, at most once per second per node, no announcement. |
| 2026-11-30 | designer | decision | D9: "Include archived" resets to off on every open (spec default off; avoids a stale hidden state). |
| 2026-11-30 | designer | decision | D10: Breakdown native table with workspace subtotals, session rows and Total footer — totals equal the shown rows. |
| 2026-11-30 | designer | decision | D11: Sorting on activation (cost descending, unpriced last); live updates never reorder. |
| 2026-11-30 | designer | decision | D12: Total with unpriced records gets "≥" and a record-count line — lower bound must not look complete. |
| 2026-11-30 | designer | decision | D13: Archive row cost shown regardless of filter (014: filter affects only totals and breakdown). |
| 2026-11-30 | designer | decision | D14: Settings > Prices: "Needs a price" and "Your prices"; shipped prices read-only — shortest route from "No price" to a cost. |
| 2026-11-30 | designer | decision | D15: Price dialog: five per-million fields, tier any, mode standard, dates open, 5 min cache hint (matches 013 key and unknown cache write rule; C4 to confirm with 013). |
| 2026-11-30 | designer | decision | D16: Save and reprice are one operation with count toast; Remove asks for confirmation and keeps priced history — repricing touches only unpriced records. |
| 2026-11-30 | designer | decision | D17: Details and Settings have loading, empty (including filter off with archived-only data) and error states. |
| 2026-11-30 | designer | decision | D18: Accessibility baseline: native elements, 24 px targets, tokens only, text not colour; en-US via Intl, USD only, English strings, no i18n library. |
| 2026-11-30 | designer | decision | D19: Reuse Button, Badge, Banner, Dialog, Field, Tree slots, toast; new CostValue, CostBreakdownTable, PricesSettings, PriceDialog. |
| 2026-11-30 | designer | note | Open data items for 013: C3 and C4 (C4: price key and the unknown cache-write rule behind the D15 price dialog) to be confirmed with 013 before implementation. Note: D-numbers in this log (D1–D19) differ from the D1–D17 labels in the spec section. |
| 2026-11-30 | architect | note | C4 confirmed by 013 Q5: 013 now specs the aggregates the cost UX reads and the transactional "save price override and reprice" action (returns the repriced count; UI override tier any, mode standard, open dates). 015 spec unchanged. User: "Tak, zatwierdzam 1–5. rozwiążmy też ryzyka" |
| 2026-11-30 | architect | prompt | Consistency review against the spec: step 2 named only tree slots; now CostValue in every 56 px cost slot (tree, frame header, tile footer, open-view bar, archive rows) with marks and accessible description; IPC uses the 013 015-aggregates; prices via the 013 save-and-reprice and remove actions; reuse list gets 006 slots and the new components. User: "1. rekomendacja; 2. zleć przegląd; 3. ustal" |
| 2026-11-30 | architect | note | C3 closed: the 015 data needs (per session/workspace/project token sums by type, cost sum of priced records, log/estimate record counts, unpriced count and tokens, harness-reported flag, unpriced (provider, model) list with counts) are specified in 013 (Q5): requirement "Aggregates for the 015 cost UX (Q5) …" and the acceptance criterion "For a project with priced, unpriced, log, estimate and harness-reported records across two workspaces, the 015 aggregates return …". 013 unchanged. User: "1. rekomendacja; 2. zleć przegląd; 3. ustal" |
| 2026-11-30 | architect | spec | Accessible tile name aligned with decision 1 and 006/011, read back (status todo). UX criterion (tile footer) and D1b: "<name>, <status text>" → "<name>, <status label>" (011 status Badge label, plus ", unread" when marked; 006 D1); D1b also states the footer lifecycle text is not part of it. Prompt has no such phrase, unchanged. User: "Tak, zatwierdzam decyzje 1–4" |
| 2026-11-30 | architect | user decision | Q6: review finding D5 (015 item) applied as recommended. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | D5 applied, read back (status todo). Frontmatter only: depends [013, 014] → [004, 006, 013, 014]; 004 removed from relates (now in depends). Reason: fills the 004 and 006 cost slots. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | user decision | Q7: the tree slot shows cost only; tokens stay in tooltip, accessible description and details. User approval: "Tylko koszt (rec.)" |
| 2026-11-30 | architect | spec | Q7 applied, read back (status todo). Requirement "Tree: tokens and cost next to each session and workspace (and project), in the slots from 004." → cost in the slot, tokens in tooltip, description and details; requirement "A missing price shows tokens and \"no price\"" → "shows \"No price\" … (tokens in the tooltip and details)". User approval: "Tylko koszt (rec.)" |
| 2026-11-30 | architect | spec | Cosmetic fixes applied, read back (status todo). AC "A Cursor session without a price shows tokens and \"no price\"" → "shows \"No price\" in the slot and its tokens in the tooltip"; D12 "New section next to Harnesses" → "New section after Harnesses; Settings order: General, Notifications, Harnesses, Prices (012 puts Notifications directly after General)". User approval (launch): "Also approved: the blocking and cosmetic fixes listed below" |
