# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | architect | spec | First spec and prompt from the user's request for a visual upgrade of light and dark themes, component consistency and a canvas grid; spec read back, status todo. |
| 2026-12-05 | architect | user approval | Title and spec+prompt approved — user: "ok, rekomendacje". |
| 2026-12-05 | architect | user decision | Q1: one task; the canvas grid is a separate requirement — user: "ok, rekomendacje". |
| 2026-12-05 | architect | user decision | Q2: 017 colour values may change; accent stays indigo, AA thresholds stay; tests/renderer/tokens.test.ts table updated — user: "ok, rekomendacje". |
| 2026-12-05 | architect | user decision | Q3: dot grid, 32 world px (4 × SNAP), every 4th dot at low zoom, moves and scales with pan/zoom, still during frame move/resize — user: "ok, rekomendacje". |
| 2026-12-05 | architect | user decision | Q4: no grid toggle in Settings — user: "ok, rekomendacje". |
| 2026-12-05 | architect | user decision | Q5: keep system-ui and the current mono stack, no new font — user: "ok, rekomendacje". |
| 2026-12-05 | architect | decisions | Plain CSS tokens, no new dependency; grid as canvas background from pan/zoom; src/shared/theme.ts mirror follows token changes; relates 017, 020, 004; no depends. Designer to add UX/UI decisions (ui: true). |
| 2026-12-05 | designer | user approval | UX section and UX criteria approved — user: "akceptuje". |
| 2026-12-05 | designer | decision | D1: control size scale 24 / 32 / 40 px with padding 8 / 12 / 16 and icon size 14 / 16 / 16; md is the default — matches the dominant current size and collapses 24-44 px. |
| 2026-12-05 | designer | decision | D2: palette changes only neutral surfaces, text and borders (faint cool tint); accent, status and terminal colours stay — Q2 allows value changes; AA ratios computed and kept; THEME_COLOURS.canvas follows. |
| 2026-12-05 | designer | decision | D3: type scale keeps six tokens; sm controls use caption, md and lg use body; no local sizes — one source of font sizes. |
| 2026-12-05 | designer | decision | D4: radius stays 6 / 8 / 12 — already consistent; only usage is enforced. |
| 2026-12-05 | designer | decision | D5: button hover, pressed and disabled use new tokens (hover-strong, accent-hover, accent-active, danger-hover, danger-active), no filter — requirement 5; both themes. |
| 2026-12-05 | designer | decision | D6: one field look (surface fill, 1 px border-strong, 6 px radius, accent 2 px focus, neutral disabled, error outline) — requirement 6; checkbox, radio and segmented reuse it. |
| 2026-12-05 | designer | decision | D7: depth by tone, hairline, then shadow; elevations retuned; frame has no shadow at rest — minimal look without gradients. |
| 2026-12-05 | designer | decision | D8: grid as dots on .canvas-viewport background, --color-grid light #c4c4cf and dark #2e2e38, 2 px screen dot — subtle, decorative, token with both themes. |
| 2026-12-05 | designer | decision | D9: grid period is 32 x zoom, 128 world px below 70% zoom (hard step), so spacing stays 22-77 px on screen — Q3 gives every 4th dot at low zoom; 70% avoids a dense grid and a sparse one at 70-100%. |
| 2026-12-05 | designer | decision | D10: grid origin follows the pan offset and size follows zoom, from the same view state as the frames — dots line up with snapped frame edges and stay still while a frame is dragged. |
| 2026-12-05 | designer | decision | D11: rows (Settings, lists) use --row-h 40px, not control tokens — they are not controls; removes the 44 px and 30 px values. |
| 2026-12-05 | designer | decision | D12: focus stays the 2 px accent ring with offset on every control — 017 and AA 3:1; never a hover tone. |
| 2026-12-05 | designer | decision | D13: grid hidden under forced-colors and has no accessible name — decorative. |
| 2026-12-05 | designer | decision | D14: no new setting or item for the grid and no new element anywhere — requirement 1 and Q4. |
