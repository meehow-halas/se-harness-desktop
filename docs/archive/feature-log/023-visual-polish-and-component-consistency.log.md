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
| 2026-12-05 | implementer | start | Started inline in launch checkout (worktree and git disabled); status in progress; mode interactive. |
| 2026-12-05 | implementer | phase 1 | Tokens: control scale 24/32/40 and pad/icon/row tokens, 023 palette, hover-strong, accent and danger hover/active, grid tokens; theme.ts canvas mirror; tokens.test.ts table and scan tests. Consultant pass 1: 3 must-fix, fixed. |
| 2026-12-05 | implementer | phase 2 | Base buttons (6 variants, no filter), one field look with error outline, literal font sizes and control heights replaced by tokens in app, base, sessions, settings CSS. Consultant pass 1: C2.1 mono font order, C2.2 error specificity, fixed; pass 2: C2.2 fixed after pass 2 (not re-reviewed). |
| 2026-12-05 | implementer | phase 3 | Canvas dot grid as viewport background driven by pan and zoom (gridTileSize in canvasView.ts), forced-colors hides it. Consultant pass 1: C3.1 test, fixed with unit tests; pass 2 closed. |
| 2026-12-05 | implementer | verification | Renderer typecheck clean; tests/renderer 536 passed; tokens and canvasView tests pass. Not visually checked in the browser pane. Files: src/renderer/styles/{tokens,base,app,sessions,settings}.css, src/renderer/projects/{Canvas.tsx,canvasView.ts}, src/shared/theme.ts, tests/renderer/{tokens,canvasView}.test.ts. Version bump not done: needs approval. |
| 2026-12-05 | implementer | status | implemented. |
| 2026-12-05 | reviewer | status | in review (round 1 started). |
| 2026-12-05 | implementer | fix | Review round 1 ❌ fixed: --grid-dot 2px → 1px (radius, 2 px dot); test added in tokens.test.ts. Renderer tests 537 passed. Status implemented. |
| 2026-12-05 | reviewer | review | Round 1: ❌ grid dot is 4 px wide on screen (radial-gradient radius --grid-dot 2px in src/renderer/styles/app.css:280-283; spec: 2 px wide, radius 1 px). Rest matches spec. ⚠️ version bump and CHANGELOG pending approval; ⚠️ browser check missing. Status back to in progress. |
| 2026-12-05 | reviewer | review | Round 2: no open ❌; spec requirements and acceptance criteria met (grid dot fix verified). ⚠️ version bump and CHANGELOG pending approval; ⚠️ browser check missing. User accepted ("Tak, akceptuję"). Status done; git disabled, no commit/PR. |
| 2026-12-05 | architect | reopen | User request: "wracamy do 023 bo zmiany, oprócz grida, są niemal niewidoczne. spróbuj dopasować theme dark i light do popularnego dracula dark i dracula light". Task reopened (same basename); status goes back to todo after the spec overwrite is approved. Source: https://draculatheme.com/spec (Dracula Classic, Alucard Classic). |
| 2026-12-05 | architect | user decision | Q6: accent becomes Dracula purple, dark #BD93F9, light #644AC9 (replaces indigo); hover and pressed derived from it — user: "Tak, rekomendacje". |
| 2026-12-05 | architect | user decision | Q7: terminal palette follows the theme: official Dracula ANSI (dark) and Alucard ANSI (light), term bg/fg/cursor/selection from the same palette (requirement 10 changes) — user: "Tak, rekomendacje". |
| 2026-12-05 | architect | user decision | Q8: status colours map to Dracula / Alucard orange (need), red (error), cyan (working), green (idle), corrected to AA where needed — user: "Tak, rekomendacje". |
| 2026-12-05 | architect | user decision | Q9: AA wins over an exact Dracula / Alucard value; the nearest passing shade of the same hue is used (e.g. muted instead of comment #6272A4) — user: "Tak, rekomendacje". |
| 2026-12-05 | architect | user decision | Q10: light theme background is Alucard cream #FFFBEB, not a neutral grey — user: "Tak, rekomendacje". |
| 2026-12-05 | architect | proposal | Proposed spec below (interactive: spec file unchanged until the user approves). Changes: Abstract names Dracula / Alucard and why the task is reopened; R2 palette source Dracula / Alucard, accent purple (was indigo); R9 adds the AA-override rule (Q9); R10 terminal palette now in scope (was out, Q7); criteria "accent stays indigo" and the first-round palette criterion replaced by Dracula / Alucard value and ANSI criteria; contrast criterion lists the checked pairs; Architectural decisions get the palette table (moved from UX/UI decisions, replaces the first-round values; marks official, derived and AA-override values) and "palette only, no theme picker"; UX/UI decisions: palette subsection points to that table, per-token hex values in Buttons removed, secondary pressed uses --color-selected (light --color-border equals --color-hover in Alucard, so pressed would not differ from rest), grid colour from the table (about 1.3:1); size, type, grid geometry, depth and field rules unchanged; status todo. |

## Proposed spec (2026-12-05, Dracula / Alucard reopen)

````markdown
---
id: 023-visual-polish-and-component-consistency
title: Visual polish and component consistency
status: todo
type: feature
depends: []
relates: [017-visual-redesign-and-theme-switch, 020-canvas-and-sidebar-ux-fixes, 004-projects-and-workspaces]
tracker:
ui: true
---

# Visual polish and component consistency

## Abstract

After 017 the app has tokens and a minimal layout, but it still looks dated: controls of the same kind differ in height, padding and type, and the canvas is a flat plane where panning the canvas and dragging a workspace frame look the same. This task raises the visual quality of both themes without adding or removing UI elements: one size and style system for every control, a subtle background grid on the canvas that moves with the canvas, and colours taken from the popular Dracula theme: Dracula Classic for dark and its official light variant Alucard Classic for light. The first round changed the neutrals too little to be seen; the reopened round makes the palette recognisably Dracula / Alucard. For software engineers who spend the day in the app.

## Requirements

1. Scope is visual only. The number and kind of UI elements, their texts, accessible names, roles, keyboard paths, menus and behaviour do not change. No element is added, removed, merged or moved to another place in the layout.
2. Both themes are upgraded and stay minimal: no gradients on surfaces, no decorative illustrations, no colour outside the token set. The dark theme follows the Dracula Classic palette and the light theme the Alucard Classic palette (https://draculatheme.com/spec): surfaces, text, accent, status and danger colours and the terminal palette take the official value where one exists, and a derived shade of it otherwise. The accent is Dracula purple (dark `#BD93F9`, light `#644AC9`), replacing indigo.
3. One control size scale, defined in the token file and used everywhere: every button, icon button, text field, select, search field, segmented control item, tab and menu item takes its height, horizontal padding, radius and font from it. Controls of the same kind and size have identical height, padding, radius, font and icon size in every view (sidebar, canvas, tiles, open session bar, dialogs, Settings, project details, command palette, archive).
4. One type scale: renderer styles take font size, weight and line height only from the type tokens; no local font sizes.
5. Button variants (primary, secondary, ghost, icon, link, destructive) have defined rest, hover, active (pressed), focus-visible and disabled looks in both themes; hover does not rely on a brightness filter.
6. Form controls (text, search, select, textarea, checkbox, radio, segmented) share one field look: fill, outline, radius, hover, focus and disabled, and an error look for a field with an error.
7. Depth and surfaces per theme (surface tones, hairlines, elevation shadows) make sidebar, canvas, frames, tiles, menus and dialogs read as distinct layers.
8. Canvas grid: the canvas background shows a subtle dot grid in both themes, one dot every 32 world px (4 × the frame snap step), so frames line up with it. At low zoom, where dots would get dense, only every 4th dot is shown. It is anchored to canvas coordinates: it moves with every canvas pan (drag, wheel, keyboard) and scales with zoom, and it stays still while a workspace frame is moved or resized. It stays behind frames and tiles, never competes with them, and keeps a readable density at every zoom level. No setting or control is added for it.
9. Contrast stays WCAG AA in both themes (text 4.5:1, field outlines and focus ring 3:1). Where an official Dracula / Alucard value misses AA in the place it is used, the nearest shade of the same hue that passes is used instead (for example Dracula comment `#6272A4` as muted text). The grid is decorative and is not a contrast-bearing element.
10. The terminal palette follows the theme: dark uses the official Dracula ANSI colours, light the official Alucard ANSI colours, with terminal background, foreground, cursor and selection from the same palette. Terminal behaviour (rendering, fonts, preview layout) does not change.

## Acceptance criteria

- Every action, control and text available before this task is still present, with the same accessible name, in the same place (checklist per screen by the Implementer, checked by the Reviewer).
- Renderer style sheets outside the token file contain no literal font size and no literal control height; controls get them from tokens (a test scans the style sheets).
- In each screen, two buttons of the same variant and size have the same computed height, padding, radius and font; same for text fields, selects and search fields.
- Button hover, pressed, focus-visible and disabled states are visible and distinct in both themes; focus stays a 2 px ring distinct from selection.
- No colour literal exists in renderer styles outside the token file; every token has a light and a dark value; the contrast tests pass with the new values.
- The token values equal the palette table in Architectural decisions; `tests/renderer/tokens.test.ts` pins that table.
- The dark theme uses Dracula background `#282A36`, foreground `#F8F8F2`, selection `#44475A` and purple accent `#BD93F9`; the light theme uses Alucard background `#FFFBEB`, foreground `#1F1F1F`, selection `#CFCFDE` and purple accent `#644AC9`.
- The `--term-*` ANSI tokens equal the official Dracula (dark) and Alucard (light) ANSI values; `THEME_COLOURS` in `src/shared/theme.ts` equals `--color-canvas`, `--term-bg` and `--term-fg` in both themes.
- Panning the canvas by drag, wheel or arrow keys moves the grid by the same distance as the frames; zooming scales the grid around the same point as the frames.
- Dragging or resizing a workspace frame leaves the grid still.
- At 100% zoom dots are 32 px apart on screen; at the lowest zoom only every 4th dot shows; at the lowest and highest zoom the grid is still visible and does not turn into a dense texture.
- No new control, setting or menu item exists for the grid.
- The grid sits behind frames and tiles and is not visible through them.
- Existing tests pass; tests are updated only where they pin values this task changes (the token table and the theme mirror), never weakened.
- UX: `tokens.css` defines `--control-h-sm`, `--control-h-md`, `--control-h-lg` (24, 32, 40 px) and the matching padding and icon-size tokens; no stylesheet uses a control height other than these, and a test checks it.
- UX: every md button, text field, select, search field, textarea, tab, segmented item and menu item measures 32 px high and uses the 6 px radius and body font in the sidebar, canvas, tiles, open session bar, dialogs, Settings, project details, command palette and archive; sm controls measure 24 px.
- UX: no stylesheet outside `tokens.css` declares a literal `font-size` or a `font` shorthand with a literal size; all use `var(--text-*)`.
- UX: each of the six button variants shows a distinct rest, hover, pressed, focus-visible and disabled look in light and dark, and no rule uses `filter: brightness`.
- UX: every text field, select, search field and textarea shows one fill, outline and radius at rest; hover, focus (2 px accent ring) and disabled differ from rest; a field with an error shows a `--color-error` outline.
- UX: the AA ratios in the tests pass (text 4.5:1 for fg and muted on canvas, sidebar, frame, surface, hover, hover-strong and selected; status text on its status background; on-accent and on-danger on each button state; border-strong and focus ring 3:1).
- UX: sidebar, canvas, frame, tile, menu and dialog each differ from their neighbour layer by tone or a hairline in both themes, and no surface uses a gradient.
- UX: at 100% zoom the grid dots are 32 px apart and 2 px wide; at 50% and 60% zoom they are 128 world px apart (every 4th dot); at 70% and above 32 world px apart; at 150% they are 48 px apart.
- UX: panning the canvas by drag, wheel or arrow keys moves the dots by exactly the distance the frames move, and Cmd/Ctrl zoom scales the dots around the same point as the frames.
- UX: dragging or resizing a frame, and resizing the workspace pane, leaves every dot at the same screen position; the dots are never shown through a frame or tile and never receive pointer events.
- UX: the grid has `--color-grid` tokens in light and dark, and Settings, the zoom menu and the command palette have no new item for the grid.

## Architectural decisions

- Stays on plain CSS custom properties in the existing token file; no UI library, CSS framework, theme package or bundled font (no new dependency). The Dracula / Alucard values are copied as token literals. UI font stays system-ui, mono stays the current stack.
- Dracula is a colour palette only: token names, the size, type, radius, spacing and grid system, and the light / dark / system switch from 017 stay. No theme picker or third theme is added.
- Source of the values: the official Dracula spec (https://draculatheme.com/spec), Dracula Classic and Alucard Classic. Official values are used where one exists; in-between surface steps and hover / pressed steps are shades between official values; AA overrides are the nearest passing shade of the same hue (requirement 9).
- `tests/renderer/tokens.test.ts` pins the palette table below; its contrast, light/dark parity and no-literal checks stay, and the contrast pairs listed in the UX criteria are checked.
- Supersedes the 017 colour token table, the 006 terminal palette values and the first-round 023 palette; 017 behaviour, layout, texts and step targets stay.
- The grid is drawn by the canvas background from the current pan and zoom (CSS background, not DOM nodes per cell), so it costs nothing per frame and cannot be hit by the pointer.
- The canvas background and terminal bg / fg are mirrored in `src/shared/theme.ts` for the main process (window background, tmux window-style); the mirror follows the new values.

**Palette (light = Alucard, dark = Dracula).** Marked * = official value; † = AA override (nearest passing shade); others are shades between official values. Contrast was computed by the Architect; the Implementer re-checks with the tests.

| token | light | dark |
|---|---|---|
| canvas | #FFFBEB * | #21222C * |
| sidebar | #EFEDDC * | #191A21 * |
| frame | #ECE9DF * | #282A36 * |
| surface | #FFFFFF | #343746 * |
| hover | #DEDCCF * | #424450 * |
| hover-strong | #CECCC0 * | #4A4D60 |
| selected | #CFCFDE * | #44475A * |
| fg | #1F1F1F * | #F8F8F2 * |
| muted | #5C573F † (comment #6C664B) | #BCC2DE † (comment #6272A4) |
| border | #DEDCCF * | #3A3C4E |
| border-strong | #837E68 | #7A86B5 |
| accent | #644AC9 * | #BD93F9 * |
| accent-hover | #5539B8 | #CAA6FA |
| accent-active | #4A31A0 | #D6ACFF * |
| on-accent | #FFFFFF | #21222C * |
| need / need-bg | #A34D14 * / #FBEBD8 | #FFB86C * / #3D3328 |
| error / error-bg | #CB3A2A * / #FFF1EB | #FF7A7A † (red #FF5555) / #3D2730 |
| working / working-bg | #036A96 * / #E2F0F5 | #8BE9FD * / #263845 |
| idle / idle-bg | #14710A * / #E3F0DC | #50FA7B * / #22392B |
| neutral-bg | #ECE9DF * | #343746 * |
| danger-fill | #CB3A2A * | #FF5555 * |
| danger-hover | #B32F21 | #FF6E6E * |
| danger-active | #9C281C | #FF8787 |
| on-danger | #FFFFFF | #21222C * |
| grid | #DEDCCF * | #343746 * |
| shadow | #1F1F1F * | #000000 |
| backdrop | #1F1F1F * | #000000 |
| term-bg / term-fg | #FFFBEB * / #1F1F1F * | #282A36 * / #F8F8F2 * |
| term-cursor / term-selection | #1F1F1F * / #CFCFDE * | #F8F8F2 * / #44475A * |

Terminal ANSI (official, all *). Dark (Dracula): black #21222C, red #FF5555, green #50FA7B, yellow #F1FA8C, blue #BD93F9, magenta #FF79C6, cyan #8BE9FD, white #F8F8F2; bright black #6272A4, bright red #FF6E6E, bright green #69FF94, bright yellow #FFFFA5, bright blue #D6ACFF, bright magenta #FF92DF, bright cyan #A4FFFF, bright white #FFFFFF. Light (Alucard): black #FFFBEB, red #CB3A2A, green #14710A, yellow #846E15, blue #644AC9, magenta #A3144D, cyan #036A96, white #1F1F1F; bright black #6C664B, bright red #D74C3D, bright green #198D0C, bright yellow #9E841A, bright blue #7862D0, bright magenta #BF185A, bright cyan #047FB4, bright white #2C2B31. Alucard maps ANSI black to the background and white to the foreground by design; this is kept as published.

Computed contrast (Architect, approximate): dark fg 11.1-16.3 on canvas, sidebar, frame, surface; muted at least 4.7 on every surface, hover, hover-strong and selected; accent 4.9 on surface, 5.9 on frame; on-accent at least 6.5 on accent states; error 4.7 on surface, 5.4 on error-bg; border-strong 3.3 on surface. Light fg at least 10.2 everywhere; muted at least 4.5 on every surface including hover-strong; accent 5.1-6.2 on surfaces; white on accent states at least 6.2; error 4.6 on error-bg; on-danger 5.0 on danger-fill; border-strong 3.4 on frame.

## UX/UI decisions

Facts: control heights before 023 were 24, 28, 30, 32, 40, 44 px; `--control-h` was 32 px; zoom is 50-150% (`ZOOM_MIN`/`ZOOM_MAX`); `SNAP` is 8 px.

**Size scale (tokens in `tokens.css`)**
- `--control-h-sm: 24px`, `--control-h-md: 32px`, `--control-h-lg: 40px`; `--control-h` is removed or aliased to md. No 28, 30 or 44 px control height remains.
- Horizontal padding: sm 8, md 12, lg 16 px. Icon size: sm 14, md 16, lg 16 px. Icon-only buttons are square.
- Font: sm uses `--text-caption`; md and lg use `--text-body`; primary and destructive use weight 600 (`--text-emphasis`).
- Radius: controls 6 px, cards 8 px, frames and dialogs 12 px (unchanged). Tabs, segmented items and menu items use md height and the control radius.
- md is the default everywhere. sm only for what is `.compact` today (tile and frame header actions, inline actions). lg only for the Settings and dialog rows that are 40-44 px today.
- Rows that are not controls (list rows, Settings rows) use `--row-h: 40px` min-height and md horizontal padding.

**Type scale.** The six existing tokens stay. Local 12px/18px values become caption or body. Only `var(--text-*)` is allowed for `font` and `font-size`.

**Palette.** The palette table in Architectural decisions (Dracula / Alucard) is the colour contract; it replaces the first-round palette. The tokens named below keep their roles.

**Depth.** Layers are told apart by tone, then a 1 px `--color-border` hairline, then shadow; no gradients. Elevations: `--elevation-1: 0 1px 2px shadow 10%`, `--elevation-2: 0 6px 20px shadow 18%` (menus, popovers), `--elevation-3: 0 16px 48px shadow 30%` (dialogs), plus the dialog backdrop. In dark the hairline carries more than the shadow. A frame has no shadow at rest, `--elevation-1` when selected, and keeps the 1 px border-strong selection ring. Tiles sit on `--color-surface` with no shadow.

**Buttons (six variants, both themes; hover is a token background, never `filter`)**
- Secondary (default): rest `--color-hover` fill; hover `--color-hover-strong`; pressed `--color-selected` fill; disabled opacity .45 and `cursor: not-allowed`.
- Primary: accent fill; hover `--color-accent-hover`; pressed `--color-accent-active`; on-accent text stays at least 4.5:1 on each state.
- Ghost: transparent; hover `--color-hover`; pressed `--color-hover-strong`.
- Icon: transparent, muted icon; hover `--color-hover` with fg icon; `aria-expanded=true` as today.
- Link: accent text, underline; hover `--color-accent-hover`; pressed `--color-accent-active`.
- Destructive: danger-fill; hover `--color-danger-hover`; pressed `--color-danger-active`; on-danger text at least 4.5:1 on each state.
- Focus-visible is the existing 2 px accent ring with 2 px offset on every control, never a hover or selection tone. Disabled shows no hover.

**Form fields (text, search, select, textarea, checkbox, radio, segmented)**
- One look: `--color-surface` fill, 1 px `--color-border-strong` outline, 6 px radius, md height; textarea has the same padding and a min-height of 4 lines.
- Hover: outline mixes to fg at 60%. Focus: 2 px accent ring and accent outline. Disabled: `--color-neutral-bg` fill, border outline, opacity .6. Error: 1 px `--color-error` outline plus the existing error text; no icon added; focus on an error field keeps the accent ring.
- Checkbox and radio are 16 px with `accent-color: var(--color-accent)` and a 3:1 outline when unchecked. Segmented control: `--color-hover` track, surface item for the selected one at weight 600, md height.

**Canvas grid**
- Dot grid as a CSS background on `.canvas-viewport` (`app.css`), behind `.canvas-world`. No DOM nodes, no pointer events.
- Colour: token `--color-grid` (palette table), about 1.3:1 on the canvas in both themes: seen, not read. Dot is 2 px on screen at every zoom (radius 1 px), not scaled with zoom.
- Spacing: base 32 world px (4 x `SNAP`); screen period = 32 x zoom. Below 70% zoom (50% and 60% steps) the period is 128 world px (every 4th dot): 64 px at 50%, 77 px at 60%. From 70%: 32 world px (22 px at 70%, 32 at 100%, 48 at 150%). The switch is a hard step.
- `background-position` equals the pan offset and `background-size` the period x zoom, from the same view state as the frames, so dots sit at world multiples of 32, line up with frame edges, and zoom around the pointer keeps them under the same world point. Frame move and resize do not touch it, so the dots stay still then.
- Frames and tiles are opaque, so the grid shows only where none is drawn. Decorative: no contrast threshold, no accessible name; hidden under `forced-colors`. No setting, menu item or control is added for it.

**Motion.** Hover and focus transitions use `--motion` (120 ms; 0 under reduced motion). The grid has no transition on pan, zoom or frame drag.

**Reuse.** Extend the existing `button`, `.compact`, `.icon-button`, `.ghost`, `.link` and field selectors in `base.css`. Remove local heights and font sizes in `sessions.css` and `settings.css` in favour of the size tokens. Add a scan test for literal `font-size` and control heights outside `tokens.css`. Every colour token has a light and a dark value, and the `tokens.test.ts` table is extended.
````

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | architect | user feedback | Proposal not approved yet; user: "uwzględnij aby nowy wygląd był atrakcyjny wizualnie. obecny jest mega płaski. nie jestem fanem gradientów ale może gdzieś podniosą wartość UI i UX, tak samo jak shadow". |
| 2026-12-05 | architect | proposal | Proposed spec rev 2 below replaces the first proposal. Changes vs first proposal: Abstract adds depth and the "clearly visible, attractive" goal; R2 drops "no gradients on surfaces"; R7 rewritten: elevation scale of at least four steps (flat, raised, overlay, modal) per theme, frames and tiles raised at rest, hover one step up, accent-tinted selected frame distinct from focus ring, sidebar depth edge, dark inset top highlight; new R11 gradients only in listed places (primary/destructive buttons, selected segmented item and active tab, frame headers, sidebar background, dialog and menu surfaces), tokens, two subtle stops; new R12 shadow/tone transitions with --motion, no position change on hover; new R13 mandatory before/after screenshots in both themes; new criteria for each; UX criterion "no surface uses a gradient" relaxed; Architectural decision: CSS only, no backdrop-filter, relaxes first-round limits; UX/UI decisions: stale Depth and Buttons subsections removed and replaced by a list for the Designer to detail. |

## Proposed spec rev 2 (2026-12-05, Dracula / Alucard reopen, depth and gradients)

````markdown
---
id: 023-visual-polish-and-component-consistency
title: Visual polish and component consistency
status: todo
type: feature
depends: []
relates: [017-visual-redesign-and-theme-switch, 020-canvas-and-sidebar-ux-fixes, 004-projects-and-workspaces]
tracker:
ui: true
---

# Visual polish and component consistency

## Abstract

After 017 the app has tokens and a minimal layout, but it still looks dated: controls of the same kind differ in height, padding and type, and the canvas is a flat plane where panning the canvas and dragging a workspace frame look the same. This task raises the visual quality of both themes without adding or removing UI elements: one size and style system for every control, a subtle background grid on the canvas that moves with the canvas, colours taken from the popular Dracula theme (Dracula Classic for dark, its official light variant Alucard Classic for light), and real depth: shadows, raised surfaces and a few restrained gradients where they help the user see layers, state and the primary action. The first round changed too little to be seen and left the app flat; the reopened round must be clearly visible at a glance and visually attractive. For software engineers who spend the day in the app.

## Requirements

1. Scope is visual only. The number and kind of UI elements, their texts, accessible names, roles, keyboard paths, menus and behaviour do not change. No element is added, removed, merged or moved to another place in the layout.
2. Both themes are upgraded and stay calm: no decorative illustrations, no colour outside the token set. The dark theme follows the Dracula Classic palette and the light theme the Alucard Classic palette (https://draculatheme.com/spec): surfaces, text, accent, status and danger colours and the terminal palette take the official value where one exists, and a derived shade of it otherwise. The accent is Dracula purple (dark `#BD93F9`, light `#644AC9`), replacing indigo.
3. One control size scale, defined in the token file and used everywhere: every button, icon button, text field, select, search field, segmented control item, tab and menu item takes its height, horizontal padding, radius and font from it. Controls of the same kind and size have identical height, padding, radius, font and icon size in every view (sidebar, canvas, tiles, open session bar, dialogs, Settings, project details, command palette, archive).
4. One type scale: renderer styles take font size, weight and line height only from the type tokens; no local font sizes.
5. Button variants (primary, secondary, ghost, icon, link, destructive) have defined rest, hover, active (pressed), focus-visible and disabled looks in both themes; hover does not rely on a brightness filter.
6. Form controls (text, search, select, textarea, checkbox, radio, segmented) share one field look: fill, outline, radius, hover, focus and disabled, and an error look for a field with an error.
7. Depth: the UI is no longer flat. Sidebar, canvas, frames, tiles, menus and dialogs read as distinct layers through tone, hairline and shadow together, in both themes:
   - an elevation scale of at least four steps (flat, raised, overlay, modal), defined as tokens with a light and a dark value; dark shadows are stronger than light ones and raised dark surfaces also carry a faint top highlight so the edge reads on a dark background;
   - workspace frames and session tiles are raised at rest (a visible shadow, not only a hairline); hovering a tile or frame raises it one step; the selected frame has an accent-tinted selection look that differs from the focus ring;
   - the sidebar meets the canvas with a visible depth edge (shadow or highlight), not only a 1 px line;
   - menus, popovers, the command palette and toasts use the overlay step, dialogs the modal step over the dimmed backdrop.
11. Gradients are allowed only where they add UI or UX value, and only in these places: primary and destructive buttons (to read as the main action and to show hover and pressed), the selected segmented item and active tab, frame headers (to separate the header from the frame body), the sidebar background, and dialog and menu surfaces (a faint top-to-bottom light). Each gradient is a token with a light and a dark value, has two stops from the palette or shades of one token, and is subtle (no visible banding, no hue jump). No gradient on the canvas, the grid, text, the terminal or tile previews, status badges, or field backgrounds.
12. Hover, pressed and selection changes of raised elements animate shadow and tone with `--motion`; under reduced motion they change without animation. No element moves position on hover (no translate lift that shifts layout or hit areas).
13. The result is checked in the running app, not only in tests: the Implementer saves before / after screenshots of the canvas with frames and tiles, the sidebar, an open menu, a dialog and Settings, in light and dark, under `docs/feature-log/023-screenshots/` and links them from the log; the Reviewer compares them against this spec.
8. Canvas grid: the canvas background shows a subtle dot grid in both themes, one dot every 32 world px (4 × the frame snap step), so frames line up with it. At low zoom, where dots would get dense, only every 4th dot is shown. It is anchored to canvas coordinates: it moves with every canvas pan (drag, wheel, keyboard) and scales with zoom, and it stays still while a workspace frame is moved or resized. It stays behind frames and tiles, never competes with them, and keeps a readable density at every zoom level. No setting or control is added for it.
9. Contrast stays WCAG AA in both themes (text 4.5:1, field outlines and focus ring 3:1). Where an official Dracula / Alucard value misses AA in the place it is used, the nearest shade of the same hue that passes is used instead (for example Dracula comment `#6272A4` as muted text). The grid is decorative and is not a contrast-bearing element.
10. The terminal palette follows the theme: dark uses the official Dracula ANSI colours, light the official Alucard ANSI colours, with terminal background, foreground, cursor and selection from the same palette. Terminal behaviour (rendering, fonts, preview layout) does not change.

## Acceptance criteria

- Every action, control and text available before this task is still present, with the same accessible name, in the same place (checklist per screen by the Implementer, checked by the Reviewer).
- Renderer style sheets outside the token file contain no literal font size and no literal control height; controls get them from tokens (a test scans the style sheets).
- In each screen, two buttons of the same variant and size have the same computed height, padding, radius and font; same for text fields, selects and search fields.
- Button hover, pressed, focus-visible and disabled states are visible and distinct in both themes; focus stays a 2 px ring distinct from selection.
- No colour literal exists in renderer styles outside the token file; every token has a light and a dark value; the contrast tests pass with the new values.
- The token values equal the palette table in Architectural decisions; `tests/renderer/tokens.test.ts` pins that table.
- The dark theme uses Dracula background `#282A36`, foreground `#F8F8F2`, selection `#44475A` and purple accent `#BD93F9`; the light theme uses Alucard background `#FFFBEB`, foreground `#1F1F1F`, selection `#CFCFDE` and purple accent `#644AC9`.
- The `--term-*` ANSI tokens equal the official Dracula (dark) and Alucard (light) ANSI values; `THEME_COLOURS` in `src/shared/theme.ts` equals `--color-canvas`, `--term-bg` and `--term-fg` in both themes.
- Panning the canvas by drag, wheel or arrow keys moves the grid by the same distance as the frames; zooming scales the grid around the same point as the frames.
- Dragging or resizing a workspace frame leaves the grid still.
- `tokens.css` defines the elevation steps (at least flat, raised, overlay, modal) and the gradient tokens, each with a light and a dark value; no stylesheet outside `tokens.css` declares a literal `box-shadow` or gradient (a test scans the style sheets).
- At rest, a workspace frame and a session tile have a computed `box-shadow` other than `none` in both themes; on hover the tile and the frame use the next elevation step; the selected frame differs from an unselected one and from the focus ring.
- Menus, popovers, the command palette and toasts use the overlay step; dialogs use the modal step over the backdrop.
- In dark, raised surfaces (frame, tile, menu, dialog) show an inset top highlight.
- Gradients appear only in the places requirement 11 lists (a test scans the style sheets for gradient use by selector); primary and destructive buttons have a gradient at rest, a different one on hover and pressed, and keep on-accent / on-danger text at 4.5:1 on every stop.
- No hover moves an element: the computed position of a tile or frame does not change on hover.
- Before / after screenshots (canvas with frames and tiles, sidebar, open menu, dialog, Settings; light and dark) are saved under `docs/feature-log/023-screenshots/` and linked from the log, and the after set shows the Dracula / Alucard palette, raised frames and tiles, and the gradient primary button.
- At 100% zoom dots are 32 px apart on screen; at the lowest zoom only every 4th dot shows; at the lowest and highest zoom the grid is still visible and does not turn into a dense texture.
- No new control, setting or menu item exists for the grid.
- The grid sits behind frames and tiles and is not visible through them.
- Existing tests pass; tests are updated only where they pin values this task changes (the token table and the theme mirror), never weakened.
- UX: `tokens.css` defines `--control-h-sm`, `--control-h-md`, `--control-h-lg` (24, 32, 40 px) and the matching padding and icon-size tokens; no stylesheet uses a control height other than these, and a test checks it.
- UX: every md button, text field, select, search field, textarea, tab, segmented item and menu item measures 32 px high and uses the 6 px radius and body font in the sidebar, canvas, tiles, open session bar, dialogs, Settings, project details, command palette and archive; sm controls measure 24 px.
- UX: no stylesheet outside `tokens.css` declares a literal `font-size` or a `font` shorthand with a literal size; all use `var(--text-*)`.
- UX: each of the six button variants shows a distinct rest, hover, pressed, focus-visible and disabled look in light and dark, and no rule uses `filter: brightness`.
- UX: every text field, select, search field and textarea shows one fill, outline and radius at rest; hover, focus (2 px accent ring) and disabled differ from rest; a field with an error shows a `--color-error` outline.
- UX: the AA ratios in the tests pass (text 4.5:1 for fg and muted on canvas, sidebar, frame, surface, hover, hover-strong and selected; status text on its status background; on-accent and on-danger on each button state; border-strong and focus ring 3:1).
- UX: sidebar, canvas, frame, tile, menu and dialog each differ from their neighbour layer by tone and by a hairline or shadow in both themes.
- UX: at 100% zoom the grid dots are 32 px apart and 2 px wide; at 50% and 60% zoom they are 128 world px apart (every 4th dot); at 70% and above 32 world px apart; at 150% they are 48 px apart.
- UX: panning the canvas by drag, wheel or arrow keys moves the dots by exactly the distance the frames move, and Cmd/Ctrl zoom scales the dots around the same point as the frames.
- UX: dragging or resizing a frame, and resizing the workspace pane, leaves every dot at the same screen position; the dots are never shown through a frame or tile and never receive pointer events.
- UX: the grid has `--color-grid` tokens in light and dark, and Settings, the zoom menu and the command palette have no new item for the grid.

## Architectural decisions

- Stays on plain CSS custom properties in the existing token file; no UI library, CSS framework, theme package or bundled font (no new dependency). The Dracula / Alucard values are copied as token literals. UI font stays system-ui, mono stays the current stack.
- Dracula is a colour palette only: token names, the size, type, radius, spacing and grid system, and the light / dark / system switch from 017 stay. No theme picker or third theme is added.
- Depth and gradients are CSS only (`box-shadow`, `linear-gradient` from tokens); no images, filters or blur effects (`backdrop-filter` is not used: it costs per frame on a large canvas). This relaxes the first-round limits "no gradients on surfaces" and "frame has no shadow at rest" on the user's request; the places for gradients are fixed by requirement 11.
- Source of the values: the official Dracula spec (https://draculatheme.com/spec), Dracula Classic and Alucard Classic. Official values are used where one exists; in-between surface steps and hover / pressed steps are shades between official values; AA overrides are the nearest passing shade of the same hue (requirement 9).
- `tests/renderer/tokens.test.ts` pins the palette table below; its contrast, light/dark parity and no-literal checks stay, and the contrast pairs listed in the UX criteria are checked.
- Supersedes the 017 colour token table, the 006 terminal palette values and the first-round 023 palette; 017 behaviour, layout, texts and step targets stay.
- The grid is drawn by the canvas background from the current pan and zoom (CSS background, not DOM nodes per cell), so it costs nothing per frame and cannot be hit by the pointer.
- The canvas background and terminal bg / fg are mirrored in `src/shared/theme.ts` for the main process (window background, tmux window-style); the mirror follows the new values.

**Palette (light = Alucard, dark = Dracula).** Marked * = official value; † = AA override (nearest passing shade); others are shades between official values. Contrast was computed by the Architect; the Implementer re-checks with the tests.

| token | light | dark |
|---|---|---|
| canvas | #FFFBEB * | #21222C * |
| sidebar | #EFEDDC * | #191A21 * |
| frame | #ECE9DF * | #282A36 * |
| surface | #FFFFFF | #343746 * |
| hover | #DEDCCF * | #424450 * |
| hover-strong | #CECCC0 * | #4A4D60 |
| selected | #CFCFDE * | #44475A * |
| fg | #1F1F1F * | #F8F8F2 * |
| muted | #5C573F † (comment #6C664B) | #BCC2DE † (comment #6272A4) |
| border | #DEDCCF * | #3A3C4E |
| border-strong | #837E68 | #7A86B5 |
| accent | #644AC9 * | #BD93F9 * |
| accent-hover | #5539B8 | #CAA6FA |
| accent-active | #4A31A0 | #D6ACFF * |
| on-accent | #FFFFFF | #21222C * |
| need / need-bg | #A34D14 * / #FBEBD8 | #FFB86C * / #3D3328 |
| error / error-bg | #CB3A2A * / #FFF1EB | #FF7A7A † (red #FF5555) / #3D2730 |
| working / working-bg | #036A96 * / #E2F0F5 | #8BE9FD * / #263845 |
| idle / idle-bg | #14710A * / #E3F0DC | #50FA7B * / #22392B |
| neutral-bg | #ECE9DF * | #343746 * |
| danger-fill | #CB3A2A * | #FF5555 * |
| danger-hover | #B32F21 | #FF6E6E * |
| danger-active | #9C281C | #FF8787 |
| on-danger | #FFFFFF | #21222C * |
| grid | #DEDCCF * | #343746 * |
| shadow | #1F1F1F * | #000000 |
| backdrop | #1F1F1F * | #000000 |
| term-bg / term-fg | #FFFBEB * / #1F1F1F * | #282A36 * / #F8F8F2 * |
| term-cursor / term-selection | #1F1F1F * / #CFCFDE * | #F8F8F2 * / #44475A * |

Terminal ANSI (official, all *). Dark (Dracula): black #21222C, red #FF5555, green #50FA7B, yellow #F1FA8C, blue #BD93F9, magenta #FF79C6, cyan #8BE9FD, white #F8F8F2; bright black #6272A4, bright red #FF6E6E, bright green #69FF94, bright yellow #FFFFA5, bright blue #D6ACFF, bright magenta #FF92DF, bright cyan #A4FFFF, bright white #FFFFFF. Light (Alucard): black #FFFBEB, red #CB3A2A, green #14710A, yellow #846E15, blue #644AC9, magenta #A3144D, cyan #036A96, white #1F1F1F; bright black #6C664B, bright red #D74C3D, bright green #198D0C, bright yellow #9E841A, bright blue #7862D0, bright magenta #BF185A, bright cyan #047FB4, bright white #2C2B31. Alucard maps ANSI black to the background and white to the foreground by design; this is kept as published.

Computed contrast (Architect, approximate): dark fg 11.1-16.3 on canvas, sidebar, frame, surface; muted at least 4.7 on every surface, hover, hover-strong and selected; accent 4.9 on surface, 5.9 on frame; on-accent at least 6.5 on accent states; error 4.7 on surface, 5.4 on error-bg; border-strong 3.3 on surface. Light fg at least 10.2 everywhere; muted at least 4.5 on every surface including hover-strong; accent 5.1-6.2 on surfaces; white on accent states at least 6.2; error 4.6 on error-bg; on-danger 5.0 on danger-fill; border-strong 3.4 on frame.

## UX/UI decisions

Facts: control heights before 023 were 24, 28, 30, 32, 40, 44 px; `--control-h` was 32 px; zoom is 50-150% (`ZOOM_MIN`/`ZOOM_MAX`); `SNAP` is 8 px.

**Size scale (tokens in `tokens.css`)**
- `--control-h-sm: 24px`, `--control-h-md: 32px`, `--control-h-lg: 40px`; `--control-h` is removed or aliased to md. No 28, 30 or 44 px control height remains.
- Horizontal padding: sm 8, md 12, lg 16 px. Icon size: sm 14, md 16, lg 16 px. Icon-only buttons are square.
- Font: sm uses `--text-caption`; md and lg use `--text-body`; primary and destructive use weight 600 (`--text-emphasis`).
- Radius: controls 6 px, cards 8 px, frames and dialogs 12 px (unchanged). Tabs, segmented items and menu items use md height and the control radius.
- md is the default everywhere. sm only for what is `.compact` today (tile and frame header actions, inline actions). lg only for the Settings and dialog rows that are 40-44 px today.
- Rows that are not controls (list rows, Settings rows) use `--row-h: 40px` min-height and md horizontal padding.

**Type scale.** The six existing tokens stay. Local 12px/18px values become caption or body. Only `var(--text-*)` is allowed for `font` and `font-size`.

**Palette.** The palette table in Architectural decisions (Dracula / Alucard) is the colour contract; it replaces the first-round palette. The tokens named below keep their roles.

**To be detailed by the Designer (reopen round).** The first-round Depth and Buttons subsections are removed: they forbade frame shadows at rest and gradients. The Designer replaces them with: the elevation scale values per theme (offset, blur, opacity, inset highlight in dark); which elevation each layer uses at rest, hover and selected; the selected-frame look versus the focus ring; the gradient tokens (stops, direction, strength) for each place in requirement 11; the six button variants with rest, hover, pressed, focus-visible and disabled looks on the new palette and gradients (hover is a token, never `filter`); and a check that the result looks clearly different from the first round in both themes.

**Form fields (text, search, select, textarea, checkbox, radio, segmented)**
- One look: `--color-surface` fill, 1 px `--color-border-strong` outline, 6 px radius, md height; textarea has the same padding and a min-height of 4 lines.
- Hover: outline mixes to fg at 60%. Focus: 2 px accent ring and accent outline. Disabled: `--color-neutral-bg` fill, border outline, opacity .6. Error: 1 px `--color-error` outline plus the existing error text; no icon added; focus on an error field keeps the accent ring.
- Checkbox and radio are 16 px with `accent-color: var(--color-accent)` and a 3:1 outline when unchecked. Segmented control: `--color-hover` track, surface item for the selected one at weight 600, md height.

**Canvas grid**
- Dot grid as a CSS background on `.canvas-viewport` (`app.css`), behind `.canvas-world`. No DOM nodes, no pointer events.
- Colour: token `--color-grid` (palette table), about 1.3:1 on the canvas in both themes: seen, not read. Dot is 2 px on screen at every zoom (radius 1 px), not scaled with zoom.
- Spacing: base 32 world px (4 x `SNAP`); screen period = 32 x zoom. Below 70% zoom (50% and 60% steps) the period is 128 world px (every 4th dot): 64 px at 50%, 77 px at 60%. From 70%: 32 world px (22 px at 70%, 32 at 100%, 48 at 150%). The switch is a hard step.
- `background-position` equals the pan offset and `background-size` the period x zoom, from the same view state as the frames, so dots sit at world multiples of 32, line up with frame edges, and zoom around the pointer keeps them under the same world point. Frame move and resize do not touch it, so the dots stay still then.
- Frames and tiles are opaque, so the grid shows only where none is drawn. Decorative: no contrast threshold, no accessible name; hidden under `forced-colors`. No setting, menu item or control is added for it.

**Motion.** Hover and focus transitions (tone and shadow) use `--motion` (120 ms; 0 under reduced motion). The grid has no transition on pan, zoom or frame drag.

**Reuse.** Extend the existing `button`, `.compact`, `.icon-button`, `.ghost`, `.link` and field selectors in `base.css`. Remove local heights and font sizes in `sessions.css` and `settings.css` in favour of the size tokens. Add a scan test for literal `font-size` and control heights outside `tokens.css`. Every colour token has a light and a dark value, and the `tokens.test.ts` table is extended.
````

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | architect | user feedback | Rev 2 not approved yet; user sent screenshots of Costs and Archive: "Przykłady ze screenów pokazują jak dane i tekst jest nagromaczony bez łądu i składu. układ jest fatalny, brak wyrównań, podstawowych zasad seo które wyróżniają co powinno być wyróżnione. chevrony w selectach źle wypozycjowane. tytuł enraky zaraz koło przycisków powrót itd". Widens scope beyond requirement 1 (layout, alignment, spacing, hierarchy). Defects confirmed in source: native select chevron ignores field padding (base.css field rules leave select appearance native); cost table sort headers are ghost buttons with 12 px padding, so labels do not line up with their right-aligned numbers, and Source is a plain bold th (CostSection.tsx); cost table overflows the panel (Source cut off); cost summary, unpriced note, legend, filter and caption stacked with no spacing rhythm; project title sits right after an sm Back button in the bar (sessions.css .project-details__bar); h1-h3 share one global style and margin (base.css), so Archive h2 and workspace h3 look alike and the h3 margin pushes the heading up against Restore in .archive-group-row; archive toolbar heading and fields not on one baseline; group toggle hover fill covers only the text width; archive row name is a button with its own padding, off the baseline of the other cells; Cost column dash not aligned with its header. Q11 asked (same task or split). |
| 2026-12-05 | architect | user feedback | Canvas grid; user: "a grid na canvas to chyba jednak powinny być linie. ukłąd, rozmiar grida powinien się zmieniać ale nie jako kropki. i może więcej stopni zmian, bo teraz jest chyba tylko jedna? albo żadnej zmiany tylko płynna zmiana razem z zoom?" Facts: src/shared/canvasLayout.ts ZOOM_MIN 50, ZOOM_MAX 150, ZOOM_STEP 10, SNAP 8; today gridTileSize (src/renderer/projects/canvasView.ts) switches the dot period from 32 to 128 world px below 70% zoom (one hard step). |
| 2026-12-05 | architect | proposal | Pending recommendation (not approved), folded into the next proposed spec revision; replaces the dot grid in R8, its criteria and the UX grid subsection: line grid instead of dots; minor lines every 32 world px (4 x SNAP), spacing scales proportionally with zoom (16 px at 50%, 32 at 100%, 48 at 150% on screen) with no thinning step; a major line every 4th minor line (128 world px: 64 / 128 / 192 px on screen) in a stronger grid token; lines 1 screen px wide at every zoom, not scaled; two tokens with light and dark values (--color-grid, --color-grid-major), decorative, still well below text contrast; still a CSS background on .canvas-viewport from the same pan and zoom as the frames, moves with pan, scales around the zoom point, still during frame move and resize, never through frames or tiles, no pointer events, hidden under forced-colors, no setting or control. Criteria to replace the dot ones: at 50%, 100% and 150% zoom minor lines are 16, 32 and 48 px apart and major lines 64, 128 and 192 px apart; every line is 1 px wide; minor and major lines sit at world multiples of 32 and 128, so snapped frame edges lie on lines; no zoom level switches the period. |
| 2026-12-05 | architect | user decision | Q11: layout, alignment, spacing and heading hierarchy go to a separate task 024 that depends on 023; 023 stays visual only (palette, depth, gradients, controls, grid) — user: "Tak, osobny 024". |
| 2026-12-05 | architect | user decision | Line grid accepted as recommended: minor lines every 32 world px scaling smoothly with zoom, major line every 128 world px, 1 px, no thinning step — user: "Tak, osobny 024" (answer to "Przyjąć grid jak wyżej i układ jako osobny task 024?"). |
| 2026-12-05 | architect | user request | Designer to be used for this round — user: "wykorzystaj designera". |
| 2026-12-05 | architect | proposal | Proposed spec rev 3 below replaces rev 2. Changes vs rev 2: R1 notes that layout, alignment and hierarchy are a follow-up task; R8 and its criteria, the UX grid criteria and the UX Canvas grid subsection switch from dots to a line grid (minor 32 / major 128 world px, continuous scaling, 1 px lines, --color-grid and new --color-grid-major); palette table gets grid minor (light #ECE9DF, dark #282A36) and grid-major (light #DEDCCF, dark #343746). Awaiting user approval; spec file unchanged. |

## Proposed spec rev 3 (2026-12-05, Dracula / Alucard, depth, line grid)

````markdown
---
id: 023-visual-polish-and-component-consistency
title: Visual polish and component consistency
status: todo
type: feature
depends: []
relates: [017-visual-redesign-and-theme-switch, 020-canvas-and-sidebar-ux-fixes, 004-projects-and-workspaces]
tracker:
ui: true
---

# Visual polish and component consistency

## Abstract

After 017 the app has tokens and a minimal layout, but it still looks dated: controls of the same kind differ in height, padding and type, and the canvas is a flat plane where panning the canvas and dragging a workspace frame look the same. This task raises the visual quality of both themes without adding or removing UI elements: one size and style system for every control, a subtle line grid on the canvas that moves and scales with the canvas, colours taken from the popular Dracula theme (Dracula Classic for dark, its official light variant Alucard Classic for light), and real depth: shadows, raised surfaces and a few restrained gradients where they help the user see layers, state and the primary action. The first round changed too little to be seen and left the app flat; the reopened round must be clearly visible at a glance and visually attractive. For software engineers who spend the day in the app.

## Requirements

1. Scope is visual only. The number and kind of UI elements, their texts, accessible names, roles, keyboard paths, menus and behaviour do not change. No element is added, removed, merged or moved to another place in the layout. Layout, alignment, spacing rhythm and heading hierarchy of the views are a separate task that follows this one.
2. Both themes are upgraded and stay calm: no decorative illustrations, no colour outside the token set. The dark theme follows the Dracula Classic palette and the light theme the Alucard Classic palette (https://draculatheme.com/spec): surfaces, text, accent, status and danger colours and the terminal palette take the official value where one exists, and a derived shade of it otherwise. The accent is Dracula purple (dark `#BD93F9`, light `#644AC9`), replacing indigo.
3. One control size scale, defined in the token file and used everywhere: every button, icon button, text field, select, search field, segmented control item, tab and menu item takes its height, horizontal padding, radius and font from it. Controls of the same kind and size have identical height, padding, radius, font and icon size in every view (sidebar, canvas, tiles, open session bar, dialogs, Settings, project details, command palette, archive).
4. One type scale: renderer styles take font size, weight and line height only from the type tokens; no local font sizes.
5. Button variants (primary, secondary, ghost, icon, link, destructive) have defined rest, hover, active (pressed), focus-visible and disabled looks in both themes; hover does not rely on a brightness filter.
6. Form controls (text, search, select, textarea, checkbox, radio, segmented) share one field look: fill, outline, radius, hover, focus and disabled, and an error look for a field with an error.
7. Depth: the UI is no longer flat. Sidebar, canvas, frames, tiles, menus and dialogs read as distinct layers through tone, hairline and shadow together, in both themes:
   - an elevation scale of at least four steps (flat, raised, overlay, modal), defined as tokens with a light and a dark value; dark shadows are stronger than light ones and raised dark surfaces also carry a faint top highlight so the edge reads on a dark background;
   - workspace frames and session tiles are raised at rest (a visible shadow, not only a hairline); hovering a tile or frame raises it one step; the selected frame has an accent-tinted selection look that differs from the focus ring;
   - the sidebar meets the canvas with a visible depth edge (shadow or highlight), not only a 1 px line;
   - menus, popovers, the command palette and toasts use the overlay step, dialogs the modal step over the dimmed backdrop.
8. Canvas grid: the canvas background shows a subtle line grid in both themes. Minor lines run every 32 world px (4 × the frame snap step) and every 4th line (128 world px) is a major line in a stronger tone, so snapped frame edges lie on lines. The spacing scales smoothly with zoom, with no step that thins or switches the period: minor lines are 16, 32 and 48 px apart on screen at 50%, 100% and 150% zoom. Every line is 1 screen px wide at every zoom. The grid is anchored to canvas coordinates: it moves with every canvas pan (drag, wheel, keyboard), scales around the same point as the frames, and stays still while a workspace frame is moved or resized. It stays behind frames and tiles and never competes with them. No setting or control is added for it.
9. Contrast stays WCAG AA in both themes (text 4.5:1, field outlines and focus ring 3:1). Where an official Dracula / Alucard value misses AA in the place it is used, the nearest shade of the same hue that passes is used instead (for example Dracula comment `#6272A4` as muted text). The grid is decorative and is not a contrast-bearing element.
10. The terminal palette follows the theme: dark uses the official Dracula ANSI colours, light the official Alucard ANSI colours, with terminal background, foreground, cursor and selection from the same palette. Terminal behaviour (rendering, fonts, preview layout) does not change.
11. Gradients are allowed only where they add UI or UX value, and only in these places: primary and destructive buttons (to read as the main action and to show hover and pressed), the selected segmented item and active tab, frame headers (to separate the header from the frame body), the sidebar background, and dialog and menu surfaces (a faint top-to-bottom light). Each gradient is a token with a light and a dark value, has two stops from the palette or shades of one token, and is subtle (no visible banding, no hue jump). No gradient on the canvas, the grid, text, the terminal or tile previews, status badges, or field backgrounds.
12. Hover, pressed and selection changes of raised elements animate shadow and tone with `--motion`; under reduced motion they change without animation. No element moves position on hover (no translate lift that shifts layout or hit areas).
13. The result is checked in the running app, not only in tests: the Implementer saves before / after screenshots of the canvas with frames and tiles, the sidebar, an open menu, a dialog and Settings, in light and dark, under `docs/feature-log/023-screenshots/` and links them from the log; the Reviewer compares them against this spec.

## Acceptance criteria

- Every action, control and text available before this task is still present, with the same accessible name, in the same place (checklist per screen by the Implementer, checked by the Reviewer).
- Renderer style sheets outside the token file contain no literal font size and no literal control height; controls get them from tokens (a test scans the style sheets).
- In each screen, two buttons of the same variant and size have the same computed height, padding, radius and font; same for text fields, selects and search fields.
- Button hover, pressed, focus-visible and disabled states are visible and distinct in both themes; focus stays a 2 px ring distinct from selection.
- No colour literal exists in renderer styles outside the token file; every token has a light and a dark value; the contrast tests pass with the new values.
- The token values equal the palette table in Architectural decisions; `tests/renderer/tokens.test.ts` pins that table.
- The dark theme uses Dracula background `#282A36`, foreground `#F8F8F2`, selection `#44475A` and purple accent `#BD93F9`; the light theme uses Alucard background `#FFFBEB`, foreground `#1F1F1F`, selection `#CFCFDE` and purple accent `#644AC9`.
- The `--term-*` ANSI tokens equal the official Dracula (dark) and Alucard (light) ANSI values; `THEME_COLOURS` in `src/shared/theme.ts` equals `--color-canvas`, `--term-bg` and `--term-fg` in both themes.
- Panning the canvas by drag, wheel or arrow keys moves the grid by the same distance as the frames; zooming scales the grid around the same point as the frames.
- Dragging or resizing a workspace frame leaves the grid still.
- `tokens.css` defines the elevation steps (at least flat, raised, overlay, modal) and the gradient tokens, each with a light and a dark value; no stylesheet outside `tokens.css` declares a literal `box-shadow` or gradient (a test scans the style sheets).
- At rest, a workspace frame and a session tile have a computed `box-shadow` other than `none` in both themes; on hover the tile and the frame use the next elevation step; the selected frame differs from an unselected one and from the focus ring.
- Menus, popovers, the command palette and toasts use the overlay step; dialogs use the modal step over the backdrop.
- In dark, raised surfaces (frame, tile, menu, dialog) show an inset top highlight.
- Gradients appear only in the places requirement 11 lists (a test scans the style sheets for gradient use by selector); primary and destructive buttons have a gradient at rest, a different one on hover and pressed, and keep on-accent / on-danger text at 4.5:1 on every stop.
- No hover moves an element: the computed position of a tile or frame does not change on hover.
- Before / after screenshots (canvas with frames and tiles, sidebar, open menu, dialog, Settings; light and dark) are saved under `docs/feature-log/023-screenshots/` and linked from the log, and the after set shows the Dracula / Alucard palette, raised frames and tiles, and the gradient primary button.
- At 50%, 100% and 150% zoom minor grid lines are 16, 32 and 48 px apart on screen and major lines 64, 128 and 192 px apart; no zoom level switches the period.
- No new control, setting or menu item exists for the grid.
- The grid sits behind frames and tiles and is not visible through them.
- Existing tests pass; tests are updated only where they pin values this task changes (the token table and the theme mirror), never weakened.
- UX: `tokens.css` defines `--control-h-sm`, `--control-h-md`, `--control-h-lg` (24, 32, 40 px) and the matching padding and icon-size tokens; no stylesheet uses a control height other than these, and a test checks it.
- UX: every md button, text field, select, search field, textarea, tab, segmented item and menu item measures 32 px high and uses the 6 px radius and body font in the sidebar, canvas, tiles, open session bar, dialogs, Settings, project details, command palette and archive; sm controls measure 24 px.
- UX: no stylesheet outside `tokens.css` declares a literal `font-size` or a `font` shorthand with a literal size; all use `var(--text-*)`.
- UX: each of the six button variants shows a distinct rest, hover, pressed, focus-visible and disabled look in light and dark, and no rule uses `filter: brightness`.
- UX: every text field, select, search field and textarea shows one fill, outline and radius at rest; hover, focus (2 px accent ring) and disabled differ from rest; a field with an error shows a `--color-error` outline.
- UX: the AA ratios in the tests pass (text 4.5:1 for fg and muted on canvas, sidebar, frame, surface, hover, hover-strong and selected; status text on its status background; on-accent and on-danger on each button state; border-strong and focus ring 3:1).
- UX: sidebar, canvas, frame, tile, menu and dialog each differ from their neighbour layer by tone and by a hairline or shadow in both themes.
- UX: every grid line is 1 px wide on screen at every zoom; minor lines sit at world multiples of 32 and major lines at world multiples of 128, so a snapped frame edge lies on a line.
- UX: panning the canvas by drag, wheel or arrow keys moves the grid lines by exactly the distance the frames move, and Cmd/Ctrl zoom scales the lines around the same point as the frames.
- UX: dragging or resizing a frame, and resizing the workspace pane, leaves every grid line at the same screen position; the lines are never shown through a frame or tile and never receive pointer events.
- UX: the grid has `--color-grid` (minor) and `--color-grid-major` tokens in light and dark, and Settings, the zoom menu and the command palette have no new item for the grid.

## Architectural decisions

- Stays on plain CSS custom properties in the existing token file; no UI library, CSS framework, theme package or bundled font (no new dependency). The Dracula / Alucard values are copied as token literals. UI font stays system-ui, mono stays the current stack.
- Dracula is a colour palette only: token names, the size, type, radius, spacing and grid system, and the light / dark / system switch from 017 stay. No theme picker or third theme is added.
- Depth and gradients are CSS only (`box-shadow`, `linear-gradient` from tokens); no images, filters or blur effects (`backdrop-filter` is not used: it costs per frame on a large canvas). This relaxes the first-round limits "no gradients on surfaces" and "frame has no shadow at rest" on the user's request; the places for gradients are fixed by requirement 11.
- Source of the values: the official Dracula spec (https://draculatheme.com/spec), Dracula Classic and Alucard Classic. Official values are used where one exists; in-between surface steps and hover / pressed steps are shades between official values; AA overrides are the nearest passing shade of the same hue (requirement 9).
- `tests/renderer/tokens.test.ts` pins the palette table below; its contrast, light/dark parity and no-literal checks stay, and the contrast pairs listed in the UX criteria are checked.
- Supersedes the 017 colour token table, the 006 terminal palette values and the first-round 023 palette; 017 behaviour, layout, texts and step targets stay.
- The grid is drawn by the canvas background from the current pan and zoom (CSS background, not DOM nodes per cell), so it costs nothing per frame and cannot be hit by the pointer.
- The canvas background and terminal bg / fg are mirrored in `src/shared/theme.ts` for the main process (window background, tmux window-style); the mirror follows the new values.

**Palette (light = Alucard, dark = Dracula).** Marked * = official value; † = AA override (nearest passing shade); others are shades between official values. Grid tones may be tuned by the Designer after the 50% zoom screenshot check. Contrast was computed by the Architect; the Implementer re-checks with the tests.

| token | light | dark |
|---|---|---|
| canvas | #FFFBEB * | #21222C * |
| sidebar | #EFEDDC * | #191A21 * |
| frame | #ECE9DF * | #282A36 * |
| surface | #FFFFFF | #343746 * |
| hover | #DEDCCF * | #424450 * |
| hover-strong | #CECCC0 * | #4A4D60 |
| selected | #CFCFDE * | #44475A * |
| fg | #1F1F1F * | #F8F8F2 * |
| muted | #5C573F † (comment #6C664B) | #BCC2DE † (comment #6272A4) |
| border | #DEDCCF * | #3A3C4E |
| border-strong | #837E68 | #7A86B5 |
| accent | #644AC9 * | #BD93F9 * |
| accent-hover | #5539B8 | #CAA6FA |
| accent-active | #4A31A0 | #D6ACFF * |
| on-accent | #FFFFFF | #21222C * |
| need / need-bg | #A34D14 * / #FBEBD8 | #FFB86C * / #3D3328 |
| error / error-bg | #CB3A2A * / #FFF1EB | #FF7A7A † (red #FF5555) / #3D2730 |
| working / working-bg | #036A96 * / #E2F0F5 | #8BE9FD * / #263845 |
| idle / idle-bg | #14710A * / #E3F0DC | #50FA7B * / #22392B |
| neutral-bg | #ECE9DF * | #343746 * |
| danger-fill | #CB3A2A * | #FF5555 * |
| danger-hover | #B32F21 | #FF6E6E * |
| danger-active | #9C281C | #FF8787 |
| on-danger | #FFFFFF | #21222C * |
| grid (minor) | #ECE9DF * | #282A36 * |
| grid-major | #DEDCCF * | #343746 * |
| shadow | #1F1F1F * | #000000 |
| backdrop | #1F1F1F * | #000000 |
| term-bg / term-fg | #FFFBEB * / #1F1F1F * | #282A36 * / #F8F8F2 * |
| term-cursor / term-selection | #1F1F1F * / #CFCFDE * | #F8F8F2 * / #44475A * |

Terminal ANSI (official, all *). Dark (Dracula): black #21222C, red #FF5555, green #50FA7B, yellow #F1FA8C, blue #BD93F9, magenta #FF79C6, cyan #8BE9FD, white #F8F8F2; bright black #6272A4, bright red #FF6E6E, bright green #69FF94, bright yellow #FFFFA5, bright blue #D6ACFF, bright magenta #FF92DF, bright cyan #A4FFFF, bright white #FFFFFF. Light (Alucard): black #FFFBEB, red #CB3A2A, green #14710A, yellow #846E15, blue #644AC9, magenta #A3144D, cyan #036A96, white #1F1F1F; bright black #6C664B, bright red #D74C3D, bright green #198D0C, bright yellow #9E841A, bright blue #7862D0, bright magenta #BF185A, bright cyan #047FB4, bright white #2C2B31. Alucard maps ANSI black to the background and white to the foreground by design; this is kept as published.

Computed contrast (Architect, approximate): dark fg 11.1-16.3 on canvas, sidebar, frame, surface; muted at least 4.7 on every surface, hover, hover-strong and selected; accent 4.9 on surface, 5.9 on frame; on-accent at least 6.5 on accent states; error 4.7 on surface, 5.4 on error-bg; border-strong 3.3 on surface. Light fg at least 10.2 everywhere; muted at least 4.5 on every surface including hover-strong; accent 5.1-6.2 on surfaces; white on accent states at least 6.2; error 4.6 on error-bg; on-danger 5.0 on danger-fill; border-strong 3.4 on frame.

## UX/UI decisions

Facts: control heights before 023 were 24, 28, 30, 32, 40, 44 px; `--control-h` was 32 px; zoom is 50-150% (`ZOOM_MIN`/`ZOOM_MAX`); `SNAP` is 8 px.

**Size scale (tokens in `tokens.css`)**
- `--control-h-sm: 24px`, `--control-h-md: 32px`, `--control-h-lg: 40px`; `--control-h` is removed or aliased to md. No 28, 30 or 44 px control height remains.
- Horizontal padding: sm 8, md 12, lg 16 px. Icon size: sm 14, md 16, lg 16 px. Icon-only buttons are square.
- Font: sm uses `--text-caption`; md and lg use `--text-body`; primary and destructive use weight 600 (`--text-emphasis`).
- Radius: controls 6 px, cards 8 px, frames and dialogs 12 px (unchanged). Tabs, segmented items and menu items use md height and the control radius.
- md is the default everywhere. sm only for what is `.compact` today (tile and frame header actions, inline actions). lg only for the Settings and dialog rows that are 40-44 px today.
- Rows that are not controls (list rows, Settings rows) use `--row-h: 40px` min-height and md horizontal padding.

**Type scale.** The six existing tokens stay. Local 12px/18px values become caption or body. Only `var(--text-*)` is allowed for `font` and `font-size`.

**Palette.** The palette table in Architectural decisions (Dracula / Alucard) is the colour contract; it replaces the first-round palette. The tokens named below keep their roles.

**To be detailed by the Designer (reopen round).** The first-round Depth and Buttons subsections are removed: they forbade frame shadows at rest and gradients. The Designer replaces them with: the elevation scale values per theme (offset, blur, opacity, inset highlight in dark); which elevation each layer uses at rest, hover and selected; the selected-frame look versus the focus ring; the gradient tokens (stops, direction, strength) for each place in requirement 11; the six button variants with rest, hover, pressed, focus-visible and disabled looks on the new palette and gradients (hover is a token, never `filter`); and a check that the result looks clearly different from the first round in both themes.

**Form fields (text, search, select, textarea, checkbox, radio, segmented)**
- One look: `--color-surface` fill, 1 px `--color-border-strong` outline, 6 px radius, md height; textarea has the same padding and a min-height of 4 lines.
- Hover: outline mixes to fg at 60%. Focus: 2 px accent ring and accent outline. Disabled: `--color-neutral-bg` fill, border outline, opacity .6. Error: 1 px `--color-error` outline plus the existing error text; no icon added; focus on an error field keeps the accent ring.
- Checkbox and radio are 16 px with `accent-color: var(--color-accent)` and a 3:1 outline when unchecked. Segmented control: `--color-hover` track, surface item for the selected one at weight 600, md height.

**Canvas grid**
- Line grid as a CSS background on `.canvas-viewport` (`app.css`), behind `.canvas-world`. No DOM nodes, no pointer events.
- Minor lines every 32 world px (4 x `SNAP`) in `--color-grid`; major lines every 128 world px in `--color-grid-major`. Both are 1 px on screen at every zoom, not scaled with zoom. Seen, not read: decorative, no contrast threshold.
- Spacing = world step x zoom, continuous over the whole zoom range (`ZOOM_MIN` 50 to `ZOOM_MAX` 150): minor 16 / 32 / 48 px and major 64 / 128 / 192 px at 50 / 100 / 150%. No hard step and no period switch; the first-round thinning below 70% is removed.
- `background-position` equals the pan offset and `background-size` the period x zoom, from the same view state as the frames, so lines sit at world multiples of 32 and 128, line up with snapped frame edges, and zoom around the pointer keeps them under the same world point. Frame move and resize do not touch it, so the lines stay still then.
- Frames and tiles are opaque, so the grid shows only where none is drawn. Hidden under `forced-colors`. No setting, menu item or control is added for it.

**Motion.** Hover and focus transitions (tone and shadow) use `--motion` (120 ms; 0 under reduced motion). The grid has no transition on pan, zoom or frame drag.

**Reuse.** Extend the existing `button`, `.compact`, `.icon-button`, `.ghost`, `.link` and field selectors in `base.css`. Remove local heights and font sizes in `sessions.css` and `settings.css` in favour of the size tokens. Add a scan test for literal `font-size` and control heights outside `tokens.css`. Every colour token has a light and a dark value, and the `tokens.test.ts` table is extended. The Designer also sets the two grid tones per theme and checks the 50% zoom density on a screenshot.
````

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | architect | user approval | Rev 3 approved for 023 — user: "023 tak, 024 do zmian". 024 not approved; nothing created for it, no relates added. |
| 2026-12-05 | architect | spec | Spec overwritten with rev 3 (block above); read back: file equals rev 3, status todo, line grid in R8, Dracula accent #BD93F9 / Alucard #644AC9, requirements 1-13 in order. Original spec text kept verbatim below for restore. |
| 2026-12-05 | architect | prompt | Prompt rewritten for the reopened round: before/after screenshots, palette and theme.ts mirror, elevation and gradient tokens with scan test, line grid without the sparse step (GRID_SPARSE_BELOW_ZOOM / GRID_SPARSE_FACTOR removed), --term-* values now in scope, layout fixes out of scope, extend the unreleased 0.3.0 CHANGELOG entry. |
| 2026-12-05 | architect | decisions | No new dependency; CSS only, no backdrop-filter; Designer to detail depth, gradients, button looks and grid tones (user: "wykorzystaj designera"); depends none; relates 017, 020, 004; layout follow-up task pending user changes. Status todo. |

## Original spec before the rev 3 overwrite (2026-12-05)

````markdown
---
id: 023-visual-polish-and-component-consistency
title: Visual polish and component consistency
status: done
type: feature
depends: []
relates: [017-visual-redesign-and-theme-switch, 020-canvas-and-sidebar-ux-fixes, 004-projects-and-workspaces]
tracker:
ui: true
---

# Visual polish and component consistency

## Abstract

After 017 the app has tokens and a minimal layout, but it still looks dated: controls of the same kind differ in height, padding and type (24, 28, 30, 32, 40, 44 px heights; local 12 px / 18 px font sizes), and the canvas is a flat plane where panning the canvas and dragging a workspace frame look the same. This task raises the visual quality of the light and dark themes without adding or removing UI elements: one size and style system for every control, a refined palette and depth, and a subtle background grid on the canvas that moves with the canvas, not with a frame. For software engineers who spend the day in the app.

## Requirements

1. Scope is visual only. The number and kind of UI elements, their texts, accessible names, roles, keyboard paths, menus and behaviour do not change. No element is added, removed, merged or moved to another place in the layout.
2. Both themes (light and dark) are upgraded; the result stays minimal: no gradients on surfaces, no decorative illustrations, no new colours beyond the token set. Token colour values from 017 may change; the accent stays indigo and the WCAG AA thresholds stay.
3. One control size scale, defined in the token file and used everywhere: every button, icon button, text field, select, search field, segmented control item, tab and menu item takes its height, horizontal padding, radius and font from it. Controls of the same kind and size have identical height, padding, radius, font and icon size in every view (sidebar, canvas, tiles, open session bar, dialogs, Settings, project details, command palette, archive).
4. One type scale: renderer styles take font size, weight and line height only from the type tokens; no local font sizes.
5. Button variants (primary, secondary, ghost, icon, link, destructive) have defined rest, hover, active (pressed), focus-visible and disabled looks in both themes; hover no longer relies on a brightness filter.
6. Form controls (text, search, select, textarea, checkbox, radio, segmented) share one field look: fill, outline, radius, hover, focus and disabled, and an error look for a field with an error.
7. Depth and surfaces are refined per theme (surface tones, hairlines, elevation shadows) so that sidebar, canvas, frames, tiles, menus and dialogs read as distinct layers.
8. Canvas grid: the canvas background shows a subtle dot grid in both themes, one dot every 32 world px (4 × the frame snap step), so frames line up with it. At low zoom, where dots would get dense, only every 4th dot is shown. It is anchored to canvas coordinates: it moves with every canvas pan (drag, wheel, keyboard) and scales with zoom, and it stays still while a workspace frame is moved or resized. It stays behind frames and tiles, never competes with them, and keeps a readable density at every zoom level. No setting or control is added for it.
9. Contrast stays WCAG AA in both themes (text 4.5:1, field outlines and focus ring 3:1); the grid is decorative and is not a contrast-bearing element.
10. The terminal ANSI palette and the open terminal look are not part of this task.

## Acceptance criteria

- Every action, control and text available before this task is still present, with the same accessible name, in the same place (checklist per screen by the Implementer, checked by the Reviewer).
- Renderer style sheets outside the token file contain no literal font size and no literal control height; controls get them from tokens (a test scans the style sheets).
- In each screen, two buttons of the same variant and size have the same computed height, padding, radius and font; same for text fields, selects and search fields.
- Button hover, pressed, focus-visible and disabled states are visible and distinct in both themes; focus stays a 2 px ring distinct from selection.
- No colour literal exists in renderer styles outside the token file; every token has a light and a dark value; the contrast tests pass with the new values.
- Panning the canvas by drag, wheel or arrow keys moves the grid by the same distance as the frames; zooming scales the grid around the same point as the frames.
- Dragging or resizing a workspace frame leaves the grid still.
- At 100% zoom dots are 32 px apart on screen; at the lowest zoom only every 4th dot shows; at the lowest and highest zoom the grid is still visible and does not turn into a dense texture.
- No new control, setting or menu item exists for the grid.
- The accent stays indigo in both themes.
- The grid sits behind frames and tiles and is not visible through them.
- Existing tests pass; tests are updated only where they pin values this task changes (the 017 token table), never weakened.
- UX: `tokens.css` defines `--control-h-sm`, `--control-h-md`, `--control-h-lg` (24, 32, 40 px) and the matching padding and icon-size tokens; no stylesheet uses a control height other than these, and a test checks it.
- UX: every md button, text field, select, search field, textarea, tab, segmented item and menu item measures 32 px high and uses the 6 px radius and body font in the sidebar, canvas, tiles, open session bar, dialogs, Settings, project details, command palette and archive; sm controls measure 24 px.
- UX: no stylesheet outside `tokens.css` declares a literal `font-size` or a `font` shorthand with a literal size; all use `var(--text-*)`.
- UX: each of the six button variants shows a distinct rest, hover, pressed, focus-visible and disabled look in light and dark, and no rule uses `filter: brightness`.
- UX: every text field, select, search field and textarea shows one fill, outline and radius at rest; hover, focus (2 px accent ring) and disabled differ from rest; a field with an error shows a `--color-error` outline.
- UX: the light and dark tokens in the palette table of the UX/UI decisions are used; accent is `#3b55d9` and `#93a8ff` unchanged; `THEME_COLOURS.canvas` equals `--color-canvas` in both themes; the AA ratios in the tests pass (text 4.5:1, border-strong and focus ring 3:1).
- UX: sidebar, canvas, frame, tile, menu and dialog each differ from their neighbour layer by tone or a hairline in both themes, and no surface uses a gradient.
- UX: at 100% zoom the grid dots are 32 px apart and 2 px wide; at 50% and 60% zoom they are 128 world px apart (every 4th dot); at 70% and above 32 world px apart; at 150% they are 48 px apart.
- UX: panning the canvas by drag, wheel or arrow keys moves the dots by exactly the distance the frames move, and Cmd/Ctrl zoom scales the dots around the same point as the frames.
- UX: dragging or resizing a frame, and resizing the workspace pane, leaves every dot at the same screen position; the dots are never shown through a frame or tile and never receive pointer events.
- UX: the grid has `--color-grid` tokens in light and dark, and Settings, the zoom menu and the command palette have no new item for the grid.

## Architectural decisions

- Stays on plain CSS custom properties in the existing token file; no UI library, CSS framework or bundled font (no new dependency). UI font stays system-ui, mono stays the current stack.
- `tests/renderer/tokens.test.ts` pins the 017 colour table; its table is updated to the new values. Its contrast, light/dark parity and no-literal checks stay as they are.
- Supersedes the 017 colour token table and its sizes where this task's design says so; 017 behaviour, layout, texts and step targets stay.
- The grid is drawn by the canvas background from the current pan and zoom (CSS background, not DOM nodes per cell), so it costs nothing per frame and cannot be hit by the pointer.
- The canvas background colour is mirrored in `src/shared/theme.ts` for the main process; if `--color-canvas`, `--term-bg` or `--term-fg` change, that mirror changes with them.
- Grid colours are tokens with a light and a dark value.

## UX/UI decisions

Facts: control heights today are 24, 28, 30, 32, 40, 44 px; `--control-h` is 32 px; zoom is 50-150% (`ZOOM_MIN`/`ZOOM_MAX`); `SNAP` is 8 px.

**Size scale (tokens in `tokens.css`)**
- `--control-h-sm: 24px`, `--control-h-md: 32px`, `--control-h-lg: 40px`; `--control-h` is removed or aliased to md. No 28, 30 or 44 px control height remains.
- Horizontal padding: sm 8, md 12, lg 16 px. Icon size: sm 14, md 16, lg 16 px. Icon-only buttons are square.
- Font: sm uses `--text-caption`; md and lg use `--text-body`; primary and destructive use weight 600 (`--text-emphasis`).
- Radius: controls 6 px, cards 8 px, frames and dialogs 12 px (unchanged). Tabs, segmented items and menu items use md height and the control radius.
- md is the default everywhere. sm only for what is `.compact` today (tile and frame header actions, inline actions). lg only for the Settings and dialog rows that are 40-44 px today.
- Rows that are not controls (list rows, Settings rows) use `--row-h: 40px` min-height and md horizontal padding.

**Type scale.** The six existing tokens stay. Local 12px/18px values become caption or body. Only `var(--text-*)` is allowed for `font` and `font-size`.

**Palette (light / dark)**

| token | light | dark |
|---|---|---|
| canvas | #f3f3f6 | #101013 |
| sidebar | #ebebf0 | #17171b |
| frame | #e9e9ef | #1a1a1f |
| surface | #ffffff | #25252b |
| hover | #e1e1e9 | #30303a |
| selected | #e0e6ff | #283057 |
| fg | #17171c | #ededf2 |
| muted | #50505c | #a9a9b6 |
| border | #d9d9e1 | #2f2f38 |
| border-strong | #787884 | #7a7a88 |
| accent | #3b55d9 (unchanged) | #93a8ff (unchanged) |
| on-accent | unchanged | unchanged |

Status colours (need, error, working, idle, neutral-bg, danger-fill) and `--term-*` stay at the 017 values. `THEME_COLOURS.canvas` in `src/shared/theme.ts` becomes light #f3f3f6, dark #101013; the `tokens.test.ts` table is updated. Neutrals get a faint cool tint to sit with the indigo accent. Computed contrast (light / dark): fg on canvas, sidebar, frame, surface 16.1 / 15.0 / 14.8 / 17.9 and 16.3 / 15.3 / 14.9 / 13.1; muted 7.2 / 6.7 / 6.6 / 7.9 and 8.2 / 7.7 / 7.5 / 6.6; accent 5.4 / 5.1 / 5.0 / 6.0 and 8.4 / 7.9 / 7.7 / 6.7; border-strong 3.9 / 3.7 / 3.6 / 4.4 and 4.5 / 4.2 / 4.1 / 3.6; fg and muted on hover and selected at least 5.5. The Implementer re-checks with the contrast tests.

**Depth.** Layers are told apart by tone, then a 1 px `--color-border` hairline, then shadow; no gradients. Elevations: `--elevation-1: 0 1px 2px shadow 10%`, `--elevation-2: 0 6px 20px shadow 18%` (menus, popovers), `--elevation-3: 0 16px 48px shadow 30%` (dialogs), plus the dialog backdrop. In dark the hairline carries more than the shadow. A frame has no shadow at rest, `--elevation-1` when selected, and keeps the 1 px border-strong selection ring. Tiles sit on `--color-surface` with no shadow.

**Buttons (six variants, both themes; hover is a token background, never `filter`)**
- Secondary (default): rest `--color-hover` fill; hover `--color-hover-strong` (light #d6d6e0, dark #3a3a46); pressed `--color-border` fill; disabled opacity .45 and `cursor: not-allowed`.
- Primary: accent fill; hover `--color-accent-hover` (light #2f46c0, dark #a9b9ff); pressed `--color-accent-active` (light #2639a6, dark #bdc9ff); on-accent text stays at least 4.5:1 on each state.
- Ghost: transparent; hover `--color-hover`; pressed `--color-hover-strong`.
- Icon: transparent, muted icon; hover `--color-hover` with fg icon; `aria-expanded=true` as today.
- Link: accent text, underline; hover `--color-accent-hover`; pressed `--color-accent-active`.
- Destructive: danger-fill; hover `--color-danger-hover` (light #9a1f18, dark #ffb4ae); pressed `--color-danger-active` (light #85190f, dark #ffc9c4); on-danger text at least 4.5:1 on each state.
- Focus-visible is the existing 2 px accent ring with 2 px offset on every control, never a hover or selection tone. Disabled shows no hover.

**Form fields (text, search, select, textarea, checkbox, radio, segmented)**
- One look: `--color-surface` fill, 1 px `--color-border-strong` outline, 6 px radius, md height; textarea has the same padding and a min-height of 4 lines.
- Hover: outline mixes to fg at 60%. Focus: 2 px accent ring and accent outline. Disabled: `--color-neutral-bg` fill, border outline, opacity .6. Error: 1 px `--color-error` outline plus the existing error text; no icon added; focus on an error field keeps the accent ring.
- Checkbox and radio are 16 px with `accent-color: var(--color-accent)` and a 3:1 outline when unchecked. Segmented control: `--color-hover` track, surface item for the selected one at weight 600, md height.

**Canvas grid**
- Dot grid as a CSS background on `.canvas-viewport` (`app.css`), behind `.canvas-world`. No DOM nodes, no pointer events.
- Colour: token `--color-grid` (light #c4c4cf, dark #2e2e38), about 1.6:1 / 1.4:1 on the canvas: seen, not read. Dot is 2 px on screen at every zoom (radius 1 px), not scaled with zoom.
- Spacing: base 32 world px (4 x `SNAP`); screen period = 32 x zoom. Below 70% zoom (50% and 60% steps) the period is 128 world px (every 4th dot): 64 px at 50%, 77 px at 60%. From 70%: 32 world px (22 px at 70%, 32 at 100%, 48 at 150%). The switch is a hard step.
- `background-position` equals the pan offset and `background-size` the period x zoom, from the same view state as the frames, so dots sit at world multiples of 32, line up with frame edges, and zoom around the pointer keeps them under the same world point. Frame move and resize do not touch it, so the dots stay still then.
- Frames and tiles are opaque, so the grid shows only where none is drawn. Decorative: no contrast threshold, no accessible name; hidden under `forced-colors`. No setting, menu item or control is added for it.

**Motion.** Hover and focus transitions use `--motion` (120 ms; 0 under reduced motion). The grid has no transition on pan, zoom or frame drag.

**Reuse.** Extend the existing `button`, `.compact`, `.icon-button`, `.ghost`, `.link` and field selectors in `base.css`. Remove local heights and font sizes in `sessions.css` and `settings.css` in favour of the size tokens. Add a scan test for literal `font-size` and control heights outside `tokens.css`. New tokens (`--color-grid`, hover-strong, accent and danger hover/active) get a light and a dark value, and the `tokens.test.ts` table is extended.
````

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | designer | proposal | Proposed UX section below (reopen round, interactive: spec file unchanged until the user approves). Replaces the "To be detailed by the Designer" paragraph with Depth, Selection and focus, Gradients, Buttons and Distinct from the first round; changes the segmented track in Form fields, finalises the grid tones, extends Motion and Reuse; adds 8 UX criteria. Decisions D15-D24 get their own rows after approval. |
| 2026-12-05 | designer | user question | Q12: approve the Proposed UX section and its added UX criteria? — Recommendation: approve (details every open point; gradient stop contrast computed). |
| 2026-12-05 | designer | finding | Conflict in Architectural decisions, outside the UX section, to be asked after Q12: light error #CB3A2A is 4.14:1 on frame #ECE9DF and 4.26:1 on sidebar #EFEDDC, below 4.5:1 required by the existing contrast test and requirement 9. Nearest checked passing shade: #BE3627 (4.61 frame, 4.76 sidebar, 5.61 surface). |

## Proposed UX section (Designer, 2026-12-05, reopen round)

````markdown
## UX/UI decisions

Facts: control heights before 023 were 24, 28, 30, 32, 40, 44 px; `--control-h` was 32 px; zoom is 50-150% (`ZOOM_MIN`/`ZOOM_MAX`); `SNAP` is 8 px.

**Size scale (tokens in `tokens.css`)**
- `--control-h-sm: 24px`, `--control-h-md: 32px`, `--control-h-lg: 40px`; `--control-h` is removed or aliased to md. No 28, 30 or 44 px control height remains.
- Horizontal padding: sm 8, md 12, lg 16 px. Icon size: sm 14, md 16, lg 16 px. Icon-only buttons are square.
- Font: sm uses `--text-caption`; md and lg use `--text-body`; primary and destructive use weight 600 (`--text-emphasis`).
- Radius: controls 6 px, cards 8 px, frames and dialogs 12 px (unchanged). Tabs, segmented items and menu items use md height and the control radius.
- md is the default everywhere. sm only for what is `.compact` today (tile and frame header actions, inline actions). lg only for the Settings and dialog rows that are 40-44 px today.
- Rows that are not controls (list rows, Settings rows) use `--row-h: 40px` min-height and md horizontal padding.

**Type scale.** The six existing tokens stay. Local 12px/18px values become caption or body. Only `var(--text-*)` is allowed for `font` and `font-size`.

**Palette.** The palette table in Architectural decisions (Dracula / Alucard) is the colour contract; it replaces the first-round palette. Gradient stops that are not in the table are shade tokens listed under Gradients.

**Depth: elevation tokens.** Notation `x y blur spread opacity`; shadow colour is `--color-shadow`, hairline is a `0 0 0 1px` ring, highlight is `inset 0 1px 0` of `#F8F8F2`.

| token | light | dark: highlight; hairline (`--color-border-strong`); shadows |
|---|---|---|
| flat | none | none |
| `--elevation-raised` | ring shadow 8%; 0 1 2 0 10%; 0 4 12 -2 14% | 8%; 28%; 0 1 3 0 45%; 0 6 16 -2 50% |
| `--elevation-lifted` | ring 10%; 0 3 6 0 10%; 0 12 24 -4 20% | 11%; 45%; 0 4 8 0 45%; 0 14 28 -4 60% |
| `--elevation-overlay` | ring 10%; 0 4 8 0 10%; 0 18 40 -6 26% | 12%; 45%; 0 6 12 0 45%; 0 20 44 -6 65% |
| `--elevation-modal` | ring 12%; 0 8 16 0 12%; 0 32 72 -12 40% | 14%; 55%; 0 10 20 0 50%; 0 36 80 -12 75% |
| `--elevation-edge` (sidebar) | 1 0 0 0 10%; 4 0 16 -2 14% | 1 0 0 0 60%; 6 0 20 -2 55%; inset -1 0 0 highlight 6% |
| `--backdrop` | `--color-backdrop` 45% | `--color-backdrop` 65% |

**Depth: which layer uses what**

| layer | rest | hover | other |
|---|---|---|---|
| canvas, list and table rows, banners, badges, fields | flat | tone only | |
| sidebar (projects and Settings) | edge, cast over the canvas, carried across the splitter | | splitter hover and focus keep the accent line |
| workspace frame | raised | lifted | selected: see Selection |
| session tile | raised | lifted | needs input: current level plus the 2 px need ring |
| Settings and overview cards, centred empty card, open view bar | raised | none (not clickable) | |
| zoom toolbar | lifted | | |
| menus, tooltips and popovers, command palette, toasts, history panel, terminal hint and error card, shortcut hint | overlay | | |
| dialogs | modal over `--backdrop` | | |

- Hovering a tile also lifts its frame; both only change shadow and tone. Nothing translates or scales.
- The dark highlight must stay visible on top edges: a child that paints over the top edge (frame header) carries the same highlight, and keeps the 12 px top radius so no gradient spills past the corners.

**Selection and focus (never the same look)**
- Focus-visible: crisp 2 px solid `--color-accent` outline with a 2 px offset (inset where it is inset today). No glow.
- Selected frame (`--selection-frame`, added to its elevation): flush 1 px ring of accent at 70% plus a soft blurred glow, `0 0 24px` accent at 28% light, 35% dark, and the accent-tinted header gradient. No offset, no solid 2 px line. A selected and focused frame shows both.
- Selected segmented item and active tab: selected gradient, raised shadow, fg text at weight 600, `inset 0 -2px 0` bar in `--color-selected-bar` (light `#644AC9`, dark `#D6ACFF`). No full accent border; accent-coloured tab text is dropped (below 4.5:1 on the dark selected fill).
- Selected tree row and active palette row: `--color-selected` fill plus `inset 3px 0 0` accent bar; no gradient.
- Forced colours: where shadows and gradients are dropped, the selected frame, segment, tab and row keep a mark in a system colour that does not change the element's size or position.

**Gradients (all `linear-gradient`, top to bottom, two stops; stops are colour tokens with light and dark values)**

| gradient token | used on | light top → bottom | dark top → bottom |
|---|---|---|---|
| `--gradient-primary` | primary button rest | #7359D6 → #5E43C4 | #D6ACFF → #BD93F9 |
| `--gradient-primary-hover` | primary hover | #644AC9 → #5539B8 | #E4C6FF → #CAA6FA |
| `--gradient-primary-active` | primary pressed | #4A31A0 → #5539B8 | #A87EE8 → #BD93F9 |
| `--gradient-danger` | destructive rest | #CB3A2A → #B32F21 | #FF6E6E → #FF5555 |
| `--gradient-danger-hover` | destructive hover | #BC3325 → #9C281C | #FF8787 → #FF6E6E |
| `--gradient-danger-active` | destructive pressed | #8A2318 → #9C281C | #F25050 → #FF5555 |
| `--gradient-selected` | selected segment, active tab | #FFFFFF → #E9E5F9 | #4D506A → #44475A |
| `--gradient-frame-header` | frame header | #FFFFFF → #ECE9DF | #3A3C4E → #2E303E |
| `--gradient-frame-header-selected` | selected frame header | #E4DEF7 → #EEEAF8 | #4B416B → #363350 |
| `--gradient-sidebar` | projects and Settings sidebar, splitter | #E7E3DB → #EFEDDC | #282534 → #191A21 |
| `--gradient-surface` | dialogs and menus | #FFFFFF → #FAF8F0 | #343746 → #2E303E |

- The frame header also has a 1 px `--color-border` line at its bottom (inset shadow, header height unchanged).
- Surface gradient darkens downward from the surface value, so no text loses contrast against the table's surface.
- The command palette, toasts, popovers, tiles and cards stay flat fills.
- Computed contrast: on-accent at least 5.0 on every primary stop; on-danger at least 4.5 on every destructive stop (lowest dark #F25050, 4.54); fg and muted at least 5.2 on header, sidebar, surface stops; fg at least 7.3 on the selected stops; light need on the sidebar top 4.5.

**Buttons (six variants; every state is a token, never `filter`)**

| variant | rest | hover | pressed | disabled |
|---|---|---|---|---|
| secondary | `--color-hover` fill, `--shadow-control` | `--color-hover-strong`, `--shadow-control-hover` | `--color-selected`, `--shadow-pressed` | fill only, no shadow, opacity .45 |
| primary | primary gradient, `--shadow-primary` glow | hover gradient, wider glow | active gradient, `--shadow-pressed` | flat `--color-hover`, muted text, no gradient or shadow, opacity .45 |
| destructive | danger gradient, `--shadow-danger` glow | hover gradient, wider glow | active gradient, `--shadow-pressed` | as primary |
| ghost | transparent, flat | `--color-hover` | `--color-hover-strong`, `--shadow-pressed` | transparent, opacity .45 |
| icon | transparent, muted icon | `--color-hover`, fg icon | `--color-hover-strong`, `--shadow-pressed`; `aria-expanded=true`: `--color-selected`, fg | transparent, opacity .45 |
| link | accent text, 1 px underline | `--color-accent-hover`, 2 px underline | `--color-accent-active`, 2 px underline | muted, opacity .45 |

- Focus-visible is the focus outline above on all six, on top of the rest or hover look. Disabled shows no hover and keeps `cursor: not-allowed`.
- `--shadow-control`: `inset 0 0 0 1px` shadow 10% and `0 1px 2px` shadow 12% (dark: highlight 10% and `0 1px 2px` 45%). Hover: `0 3px 8px -1px` shadow 20% (dark 55%, highlight 14%). `--shadow-pressed`: `inset 0 1px 3px` shadow 22% (dark `inset 0 2px 4px` 55%).
- Primary and destructive glow: rest `0 1px 2px` shadow 20% and `0 3px 10px -2px` own fill colour 45%; hover `0 5px 16px -3px` own fill colour 60%; dark rest 35%, hover 50%, plus highlight 35%.
- Buttons that act as rows or surfaces (tree item, tile open area, frame header, menu item, tab, table header and row buttons, zoom toolbar buttons) have no control shadow; they use tone only (tabs: see Selection).
- Menu item hover and focus: `--color-hover`; a danger menu item uses `--color-error-bg` instead, so its text keeps 4.5:1.

**Form fields (text, search, select, textarea, checkbox, radio, segmented)**
- One look: `--color-surface` fill, 1 px `--color-border-strong` outline, 6 px radius, md height; textarea has the same padding and a min-height of 4 lines. No shadow, no gradient.
- Hover: outline mixes to fg at 60%. Focus: 2 px accent ring and accent outline. Disabled: `--color-neutral-bg` fill, border outline, opacity .6. Error: 1 px `--color-error` outline plus the existing error text; no icon added; focus on an error field keeps the accent ring.
- Checkbox and radio are 16 px with `accent-color: var(--color-accent)` and a 3:1 outline when unchecked.
- Segmented control and tabs: recessed track `--color-track` (light #DEDCCF, dark #191A21) with `--shadow-pressed`; unselected items muted, hover fg on `--color-hover-strong`; selected as under Selection; md height.

**Canvas grid**
- Line grid as a CSS background on `.canvas-viewport` (`app.css`), behind `.canvas-world`. No DOM nodes, no pointer events.
- Minor lines every 32 world px (4 x `SNAP`) in `--color-grid`; major lines every 128 world px in `--color-grid-major`, tones as in the palette table (about 1.1-1.2:1 and 1.3:1 on the canvas). Both are 1 px on screen at every zoom. Seen, not read: decorative, no contrast threshold.
- Spacing = world step x zoom, continuous over the whole zoom range: minor 16 / 32 / 48 px and major 64 / 128 / 192 px at 50 / 100 / 150%. No period switch.
- `background-position` equals the pan offset and `background-size` the period x zoom, from the same view state as the frames. Frame move and resize do not touch it.
- Frames and tiles are opaque. Hidden under `forced-colors`. No setting, menu item or control is added for it. The Implementer checks the 50% screenshot; the minor lines must read as a grid, not as a texture.

**Motion.** Tone, shadow and gradient stops change over `--motion` (120 ms; 0 under reduced motion). No transform on hover. The grid has no transition on pan, zoom or frame drag.

**Distinct from the first round.** At 100% zoom, in both themes, the after screenshots must show without zooming in: cream or Dracula blue-grey surfaces; a purple gradient primary button with a glow; frames with a header band and a cast shadow; tiles raised above their frame; a purple glow on the selected frame; a sidebar with a purple-tinted top and a shadow on the canvas; a dialog and a menu visibly floating; a selected tab with a purple bar. If one of these is not noticeable beside the before shot, the round is not done; values are changed in the tokens and in this section, not locally.

**Reuse.** Extend the existing `button`, `.compact`, `.icon-button`, `.ghost`, `.link`, field, `.segmented`, `.menu`, `.modal` and `.toast` selectors; replace `--elevation-1/2/3` with the named steps. Every shadow, ring and gradient is a token; stylesheets only combine them with `var()`. Gradient stop and track tokens are hex colour tokens with light and dark values; composite shadow and gradient tokens also have a light and a dark value, and the existing hex-only check keeps applying to every colour token. Contrast tests add every gradient stop with the text drawn on it.
````

Added acceptance criteria (appended to Acceptance criteria):

````markdown
- UX: `tokens.css` defines `--elevation-raised`, `--elevation-lifted`, `--elevation-overlay`, `--elevation-modal`, `--elevation-edge` and `--backdrop` with the light and dark values in the UX elevation table.
- UX: each layer uses the step in the UX layer table: frame and tile raised at rest and lifted on hover, menus, tooltips, palette and toasts overlay, dialogs modal, sidebar the edge shadow over the canvas.
- UX: the gradient tokens equal the stops in the UX gradient table and appear only on the elements listed there; the tests check on-accent, on-danger, fg and muted at 4.5:1 on the stops they are drawn on.
- UX: a selected frame shows a flush tinted ring, a blurred glow and the tinted header; a keyboard-focused one shows the 2 px offset outline; a selected and focused frame shows both.
- UX: a selected segmented item and active tab show the selected gradient, weight 600 fg text and the 2 px bottom bar, with no full accent border.
- UX: secondary buttons have a shadow at rest, a stronger one on hover and an inset one when pressed; primary and destructive buttons have a coloured glow at rest; row-like buttons have no control shadow.
- UX: a danger menu item keeps its text at 4.5:1 or more at rest, hover and focus in both themes.
- UX: under `forced-colors` the selected frame, segment, tab and tree row remain distinguishable without any size or position change.
````

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | architect | user decision | Q13: light --color-error becomes #BE3627 (AA override of Alucard red #CB3A2A, which gives 4.14:1 on frame #ECE9DF); #BE3627 gives 4.61 on frame, 4.76 sidebar, 5.08 error-bg, 5.41 canvas, 5.61 surface (4.07 on hover #DEDCCF: error text is not shown on a hover fill). --color-danger-fill stays #CB3A2A (white 5.03:1) and --gradient-danger may keep #CB3A2A as its first stop — user: "Tak, akceptuję". |
| 2026-12-05 | architect | spec | Palette table row error/error-bg (light) and the light contrast line updated; read back: row shows #BE3627 † (red #CB3A2A), status todo. UX section not touched (Designer writes it). Prompt not affected (it points to the palette table). |

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | designer | user decision | Q12: Proposed UX section and its 8 UX criteria approved (approval relayed by the coordinator launch), together with the light error value #BE3627 — user: "Tak, akceptuję". |
| 2026-12-05 | designer | decision | D15: five elevation steps (flat, raised, lifted, overlay, modal) plus sidebar edge and per-theme backdrop; dark adds a top highlight and stronger shadows — hover needs a step between raised and overlay (R7, R12). Supersedes D7. |
| 2026-12-05 | designer | decision | D16: layer map: frames and tiles raised, lifted on hover; cards and open view bar raised; zoom toolbar lifted; menus, palette, toasts, panels overlay; dialogs modal; row-like surfaces flat — depth shows layers and state only. |
| 2026-12-05 | designer | decision | D17: selected frame is a flush tinted ring, blurred glow and tinted header; focus stays the crisp 2 px offset outline — selection and focus must differ. |
| 2026-12-05 | designer | decision | D18: selected segment and tab use the selected gradient, fg text at 600 and a 2 px bottom bar, no full accent border or accent text; tree and palette rows use selected fill plus left bar — accent text fails 4.5:1 on the dark selected fill. |
| 2026-12-05 | designer | decision | D19: eleven two-stop top-to-bottom gradient tokens limited to the places in R11; palette, toasts, popovers, tiles and cards stay flat; surface gradient darkens downward — contrast never drops below the table surface. |
| 2026-12-05 | designer | decision | D20: six button variants on the new palette: primary and destructive gradient with own-colour glow, secondary with control shadow, row-like buttons without it, no filter — clear main action and pressed state. Supersedes D5. |
| 2026-12-05 | designer | decision | D21: danger menu item hover and focus use --color-error-bg — red text on the neutral hover fill is below 4.5:1. |
| 2026-12-05 | designer | decision | D22: segmented and tab track is a recessed --color-track (light #DEDCCF, dark #191A21); fields stay flat — the selected item must stand out in dark. |
| 2026-12-05 | designer | decision | D23: grid tones stay as in the palette table; line grid 32 / 128 world px, 50% screenshot check by the Implementer — pinned values read as subtle. Supersedes D8 and D9. |
| 2026-12-05 | designer | decision | D24: distinctness checklist for the after screenshots and forced-colors marks for selection — the first round was nearly invisible; shadows and gradients drop under forced colours. |
| 2026-12-05 | designer | spec | UX/UI decisions overwritten with the approved proposed section and 8 UX criteria appended; read back: heading and criteria present, status todo. Previous UX text is in the rev 3 block above. Prompt unchanged (reuse pointers are in the section). |
| 2026-12-05 | architect | relates | Added 024-layout-alignment-and-visual-hierarchy to relates (the layout follow-up named in R1); read back. Status todo. |
| 2026-12-05 | architect | user approval | Audit item B8 added to 023 — user: "Tak, wprowadź" (answer to "Wprowadzić tę rekomendację (dopiski 024, B8 w 023, nowy spec 025)?"). |
| 2026-12-05 | architect | spec | B8 from the 2026-12-05 UI/UX audit: harness truecolor / 256-colour text passes through tile previews unchanged (SessionTile.tsx colourOf) and is nearly invisible in light. Added R14 (4.5:1 minimum terminal text contrast in previews and the open terminal, dim 3:1, palette colours included), one criterion, one architectural decision (xterm.js minimumContrastRatio; renderer-side adjustment for previews); R10 now allows that one rendering change. Prompt: new phase 4, terminal "what not to change" narrowed. Spec read back; status todo; UX section untouched. |
| 2026-12-05 | implementer | start | Reopened round started inline in the launch checkout (worktree and git disabled); status in progress; mode interactive. |
| 2026-12-05 | implementer | phase 1 | Dracula / Alucard palette, elevation, control-shadow and gradient stop tokens; theme.ts mirror; tokens.test.ts table and contrast pairs. Consultant pass 1: C1.1 must-fix (missing depth token test), fixed; C1.2 applied (--grid-layers); C1.3 skipped (spec gives equal icon sizes). Pass 2: continue. |
| 2026-12-05 | implementer | phase 2 | Depth, gradients, button, tab, segmented, selection and forced-colours looks; line grid with continuous period; scan tests for shadows and gradient places. Consultant pass 1: continue; should-fix C2.1 (repeated selector list), C2.2 (literal weight 600), C2.3 (unused icon tokens) skipped. Gradient images swap without transition; shadows and tone animate. |
| 2026-12-05 | implementer | phase 3 | Minimum terminal contrast: minimumContrastRatio 4.5 in the open terminal, adjusted foreground in tile previews, stored output and lost view. Consultant pass 1: continue; C3.1, C3.2 applied, C3.3 (hook wiring test) skipped. Limit: xterm.js halves the ratio for dim cells in the open terminal; previews keep dim at 3:1. |
| 2026-12-05 | implementer | screenshots | Before set: [canvas](023-screenshots/before/dark-canvas-tiles.png), [menu](023-screenshots/before/dark-menu-project.png), [dialog](023-screenshots/before/dark-dialog-new-project.png), [settings](023-screenshots/before/dark-settings-general.png); light files beside them. After set: [canvas 100%](023-screenshots/after/dark-canvas-100.png), [canvas 50%](023-screenshots/after/dark-canvas-50.png), [tiles](023-screenshots/after/light-canvas-tiles.png), [menu](023-screenshots/after/dark-menu-project.png), [dialog, primary button](023-screenshots/after/light-dialog-new-project.png), [tabs](023-screenshots/after/light-project-tabs.png), [settings](023-screenshots/after/dark-settings-general.png); both themes in the folder. Taken in an isolated copy of the app with a copy of the local data. |
| 2026-12-05 | implementer | checklist | Screens (sidebar, canvas, tiles, open view bar, dialogs, Settings, project details, palette): no element, text, accessible name or position changed; .tsx changes are style computation only (Canvas.tsx grid style, SessionTile.tsx and StoredOutputViewer.tsx preview colour). |
| 2026-12-05 | implementer | status | implemented. Launch checkout (git and worktree disabled). npm test and typecheck pass. Files: src/renderer/styles/{tokens,base,app,sessions,settings}.css, src/renderer/projects/{Canvas.tsx,canvasView.ts,StoredOutputViewer.tsx}, src/renderer/sessions/{SessionTile.tsx,previewContrast.ts,useTermRead.ts}, src/renderer/terminal/terminalTheme.ts, src/shared/theme.ts, tests/renderer/{tokens,canvasView,previewContrast,terminalTheme}.test.ts. CHANGELOG entry 0.3.0 still to be extended. |
| 2026-12-05 | implementer | consultant follow-up | On user request the skipped findings were addressed: C1.3 --icon-lg aliases --icon-md; C2.1 one no-shadow rule that sets the control shadow tokens to none; C2.2 all literal font weights replaced by --weight-* tokens, with a scan test; C2.3 --icon-md on icons, --icon-sm in compact buttons (--control-pad-lg stays defined and unused: required by the spec, no lg control today); C3.3 tests/renderer/useTermRead.dom.test.ts. Consultant phases 2 and 3 pass 2: continue; its comment suggestion in useTermRead.ts applied. Renderer tests 687 passed, typecheck clean. The after screenshots predate the 14 px compact icons. |
| 2026-12-05 | reviewer | status | in review (reopened round, review 1 started). |
| 2026-12-05 | reviewer | review | Reopened round, review 1: 8 open ❌. (1) R9 hover/pressed text below 4.5:1: button.needs-input (light 3.59 / 3.76), .cost-summary__unpriced button (light 3.87 / 4.05, dark 3.45 / 3.79), button.cost-set-price (light pressed 3.87, dark 4.00 / 3.45); base.css button:hover/:active override their fills. (2) Disabled text inputs keep the surface fill (base.css input:disabled loses on specificity); disabled outline uses border-strong, spec says border. (3) Fields with an error and no error outline: Field in SessionDialogs.tsx:51 and PriceDialog.tsx:138,154,174 set no aria-invalid. (4) Project tabs: radius 4 px and horizontal padding 16 px instead of 6 px and md 12 px (sessions.css .project-details__tabs button[role=tab]). (5) Menu item label sits at the top of the 32 px item, 0 px above and 12 px below (base.css .menu__item column, padding 0). (6) Hover removes the selection look: selected segment loses the selected gradient (base.css .segmented__item input:hover + span); selected tree row is painted over by button.tree-item hover (app.css). (7) Centred empty card and Overview cards are flat, UX layer table says raised (app.css .centred-card, sessions.css .project-overview__facts). (8) Textarea min-height 80 px border-box is about 3 lines, spec says 4 (base.css textarea). Typecheck clean; npm test 1446 passed. Non-blocking: CHANGELOG 0.3.0 023 line still says dot grid; open terminal dim text minimum is 2.25:1 (xterm.js halves the ratio); after screenshots predate 14 px compact icons; tab focus offset 1 px; gradients swap without transition. Status in progress. |
| 2026-12-05 | implementer | review fixes | Review 1 items fixed on user request. (1) needs-input keeps the need fill on hover/active; unpriced link and Set price use fg on hover/active; Set price rests on the surface fill (accent on the secondary fill also missed AA). (2) Disabled fields: neutral fill and border outline. (3) Field sets aria-invalid while it has an error. (4) Tabs: control radius, md padding, body type. (5) Menu item label centred; duplicate rule merged. (6) Checked segment excluded from hover; tree row button clear on hover/press. (7) Centred card and Overview facts raised. (8) Textarea min-height four lines. Consultant pass 1: C-R1.1 (state rules untested) fixed with tests/renderer/styleStates.test.ts, C-R1.2 applied; pass 2: continue; C-R1.3 applied, C-R1.4 (declaration tests do not prove cascade order) skipped, computed styles were measured in an isolated app copy in both themes. After screenshots retaken. |
| 2026-12-05 | implementer | status | implemented. npm test and typecheck pass. Files: src/renderer/styles/{base,app,sessions}.css, src/renderer/projects/dialogs.tsx, tests/renderer/{dialogField,styleStates}.test.ts, docs/feature-log/023-screenshots/after/. Not in the eight items and unchanged: tab focus offset 1 px, gradient swap without transition, 2.25:1 dim text minimum in the open terminal, CHANGELOG 023 line. |
| 2026-12-05 | implementer | user feedback | User decisions in the session: (a) selection must not use a partial border, the background is enough; (b) more zoom out. Applied: bars removed from selected tree row, palette row, Settings link, tab and segment; new --color-selected-row fill and tinted dark --gradient-selected stops so selection differs from hover; --color-selected-bar and --selection-row removed. Canvas ZOOM_MIN 50 -> 25 (the zoom menu limit was a literal 50, now the constant). Spec lines updated to these decisions (acceptance criteria and UX Selection and grid). npm test 1470 passed, typecheck clean, checked in an isolated app copy; after screenshots retaken, 25% added. No Consultant pass for this change. Status implemented. |
| 2026-12-05 | implementer | user feedback | Menu shortcuts wrapped under their labels (zoom menu, session menu): MenuItem gains `shortcut`, drawn muted at the end of the label line (Menu.tsx, ZoomControl.tsx, sessionMenu.ts, base.css); `detail` stays a second line (needs-input list). User accepted the 25% zoom floor and the selection without borders, and asked for no further whole-app screenshot review. |
| 2026-12-05 | implementer | user feedback | User decision: a workspace without usage shows nothing in the frame header cost slot instead of "—" (changes 015 D4 for that slot only; accessible description unchanged; the error dash stays; tiles, open view, details unchanged). CostValue gains blankWhenNone; tests/renderer/costValue.test.ts. |
| 2026-12-05 | implementer | user feedback | User decision: session tile footers without usage also show nothing instead of "—" (SessionTile.tsx, blankWhenNone). Open view, project details and the error dash unchanged. |
| 2026-12-05 | implementer | user feedback | User decision (behaviour change outside the 023 spec): after a resize the frame closes around its tiles. hugTiles (canvasLayout.ts): nearest whole columns, at most the tile count, height of the needed rows, undragged edges kept, rounds down next to a neighbour. Applied on pointer release and keyboard resize (Alt+Ctrl Left/Right change columns; Up/Down no longer add empty rows). Frame body padding 8 -> 16 px so all four edges equal the tile gap with unchanged frame sizes. Position and size dialog unchanged; existing frames change on their next resize. Tests: canvasLayout, canvasResizeHug.dom, styleStates; npm test 1480 passed before the last style test was added, typecheck clean, build OK. No Consultant pass; not seen in the running app. CHANGELOG still to be extended. |
| 2026-12-05 | implementer | user feedback | User decision: stored frames also close around their tiles at app start. hugLayout (canvasLayout.ts), ProjectStore.hugFrames, hugStoredFrames (projects/ipc.ts) called in main.ts before the project IPC is registered; live projects only, top-left corners kept (frames below move only if growth forces it), collapsed frames included. It rewrites saved geometry; idempotent. npm test 1482 passed, typecheck clean, build OK. No Consultant pass; not seen in the running app. |
| 2026-12-05 | implementer | user feedback | Project details, Archive tab: workspace group row misaligned. Heading margin removed, toggle text centred with md horizontal padding, row padded 8 px above and below (sessions.css). Test in styleStates.test.ts. |
| 2026-12-05 | implementer | user feedback | Select chevrons touched the field border. New ui/Select (native select in a wrapper that draws a CSS chevron, right edge at the md padding), used by all five selects; styles in base.css; this takes 024 requirement 10 early. Tests: select.test.ts, styleStates.test.ts; npm test 1485 passed, typecheck clean, build OK. |
| 2026-12-05 | architect | user approval | User asked to add every change made on their request in this round to the 023 spec and prompt; approval relayed verbatim by /_planit: "dopisz te wszystkie poprawki i zmiany do planu 023 ponieważ zrealizowaliśmy je teraz razem z podstawą 023". |
| 2026-12-05 | architect | spec | Spec updated from the implementer "user feedback" rows (834-841). Added R15 zoom 25-150% from the shared limit; R16 selection by fill only, no bar, differs from hover; R17 menu shortcuts on the label line; R18 blank cost slots in frame header and tile footer (changes 015 D4 for these two slots, error dash stays); R19 resize closes the frame around its tiles (pointer release; Alt+Ctrl Left/Right columns, Up/Down add no empty row); R20 stored frames closed around their tiles at app start (live projects, top-left kept, idempotent, rewrites saved geometry); R21 frame body padding = tile gap 16 px, frame sizes unchanged; R22 archive group row alignment; R23 shared ui/Select with CSS chevron. Amended for consistency: Abstract (names the user-requested changes), R1 (visual except R15-R23), R8 (adds 8 px at 25%), first criterion (except R15-R23), tests criterion (lists the changed pins), UX "Distinct from the first round" (selected tab by tinted fill, no bar). Added one criterion per new requirement, UX notes (menu item layout, Select, Canvas frames and cost slots, Archive group row) and four architectural decisions (same-round user changes, shared hug function used by renderer and main, opt-in blank cost slot, CSS select chevron and 024 overlap). Original text of every changed line is in the block below. Read back: R15 and R23 present, grid 8/16/32/48, status implemented (not reset: code is done and the Reviewer runs next on user request). |
| 2026-12-05 | architect | prompt | Prompt updated: Goal names R15-R23; Order phase 7 (user-requested changes, already implemented); reuse pointers Menu.tsx, CostValue.tsx, canvasLayout hugTiles/hugLayout with ProjectStore.hugFrames / hugStoredFrames / main.ts, ui/Select.tsx; "what not to change" amended: tsx structure except R15-R23, canvas limits except zoom floor and resize hug, frame size formulas kept, 015 dash kept outside the two canvas slots, main-process files limited to theme.ts and the start-up frame pass; do not edit 024. No new dependency. |
| 2026-12-05 | architect | relates | Overlap with 024-layout-alignment-and-visual-hierarchy (status todo, not edited): 023 R23 implements 024 requirement 10 and its select criteria (chevron 12 px from the border, CSS, native behaviour); 023 R22 covers part of 024's Archive group row (vertical centring, 8 px row padding, heading margin not leaking into the row). 024 still owns the rest of the Archive group row (chevron slot, h3 name, Restore placement, full-row hover fill). 024 should be revised when it is planned. |

## Original lines replaced on 2026-12-05 (user-requested changes added)

````markdown
Spec, Abstract (end):
The first round changed too little to be seen and left the app flat; the reopened round must be clearly visible at a glance and visually attractive. For software engineers who spend the day in the app.

Spec, R1:
1. Scope is visual only. The number and kind of UI elements, their texts, accessible names, roles, keyboard paths, menus and behaviour do not change. No element is added, removed, merged or moved to another place in the layout. Layout, alignment, spacing rhythm and heading hierarchy of the views are a separate task that follows this one.

Spec, R8 (part):
minor lines are 16, 32 and 48 px apart on screen at 50%, 100% and 150% zoom.

Spec, first acceptance criterion:
- Every action, control and text available before this task is still present, with the same accessible name, in the same place (checklist per screen by the Implementer, checked by the Reviewer).

Spec, tests criterion:
- Existing tests pass; tests are updated only where they pin values this task changes (the token table and the theme mirror), never weakened.

Spec, UX "Distinct from the first round" (part):
a selected tab with a purple bar.

Prompt, Goal (part):
and proves the result with before / after screenshots. No UI element is added, removed or moved; behaviour, texts and accessible names stay.

Prompt, Order 6:
6. After screenshots of the same views in both themes; link both sets from the log; per-screen checklist (elements, names, places unchanged).

Prompt, what not to change:
- Component structure, element count, texts, accessible names, roles, ARIA, keyboard paths, menus and the position of elements in `src/renderer/**/*.tsx` (style hooks such as class names may be added). Layout and alignment fixes belong to a later task.
- Canvas gestures, snap, collision, zoom limits and stored view in `src/renderer/projects/Canvas.tsx` and `src/shared/canvasLayout.ts`.
- Tile size and regions (240 × 152; 32 / 96 / 24) and frame header height used by layout code.
- Main-process files other than the `src/shared/theme.ts` mirror.
````

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | reviewer | status | in review (reopened round, review 2 started; scope includes R15-R23). |
| 2026-12-06 | reviewer | review | Reopened round, review 2 (R1-R23): no open ❌. npm test 1485 passed, typecheck clean; frame padding, archive group row, select chevron and menu shortcut line measured in a hidden Electron window on static markup; start-up frame hug checked on random layouts. Non-blocking: screenshots in 023-screenshots/after predate R18-R23 and were not compared in this round; open terminal dim text minimum about 2.25:1; tab focus offset 1 px; gradients swap without transition; R22 and R23 overlap 024. Q "Akceptujesz 023?" — user acceptance: "sprawdzałem w apce live, wszystko było ok". CHANGELOG 0.3.0 023 line rewritten to cover the reopened round and R15-R23 (project versioning rule: one entry per version). Status done; git and worktree disabled, no commit/PR. |
