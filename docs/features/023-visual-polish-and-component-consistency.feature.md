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
