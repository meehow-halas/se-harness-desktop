# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-17 | architect | user decision | Q5 follow-up: review notes on artifacts as a separate task after 075 ("Osobne zadanie D"). |
| 2026-12-17 | architect | user decision | Approval of specs 074–078: "Akceptuję z poprawkami". |
| 2026-12-17 | architect | spec | First spec and prompt. depends: 075; relates: 074, 076, 058, 059.<br>Minor bump proposed at implementation, one entry for 074–078. |
| 2026-12-17 | designer | question | Q1: UX section and UX: criteria proposed to the user in the report; waiting for approval before writing the spec. |
| 2026-12-18 | designer | user decision | Q1 approved: "Wszystkie trzy tak". |
| 2026-12-18 | designer | ux decisions | D1: shortcut Cmd+L / Ctrl+Shift+L, one session list — reuse 058/059.<br>D2: `artifact:/<path>:start-end (block)` refs, no disk path — as 075 Copy reference.<br>D3: "Artifact text changed" with icon — not colour only.<br>D4: freeze + "Changed, refresh" (role=status) — as 059.<br>D5: jump opens tab, highlight 2 s, "Artifact not found" — removed artifacts.<br>D6: markers and header counter as 059; whole-artifact notes counter only.<br>D7: no-reference harness: Insert disabled with reason — as 075 D9.<br>D8: never Enter; focus rules as 059 — keyboard-only selection out of v1.<br>D9: tab stays read-only — 075 D10.<br>D10: strings in strings.ts, existing components — consistency.<br>Prompt: reuse pointers + checkStale note (reviewNotes.ts:135). |
| 2026-12-18 | designer | user decision | Q1 (stale in formatted Markdown): approved option B, "076 tak, 077 B, 078 tak". |
| 2026-12-18 | designer | ux decisions | D11: critique revision applied to D1-D8 and UX: criteria (chord no-op cases, block rule + examples, Changed/refresh keeps text, view rule, marker name, Insert reason aria) — approved "077 B".<br>D12: stale (same/moved/changed) for formatted Markdown notes too — quote = source text of block lines stored at creation, matched like `lines` (option B; not a requirement change, spec already checks against store).<br>Unverified assumption: tokens markdownPreview.ts gives for lists and blockquotes; Implementer confirms. |
