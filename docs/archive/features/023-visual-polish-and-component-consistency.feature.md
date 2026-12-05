---
id: 023-visual-polish-and-component-consistency
title: Visual polish and component consistency
status: done
type: feature
depends: []
relates: [017-visual-redesign-and-theme-switch, 020-canvas-and-sidebar-ux-fixes, 004-projects-and-workspaces, 024-layout-alignment-and-visual-hierarchy]
tracker:
ui: true
---

# Visual polish and component consistency

## Abstract

After 017 the app has tokens and a minimal layout, but it still looks dated: controls of the same kind differ in height, padding and type, and the canvas is a flat plane where panning the canvas and dragging a workspace frame look the same. This task raises the visual quality of both themes without adding or removing UI elements: one size and style system for every control, a subtle line grid on the canvas that moves and scales with the canvas, colours taken from the popular Dracula theme (Dracula Classic for dark, its official light variant Alucard Classic for light), and real depth: shadows, raised surfaces and a few restrained gradients where they help the user see layers, state and the primary action. The first round changed too little to be seen and left the app flat; the reopened round must be clearly visible at a glance and visually attractive. The same round also carries a small set of changes the user asked for while checking the result in the running app (requirements 15-23): a wider zoom-out range, selection by fill only, menu shortcuts on the label line, blank cost slots on the canvas, frames that close around their tiles on resize and at app start, frame padding equal to the tile gap, an aligned archive group row and one select chevron. For software engineers who spend the day in the app.

## Requirements

