# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | architect | spec | First spec and prompt, split out of 023 (023 log Q11: "Tak, osobny 024"), from the user's review of the Costs and Archive screenshots: "Przykłady ze screenów pokazują jak dane i tekst jest nagromaczony bez łądu i składu. układ jest fatalny, brak wyrównań, podstawowych zasad seo które wyróżniają co powinno być wyróżnione. chevrony w selectach źle wypozycjowane. tytuł enraky zaraz koło przycisków powrót itd". Spec read back, status todo. |
| 2026-12-05 | architect | user approval | Title "Layout, alignment and visual hierarchy" and scope approved — user: "Tak, twórz 024". |
| 2026-12-05 | architect | user decision | Q12: elements may be moved and regrouped within their own view; functions, texts and accessible names unchanged; Tab order follows the visual order — user: "Tak, twórz 024". |
| 2026-12-05 | architect | user decision | Designer is used for this task — user: "wykorzystaj designera" (given for the 023/024 round). |
| 2026-12-05 | architect | decisions | Plain CSS on existing tokens, no new dependency; .tsx changes limited to moving or wrapping existing elements in the same component; select chevron drawn by CSS from a token colour, native select kept; grid, palette, depth and control sizes of 023 excluded; depends 023; relates 017, 015, 019. ui: true, Designer to add UX/UI decisions (per-view layout, heading tokens, spacing rhythm, page header pattern, chevron). |
| 2026-12-05 | designer | user decision | Q13: Set price… goes to the last cell of its row (Source column), source text left, button at the right end — user: "Tak, akceptuję" (to "Akceptujesz spec 024 i UX, z \"Set price…\" w kolumnie Source?"). |
| 2026-12-05 | designer | user approval | UX/UI decisions and UX acceptance criteria approved and written to the spec; reuse pointers added to the prompt — User approval: "Tak, akceptuję". |
| 2026-12-05 | designer | decision | D1: heading tokens page 24, title 18, new group 14, new metric 20; dialog titles use title whatever their level — view title stays largest, key value beats section heading. |
| 2026-12-05 | designer | decision | D2: one spacing rhythm on --space-*, new --space-0 (2 px) where needed, one left content edge, 12 px cell and row inset — related closer than unrelated. |
| 2026-12-05 | designer | decision | D3: content column at most 960 px (Settings 720) — actions stay near their rows. |
| 2026-12-05 | designer | decision | D4: page header is Back line, then title with project menu — title gets its own room; DOM order unchanged. |
| 2026-12-05 | designer | decision | D5: Costs summary in three lines, then notes group, then table group; separator visually hidden — key value first, text unchanged. |
| 2026-12-05 | designer | decision | D6: one table style; sort button padding equals cell padding; same column widths across Archive tables — header and values share edges. |
| 2026-12-05 | designer | decision | D7: archive row repeating the workspace deletion date shows "deleted", date visually hidden — requirement 9 without removing information. |
| 2026-12-05 | designer | decision | D8: group row fill is on the whole row; heading shares the baseline of the filter fields — requirement 9. |
| 2026-12-05 | designer | decision | D9: select chevron is a CSS border shape on a wrapper — a select has no pseudo-element and 023 limits gradients. |
| 2026-12-05 | designer | decision | D10: Prices remove confirmation moves to a full-width row under its price — it no longer stretches the actions column. |
| 2026-12-05 | designer | decision | D11: other views follow the same rules without size changes to frames, tiles or controls — requirements 11 and 12. |
| 2026-12-05 | architect | user approval | Audit items A1-A18 added to 024 — user: "Tak, wprowadź" (answer to "Wprowadzić tę rekomendację (dopiski 024, B8 w 023, nowy spec 025)?"). |
| 2026-12-05 | architect | spec | Added R14 (A1-A18 from the Designer's 2026-12-05 UI/UX audit, all views) and 18 UX criteria (one per item, tagged A<n>). R1 extended: A2 (sidebar "Archived projects" takes the row style of "Settings") and A6 (Archive aria-hidden triangles become the tree chevron icon) are allowed as the only variant / glyph changes; labels and accessible names stay. A3 criterion adds: frame size and canvasLayout.ts constants unchanged. A5 (no Costs cell wraps at 1000 x 640) tightens the earlier 1280 x 800 criterion; header cells may still wrap per the UX section. Prompt updated (phase 4, code references, what not to change). Spec read back; status todo. |