1. Scope is visual, except for the user-requested changes in requirements 15-23, which are the only behaviour, text and structure changes of this task. Apart from them, the number and kind of UI elements, their texts, accessible names, roles, keyboard paths, menus and behaviour do not change, and no element is added, removed, merged or moved to another place in the layout. Layout, alignment, spacing rhythm and heading hierarchy of the views are a separate task that follows this one (024); requirements 22 and 23 take two of its points early.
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
8. Canvas grid: the canvas background shows a subtle line grid in both themes. Minor lines run every 32 world px (4 × the frame snap step) and every 4th line (128 world px) is a major line in a stronger tone, so snapped frame edges lie on lines. The spacing scales smoothly with zoom, with no step that thins or switches the period: minor lines are 8, 16, 32 and 48 px apart on screen at 25%, 50%, 100% and 150% zoom. Every line is 1 screen px wide at every zoom. The grid is anchored to canvas coordinates: it moves with every canvas pan (drag, wheel, keyboard), scales around the same point as the frames, and stays still while a workspace frame is moved or resized. It stays behind frames and tiles and never competes with them. No setting or control is added for it.
9. Contrast stays WCAG AA in both themes (text 4.5:1, field outlines and focus ring 3:1). Where an official Dracula / Alucard value misses AA in the place it is used, the nearest shade of the same hue that passes is used instead (for example Dracula comment `#6272A4` as muted text). The grid is decorative and is not a contrast-bearing element.
10. The terminal palette follows the theme: dark uses the official Dracula ANSI colours, light the official Alucard ANSI colours, with terminal background, foreground, cursor and selection from the same palette. Terminal behaviour (fonts, preview layout, input) does not change, except the minimum contrast of requirement 14.
11. Gradients are allowed only where they add UI or UX value, and only in these places: primary and destructive buttons (to read as the main action and to show hover and pressed), the selected segmented item and active tab, frame headers (to separate the header from the frame body), the sidebar background, and dialog and menu surfaces (a faint top-to-bottom light). Each gradient is a token with a light and a dark value, has two stops from the palette or shades of one token, and is subtle (no visible banding, no hue jump). No gradient on the canvas, the grid, text, the terminal or tile previews, status badges, or field backgrounds.
12. Hover, pressed and selection changes of raised elements animate shadow and tone with `--motion`; under reduced motion they change without animation. No element moves position on hover (no translate lift that shifts layout or hit areas).
13. The result is checked in the running app, not only in tests: the Implementer saves before / after screenshots of the canvas with frames and tiles, the sidebar, an open menu, a dialog and Settings, in light and dark, under `docs/feature-log/023-screenshots/` and links them from the log; the Reviewer compares them against this spec.
14. Terminal text stays readable in both themes, also for colours the harness sends directly (truecolor and 256-colour), which bypass the palette: in tile previews and in the open terminal, a foreground colour with less than 4.5:1 against the background it is drawn on is shown with adjusted lightness (same hue) until it reaches 4.5:1 for the current theme. Colours that already pass are shown unchanged. This applies to ANSI palette colours too (for example Alucard black, which equals the light background). Dim text keeps its dim look but stays at least 3:1.
15. Zoom range: the canvas zooms from 25% to 150% (the floor was 50%). Zoom out in the zoom menu, the shortcut and the wheel all stop at the same floor, taken from the shared zoom limit, not a literal.
16. Selection by fill only: the selected project tree row, the active command palette row, the current Settings link, the active tab and the selected segmented item are marked by their background alone. No full or partial accent border or bar on any side. The selected-row fill differs from the hover fill in both themes, and hovering a selected item keeps its selected look.
17. Menu shortcuts: a menu item that has a keyboard shortcut (zoom menu, session menu) shows the shortcut muted at the end of the label line, not wrapped under the label. A second detail line stays where a menu uses one today (needs-input list).
18. Blank cost slots on the canvas: a workspace frame header and a session tile footer whose workspace or session has no usage show nothing in the cost slot instead of "—". The error dash stays; the accessible description of the slot is unchanged. The open session view, project details and Costs keep "—". This changes 015 D4 for these two slots only.
19. A resized frame closes around its tiles, by pointer and by keyboard. After a pointer resize is released, the frame takes the nearest whole number of tile columns (at least 1, at most its tile count) and the height of the rows those tiles need; the edges that were not dragged stay; when rounding up would reach a neighbour frame, it rounds down instead. Keyboard resize (Alt+Ctrl Left / Right) changes the column count by one within the same limits and the height always follows the tiles; Up / Down no longer add empty rows. The position and size dialog is unchanged.
20. Stored frames close around their tiles at app start, before the project views receive their data: for every live (not archived) project, each frame takes the size requirement 19 gives with its top-left corner kept; a frame below moves only when growth of a frame above forces it; collapsed frames are closed around their tiles too (their stored expanded size), while on the canvas they take only the room of their header. This rewrites the saved frame geometry; running it again changes nothing.
21. Frame body padding: the space between a frame's edges and its tiles is the tile gap (16 px) on all four sides. Tile size and the frame size formulas are unchanged.
22. Archive group row (project details, Archive tab): the workspace group toggle row is vertically aligned. The heading inside it has no margin, the toggle text is vertically centred with md horizontal padding, and the row has 8 px above and below.
23. One select look: every select field in the app uses one shared select component, a native select in a wrapper that draws one CSS chevron in a token colour. The chevron's right edge sits at the md control padding from the field's right border and never touches the border; disabled selects show it in the disabled look. Native select keyboard behaviour and accessible name stay.

## Acceptance criteria

- Every action, control and text available before this task is still present, with the same accessible name, in the same place, except the changes of requirements 15-23 (checklist per screen by the Implementer, checked by the Reviewer).
- Renderer style sheets outside the token file contain no literal font size and no literal control height; controls get them from tokens (a test scans the style sheets).
- In each screen, two buttons of the same variant and size have the same computed height, padding, radius and font; same for text fields, selects and search fields.
- Button hover, pressed, focus-visible and disabled states are visible and distinct in both themes; focus stays a 2 px ring distinct from selection.
- No colour literal exists in renderer styles outside the token file; every token has a light and a dark value; the contrast tests pass with the new values.
- The token values equal the palette table in Architectural decisions; `tests/renderer/tokens.test.ts` pins that table.
- The dark theme uses Dracula background `#282A36`, foreground `#F8F8F2`, selection `#44475A` and purple accent `#BD93F9`; the light theme uses Alucard background `#FFFBEB`, foreground `#1F1F1F`, selection `#CFCFDE` and purple accent `#644AC9`.
- In a tile preview in the light theme, harness text in a truecolor or 256-colour foreground that is near the background (for example #F8F8F2 or #FFFBEB on #FFFBEB) computes to at least 4.5:1 against its background; a colour that already passes is unchanged; same in the dark theme (for example #21222C on #282A36). The open terminal applies the same 4.5:1 minimum (xterm.js `minimumContrastRatio`). Dim preview text is at least 3:1.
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
- The canvas zooms from 25% to 150% (user decision 2026-12-05; the floor was 50%). At 25%, 50%, 100% and 150% zoom minor grid lines are 8, 16, 32 and 48 px apart on screen and major lines 32, 64, 128 and 192 px apart; no zoom level switches the period.
- No new control, setting or menu item exists for the grid.
- The grid sits behind frames and tiles and is not visible through them.
- At 25% zoom the zoom menu's Zoom out item is disabled and the zoom shortcut and wheel do not go lower; at 150% Zoom in is disabled.
- The selected tree row, active palette row, current Settings link, active tab and selected segmented item have no accent border or bar on any side; their fill differs from the hover fill in both themes and stays while hovered.
- In the zoom menu and the session menu each shortcut is on the same line as its label, muted, at the end of the line; the needs-input list keeps its second detail line.
- A frame header cost slot and a session tile footer cost slot with no usage render no text; with a cost error they show the dash; the open session view, project details and Costs still show "—" for no usage; the slot's accessible description is unchanged.
- After a pointer resize is released, the frame width is a whole number of columns between 1 and its tile count, nearest to the released width (rounded down when rounding up would overlap a neighbour), its height is the height of the rows those tiles need, and the undragged edges are where they were; no empty tile column or row is left.
- Alt+Ctrl Left / Right changes the column count by one, stops at 1 and at the tile count, and the height follows the tiles; Alt+Ctrl Up / Down adds no empty row.
- At app start every stored frame of a live project has the size requirement 19 gives, with its top-left corner kept unless a frame above grew into it; starting the app a second time changes no stored frame.
- The padding between a frame's edges and its tiles is 16 px (the tile gap) on all four sides, and frame sizes for a given column and row count are unchanged.
- In project details, Archive tab, the workspace group toggle text is vertically centred in its row, the row has 8 px above and below, and the heading in it adds no margin.
- Every select in the app is the shared select component; its chevron's right edge is the md control padding from the field's right border and does not touch it, in both themes; Arrow keys and type-ahead still work.
- Existing tests pass; tests are updated only where they pin values or behaviour this task changes (the token table, the theme mirror, zoom floor, cost dash in the two canvas slots, frame resize and frame padding), never weakened.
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
- UX: `tokens.css` defines `--elevation-raised`, `--elevation-lifted`, `--elevation-overlay`, `--elevation-modal`, `--elevation-edge` and `--backdrop` with the light and dark values in the UX elevation table.
- UX: each layer uses the step in the UX layer table: frame and tile raised at rest and lifted on hover, menus, tooltips, palette and toasts overlay, dialogs modal, sidebar the edge shadow over the canvas.
- UX: the gradient tokens equal the stops in the UX gradient table and appear only on the elements listed there; the tests check on-accent, on-danger, fg and muted at 4.5:1 on the stops they are drawn on.
- UX: a selected frame shows a flush tinted ring, a blurred glow and the tinted header; a keyboard-focused one shows the 2 px offset outline; a selected and focused frame shows both.
- UX: a selected segmented item and active tab show the selected gradient, raised shadow and weight 600 fg text, with no accent border or bar on any side.
- UX: secondary buttons have a shadow at rest, a stronger one on hover and an inset one when pressed; primary and destructive buttons have a coloured glow at rest; row-like buttons have no control shadow.
- UX: a danger menu item keeps its text at 4.5:1 or more at rest, hover and focus in both themes.
- UX: under `forced-colors` the selected frame, segment, tab and tree row remain distinguishable without any size or position change.

## Architectural decisions

- Stays on plain CSS custom properties in the existing token file; no UI library, CSS framework, theme package or bundled font (no new dependency). The Dracula / Alucard values are copied as token literals. UI font stays system-ui, mono stays the current stack.
- Dracula is a colour palette only: token names, the size, type, radius, spacing and grid system, and the light / dark / system switch from 017 stay. No theme picker or third theme is added.
- Depth and gradients are CSS only (`box-shadow`, `linear-gradient` from tokens); no images, filters or blur effects (`backdrop-filter` is not used: it costs per frame on a large canvas). This relaxes the first-round limits "no gradients on surfaces" and "frame has no shadow at rest" on the user's request; the places for gradients are fixed by requirement 11.
- Source of the values: the official Dracula spec (https://draculatheme.com/spec), Dracula Classic and Alucard Classic. Official values are used where one exists; in-between surface steps and hover / pressed steps are shades between official values; AA overrides are the nearest passing shade of the same hue (requirement 9).
- `tests/renderer/tokens.test.ts` pins the palette table below; its contrast, light/dark parity and no-literal checks stay, and the contrast pairs listed in the UX criteria are checked.
- Supersedes the 017 colour token table, the 006 terminal palette values and the first-round 023 palette; 017 behaviour, layout, texts and step targets stay.
- Minimum terminal contrast (requirement 14): the open terminal uses xterm.js's built-in `minimumContrastRatio`; tile previews adjust the resolved colour in the renderer against the theme's resolved `--term-bg` (or the span's own background). No new dependency; no change to the stored output or to what the harness receives.
- User-requested changes (requirements 15-23) were made in the same round on the user's request and are part of this task's contract; they were not in the round's first plan. They add no dependency.
- Closing a frame around its tiles is one shared layout function in `src/shared/canvasLayout.ts`, used by the renderer on resize and by the main process at app start, so both give the same size. The start-up pass runs in the main process before the project IPC is registered, rewrites stored geometry once and is idempotent (user decision: existing frames are corrected without a resize).
- Blank cost slots are an opt-in of the existing cost value component, used only by the frame header and tile footer, so the 015 dash stays everywhere else.
- The select chevron is CSS on a wrapper around the native select (no image, no custom listbox), so native behaviour and accessibility stay. This and the archive group row overlap 024 (its requirement 10 and Archive group row); this task does not edit 024; when 024 runs, these two points are already met.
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
| error / error-bg | #BE3627 † (red #CB3A2A) / #FFF1EB | #FF7A7A † (red #FF5555) / #3D2730 |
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

Computed contrast (Architect, approximate): dark fg 11.1-16.3 on canvas, sidebar, frame, surface; muted at least 4.7 on every surface, hover, hover-strong and selected; accent 4.9 on surface, 5.9 on frame; on-accent at least 6.5 on accent states; error 4.7 on surface, 5.4 on error-bg; border-strong 3.3 on surface. Light fg at least 10.2 everywhere; muted at least 4.5 on every surface including hover-strong; accent 5.1-6.2 on surfaces; white on accent states at least 6.2; error (#BE3627) 4.6 on frame, 4.8 on sidebar, 5.1 on error-bg, 5.4 on canvas, 5.6 on surface; on-danger 5.0 on danger-fill (#CB3A2A kept as the official fill); border-strong 3.4 on frame.

## UX/UI decisions

Facts: control heights before 023 were 24, 28, 30, 32, 40, 44 px; `--control-h` was 32 px; zoom is 25-150% (`ZOOM_MIN`/`ZOOM_MAX`); `SNAP` is 8 px.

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
- Selected segmented item and active tab: selected gradient, raised shadow, fg text at weight 600. The background alone marks the selection: no full or partial accent border or bar (user decision 2026-12-05). Accent-coloured tab text is dropped.
- Selected tree row, active palette row and current Settings link: `--color-selected-row` fill (light `#DCD3F4`, dark `#4F4677`), tinted so it differs from hover; no accent bar, no gradient (user decision 2026-12-05).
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
| `--gradient-selected` | selected segment, active tab | #FFFFFF → #E9E5F9 | #5C5189 → #4F4677 |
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
- Menu item layout: label vertically centred in the md item; a shortcut sits on the label line, muted, pushed to the end; a detail stays a second muted line.

**Form fields (text, search, select, textarea, checkbox, radio, segmented)**
- One look: `--color-surface` fill, 1 px `--color-border-strong` outline, 6 px radius, md height; textarea has the same padding and a min-height of 4 lines. No shadow, no gradient.
- Hover: outline mixes to fg at 60%. Focus: 2 px accent ring and accent outline. Disabled: `--color-neutral-bg` fill, border outline, opacity .6. Error: 1 px `--color-error` outline plus the existing error text; no icon added; focus on an error field keeps the accent ring.
- Select: native select with no native arrow inside a `.select` wrapper (`src/renderer/ui/Select.tsx`) that draws one CSS chevron in `--color-muted`, pointer events off, vertically centred, right edge `--control-pad-md` from the border; the field's right padding leaves room so long values do not run under it; a disabled select dims the chevron (opacity .6, as the field).
- Checkbox and radio are 16 px with `accent-color: var(--color-accent)` and a 3:1 outline when unchecked.
- Segmented control and tabs: recessed track `--color-track` (light #DEDCCF, dark #191A21) with `--shadow-pressed`; unselected items muted, hover fg on `--color-hover-strong`; selected as under Selection; md height.

**Canvas grid**
- Line grid as a CSS background on `.canvas-viewport` (`app.css`), behind `.canvas-world`. No DOM nodes, no pointer events.
- Minor lines every 32 world px (4 x `SNAP`) in `--color-grid`; major lines every 128 world px in `--color-grid-major`, tones as in the palette table (about 1.1-1.2:1 and 1.3:1 on the canvas). Both are 1 px on screen at every zoom. Seen, not read: decorative, no contrast threshold.
- Spacing = world step x zoom, continuous over the whole zoom range: minor 8 / 16 / 32 / 48 px and major 32 / 64 / 128 / 192 px at 25 / 50 / 100 / 150%. No period switch.
- `background-position` equals the pan offset and `background-size` the period x zoom, from the same view state as the frames. Frame move and resize do not touch it.
- Frames and tiles are opaque. Hidden under `forced-colors`. No setting, menu item or control is added for it. The Implementer checks the 50% screenshot; the minor lines must read as a grid, not as a texture.

**Canvas frames and cost slots**
- Frame body padding is `GAP` (16 px) on all four sides, so the tile grid has the same gap at the frame edge as between tiles. A resized frame snaps to whole tile columns and needed rows on pointer release, leaving no empty column or row.
- Frame header and tile footer cost slots keep their width and place when blank; only the "—" text is dropped for no usage.

**Archive group row (project details, Archive tab).** Toggle row with 8 px (`--space-2`) above and below; the heading inside has no margin; the toggle label is vertically centred with md horizontal padding.

**Motion.** Tone, shadow and gradient stops change over `--motion` (120 ms; 0 under reduced motion). No transform on hover. The grid has no transition on pan, zoom or frame drag.

**Distinct from the first round.** At 100% zoom, in both themes, the after screenshots must show without zooming in: cream or Dracula blue-grey surfaces; a purple gradient primary button with a glow; frames with a header band and a cast shadow; tiles raised above their frame; a purple glow on the selected frame; a sidebar with a purple-tinted top and a shadow on the canvas; a dialog and a menu visibly floating; a selected tab marked by its tinted gradient fill (no bar, user decision 2026-12-05). If one of these is not noticeable beside the before shot, the round is not done; values are changed in the tokens and in this section, not locally.

**Reuse.** Extend the existing `button`, `.compact`, `.icon-button`, `.ghost`, `.link`, field, `.segmented`, `.menu`, `.modal` and `.toast` selectors; replace `--elevation-1/2/3` with the named steps. Every shadow, ring and gradient is a token; stylesheets only combine them with `var()`. Gradient stop and track tokens are hex colour tokens with light and dark values; composite shadow and gradient tokens also have a light and a dark value, and the existing hex-only check keeps applying to every colour token. Contrast tests add every gradient stop with the text drawn on it.
