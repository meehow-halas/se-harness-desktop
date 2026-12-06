---
id: 024-layout-alignment-and-visual-hierarchy
title: Layout, alignment and visual hierarchy
status: done
type: feature
depends: [023-visual-polish-and-component-consistency]
relates: [017-visual-redesign-and-theme-switch, 015-cost-presentation, 019-archive-and-restore-projects-and-workspaces]
tracker:
ui: true
---

# Layout, alignment and visual hierarchy

## Abstract

The views of the app pile data and text up with no order: headings, values and notes have the same weight, columns do not line up with their headers, action buttons float away from the row they act on, and the project title sits right next to the Back button. This task gives every view one layout system (spacing rhythm, alignment lines, heading levels, emphasis of the key value) so the eye finds what matters first. Elements may be moved and regrouped within their own view; functions, texts and accessible names stay. For software engineers who scan cost, archive and settings data during the day. It builds on the palette, depth and control system of 023.

## Requirements

1. Every element, text, accessible name, role, keyboard shortcut and behaviour available before this task is still present. No element is added or removed and no text is changed. An element may move or be regrouped only within its own view (page, panel, dialog or tile); it never moves to another view. Two style-level changes are allowed so that siblings match: a control may take the visual variant of its sibling controls (the sidebar's "Archived projects" link takes the row style of "Settings", audit A2), and a decorative `aria-hidden` text glyph may be replaced by the matching existing icon (the Archive group triangles become the tree chevron, audit A6). Visible labels and accessible names stay. T1, T3 and T4 (requirement 15) are further user-approved exceptions.
2. When elements move, the Tab order and the reading order (DOM order) follow the new visual order, top to bottom and left to right; focus after view open and after actions lands where it did before (same element).
3. One spacing rhythm for page layout, taken from the existing `--space-*` tokens: fixed gaps between page header, section heading, section body, and between related and unrelated groups (related closer than unrelated). No view uses ad hoc margins outside the scale.
4. Heading hierarchy: page title (h1), section heading (h2) and group heading (h3) each have their own type token, size and spacing, visibly different from each other and from body text. Heading margins do not leak into flex or grid rows (a heading inside a row has no outer margin).
5. Page header: the Back action sits in its own navigation line above the page title; the title has room around it and is the most prominent text of the page; page-level actions (for example the project menu) align with the title line. Archived projects has no Back line: its Back is in the sidebar (T1).
6. Key values stand out: in Costs the total cost is the prominent figure with its label, and the token breakdown is a secondary line under it; notes and the legend are secondary text grouped together, away from the summary; the table caption is grouped with the table; the Include archived filter sits at the right end of the Cost heading line (T2).
7. Tables (Costs breakdown, Archive sessions, Settings > Prices and any other data table):
   - header labels align with their column values (numbers right-aligned under right-aligned headers, text left under left); sortable headers keep their button and `aria-sort` but do not offset the label from the column;
   - all header cells share one style (weight, colour, size);
   - numeric columns use tabular numbers; an empty value (dash) aligns like a value of its column;
   - the table fits the panel at the default window size, or scrolls horizontally inside its own region with no clipped column;
   - every cell of a row sits on one baseline, including cells that hold a button (such as the session name in Archive).
8. Row actions (Restore, Delete permanently, Set price…, row menus) are vertically centred on the row or heading they act on and sit in one aligned column at the row end.
9. Archive: the section heading and the search and status fields sit on one line with a shared baseline (fields keep their labels); each workspace group shows its name, summary and deleted date once (the date is not repeated in every session row of an archived workspace, while the Date column keeps the value its row needs); the hover and focus fill of a group toggle covers the whole row width.
10. Select chevron: done in 023 (R23). Not in this task.
11. The same review and rules apply to every view, not only Costs and Archive: sidebar tree, canvas toolbar and zoom control, tiles and frame headers, open session bar, project details Overview, archived projects page, Settings (General, Harnesses, Prices, Notifications, Keyboard, Theme), dialogs, command palette, lost session view, history search, stored output viewer, banners and toasts.
12. The canvas grid, colours, depth and control sizes from 023 are not changed here.
13. The result is checked in the running app: the Implementer saves before / after screenshots of every view in requirement 11, in light and dark, under `docs/feature-log/024-screenshots/` and links them from the log; the Reviewer compares them against this spec.
14. Additional layout fixes from the full UI audit of 2026-12-05 (all views, both themes; ids are the audit's), each with a criterion below:
    - A1 tree row slots (status pill, count chip, "…") aligned with and without an unread dot;
    - A2 sidebar bottom links "Archived projects" and "Settings" in one row style;
    - A3 the header of a collapsed workspace frame pinned to the frame top with the expanded header's height (`--row-h`) (T5), without changing frame size or layout constants;
    - A4 the frame header status text uses the free header width before it truncates;
    - A5 Costs at the default 1000 x 640 window without wrapped cells;
    - A6 Archive group toggles use the tree chevron;
    - A7 empty states of pages start on the view's content edge;
    - A8 menu item labels vertically centred;
    - A9 dialog close button centred on the title line;
    - A10 command palette field text, group labels and row names on one left edge;
    - A11 narrow "Max child sessions" field;
    - A12 Settings > General shortcut chords match the shortcut list and sit in one right-aligned column;
    - A13 the Power status line is secondary text;
    - A14 "Send test notification" inside the notification settings card (same view, same DOM order);
    - A15 checkbox help text grouped with its own checkbox;
    - A16 equal card width in Settings > Prices;
    - A17 banners and toasts with one-line message and one action on one row;
    - A18 the price dialog fits 1000 x 640 without scrolling (two columns, Tab order left to right, top to bottom).
15. Fixes added from the user's in-app test of 024 (2026-12-06; ids T1-T6), each with a criterion below. Where an item deviates from an earlier requirement it says so; for that item it wins over the earlier text.
    - T1 Archived projects is Settings-style: while the page is open, the projects sidebar holds only a "Back to projects" row in the style of the Settings sidebar link (back icon), the project tree and the sidebar bottom links are hidden, and the page itself has no Back button. Deviation: requirement 1 (a control moves out of its view and its label changes; elements hidden while the page is open), requirement 5 and the page header pattern for archived projects (no Back line on this page). Project details keep the requirement 5 header.
    - T2 Filters at the right end of the heading line: in Archive the search and status fields end at the right edge of the panel on the heading line (requirement 9); in Costs "Include archived" sits at the right end of the "Cost" heading line. Deviation for Costs: requirement 6 ("the filter is grouped with the table").
    - T3 A toast action with a one-line label never wraps; the message takes the free width; the "Open Archived projects" action carries the archive icon (`aria-hidden`). Deviation: requirement 1 (an icon is added).
    - T4 The sidebar "Archived projects" link carries the archive icon, matching the gear of "Settings" (A2). Deviation: requirement 1 (an icon is added).
    - T5 Collapsed workspace frame: its header keeps the expanded header's height (`--row-h`, 40 px) and is pinned to the frame top, so it does not move on collapse or expand; the rest of the collapsed frame box is transparent; the frame box has no background, shadow or ring in its hover, selected and selected+hover states, and those states are drawn on the header. Frame size and `src/shared/canvasLayout.ts` constants unchanged. Deviation: A3 (header centred in the frame) and the phase 5 padding approach.
    - T6 Dropping a dragged or resized frame does not snap it back: the gesture preview stays at the final rect until the geometry save finishes (also on a refused or unchanged drop), then clears. Deviation: the architectural decision "no new component behaviour" (this is a behaviour fix in `Canvas.tsx`).

## Acceptance criteria

- A per-view checklist (by the Implementer, checked by the Reviewer) shows every element, text and accessible name from before, in the same view; Tab order follows the visual order in every changed view.
- In project details the Back button and the project title are on different lines; the title uses the page type token and is the largest text of the view.
- h1, h2 and h3 computed font sizes differ (h1 > h2 > h3 > body) and come from type tokens; a heading inside a flex or grid row has zero outer margin.
- In Costs the total cost value is the largest text of the section and the token breakdown is on its own secondary line; the legend and unpriced note are secondary text, grouped; the caption sits with the table and Include archived at the right end of the Cost heading line.
- In the Costs table every header label's edge lines up within 1 px with its column's values (right edge for numeric columns, left edge for text columns); Source has the same header style as the other headers; no column is clipped at a 1280 × 800 window, and a narrower window scrolls the table inside its region.
- In the Archive table every cell of a row has the same text baseline (within 1 px), the Cost dash aligns with the Cost header, and an archived workspace's session rows do not repeat the workspace deleted date.
- Each Restore / Delete permanently button is vertically centred (within 1 px) on its row or group heading, and these buttons share one right edge.
- The Archive heading and the two filter fields share one baseline line; a group toggle's hover fill spans the full row width.
- Page and section gaps in every view come from `--space-*` (or control) tokens; a style-sheet scan finds no literal margin, padding or gap value outside `tokens.css` other than 0 and 1 px.
- No change to grid, palette, depth or control size tokens from 023.
- Before / after screenshots of every view in requirement 11, light and dark, are saved under `docs/feature-log/024-screenshots/` and linked from the log.
- Existing tests pass; tests that pin layout values change only where this task changes them, never weakened.
- UX: `tokens.css` defines `--text-page` 24/32, `--text-metric` 20/28, `--text-title` 18/24 and `--text-group` 14/20 (weight 600); headings in views compute to 24, 18 and 14 px; dialog titles compute to 18 px.
- UX: in project details, Back is on the line above the title, its icon and the title share the left edge within 1 px, and the project menu is vertically centred on the title.
- UX: in Costs, "Total", the value and the token sentence are on three lines; no visible line starts with "·"; the notes group is closer to itself (4 px) than to the summary (16 px) and the table group (24 px).
- UX: in every data table the header cells compute to the same font and colour, numeric headers and values are right-aligned, and header and body labels differ by at most 1 px at the column edge (indented session rows excepted).
- UX: every Set price… button in the cost table is in the last cell of its row, vertically centred, with one shared right edge; cost values share one right edge whether or not their row has the button.
- UX: Archive tables of two expanded workspaces have the same column edges within 1 px; selecting a session does not move its name.
- UX: a session row deleted together with its workspace shows "deleted" without a visible date, and its accessible text still contains the date.
- UX: hovering or keyboard-focusing a group toggle fills the whole group row, including behind Restore.
- UX: in Settings > Prices the remove confirmation is a full-width row under its price, Cancel has focus, and column widths of the header do not change when it opens within 1 px.
- UX: at 1000 x 640 and 1280 x 800 no view scrolls horizontally as a whole; a wider table scrolls in its own region and no focus ring is clipped.
- UX: in every menu the label block of each item is vertically centred in the item within 1 px, for one-line and two-line items. (A8)
- UX: the frame header status text is truncated only when the header has no free width left; a 784 px wide frame shows "1 unread · 59 exited" in full. (A4)
- UX: at 1000 x 640 no Costs cell wraps (names and Source included); every body row has the same height as at 1280 x 800 and any overflow scrolls inside the table region. (A5)
- UX: in a banner or toast with a one-line message and one action, icon, text and action share one row; the icon is centred on the first text line within 1 px and the action is at the end. (A17)
- UX: in every dialog the close button is vertically centred on the title's first line within 1 px. (A9)
- UX: in the tree the status pills of all rows share one centre x within 1 px, with and without an unread dot; the same holds for count chips and "…" buttons. (A1)
- UX: "Archived projects" and "Settings" are rows of the same height and style (ghost, left-aligned); their first glyph (label or icon) shares one left edge within 1 px. (A2)
- UX: in a collapsed frame the header row is pinned to the frame top with the expanded header's top and `--row-h` height within 1 px at 100% zoom (T5); frame size and `src/shared/canvasLayout.ts` constants are unchanged. (A3)
- UX: empty states of Archived projects, Archive, Costs and Settings > Prices start on the view's content edge; only the centred card of the projects viewport stays centred. (A7)
- UX: all cards in Settings > Prices have the same left and right edges within 1 px. (A16)
- UX: "Send test notification" is inside the notification settings card, below the note; no card holds only that button. (A14)
- UX: at 1000 x 640 the price dialog shows all fields and both actions without scrolling in its default state; Tab order is left to right, top to bottom. (A18)
- UX: in the command palette the field text, group labels and row names share one left edge within 1 px. (A10)
- UX: the "Max child sessions" field is at most 120 px wide and starts on the label edge. (A11)
- UX: shortcut chords in Settings > General compute to the same font as chords in the keyboard shortcut list and right-align in one column. (A12)
- UX: the power status line is secondary text (muted) and separated from the help text by --space-3. (A13)
- UX: in checkbox lists the gap from a help text to the next checkbox is at least --space-3, and from a label to its own help at most --space-1. (A15)
- UX: archive group toggles show the same chevron icon and size as the project tree; the icon stays `aria-hidden`. (A6)
- UX: with Archived projects open, the projects sidebar shows only "Back to projects" (Settings sidebar link style, back icon); the tree and bottom links are not shown; the page has no Back button; activating "Back to projects" closes the page and restores the sidebar. (T1)
- UX: the Archive search and status fields and the Costs "Include archived" filter end at the panel's right content edge (within 1 px) on their heading's line. (T2)
- UX: the "Open Archived projects" toast action is on one line, shows the archive icon (`aria-hidden`) and keeps its accessible name; the message takes the remaining width. (T3)
- UX: the sidebar "Archived projects" link shows the archive icon before its label; label, count and accessible name unchanged. (T4)
- UX: collapsing or expanding a workspace frame does not move its header: same top (within 1 px) and 40 px (`--row-h`) height in both states; in hover, selected and selected+hover a collapsed frame shows no background, shadow or ring outside its header. Frame size and `src/shared/canvasLayout.ts` unchanged. (T5)
- After a drag or resize of a frame is released, the frame stays at its drop rect for the whole save and never shows its start rect; a refused or unchanged drop clears the preview after the save returns. (T6)

## Architectural decisions

- Plain CSS with the existing tokens; no layout library, CSS framework or new dependency. New tokens only for heading levels or layout gaps if the scale lacks them, each defined in `tokens.css`.
- Structure changes in `.tsx` are limited to moving or wrapping existing elements inside the same component (for example a header line for Back, a summary block in Costs, an actions column in Archive). No new component behaviour, state or data, except T6 (the canvas keeps its drop preview until the save returns); T1 moves the archive page's Back into the sidebar using the existing open state.
- The select chevron is done in 023 (CSS, `ui/Select.tsx`); this task does not change it.
- Runs after 023 (`depends`): it uses 023's palette, depth and control scale and must not reopen them.
- Scope comes from the user's review of the Costs and Archive screenshots and the defects confirmed in source and recorded in the 023 log (2026-12-05, user feedback row); the same rules are applied to every view.
- Requirement 15 (T1-T6) records fixes the user asked for during the in-app test of 024 (2026-12-06, log "user feedback" rows); the user added them to scope: "dodaj do zakresu wszystkie dodatkowe poprawki zrealizowane podczas testów 024". T1, T3 and T4 are the only element / glyph changes beyond A2 and A6; T6 is the only behaviour change (a toast action may name an optional icon; the canvas keeps its drop preview until the save returns).

## UX/UI decisions

Facts: default window 1000 x 640; headings share one 15 px style (`base.css`); Set price… sits after the value inside the Cost cell and pushes the number off the column edge.

**Type and headings**

| token | value | used on |
|---|---|---|
| `--text-page` (changed) | 600 24px/32px | h1, page title |
| `--text-metric` (new) | 600 20px/28px | key values: Cost total, Overview facts |
| `--text-title` (changed) | 600 18px/24px | h2, section heading |
| `--text-group` (new) | 600 14px/20px | h3, group heading |

- Body stays 13 px, caption 12 px. The same level looks the same everywhere, including the Settings sidebar h1, sidebar "Projects", history search and the shortcut list groups.
- A dialog title is the top heading of its dialog and uses `--text-title` whatever its level (h2 or the h3 of the harness dialogs); the h1 > h2 > h3 comparison applies to headings in views.
- Heading margin below is `--space-3`; a heading in a flex or grid row has no margin.

**Spacing rhythm and alignment**
- Page padding `--space-5`. Between sections or cards `--space-5`. Between groups inside a section `--space-4`. Heading to body `--space-3`. Related controls `--space-2`. Label to field, value to its secondary line `--space-1`. A 2 px gap, where kept, gets the token `--space-0`.
- One left content edge per view: title, tabs, headings, text and table borders start on it. Table cells and list rows have `--space-3` inline padding.
- Project details, archived projects, Settings > Prices and the lost view use a left-aligned content column of at most 960 px; other Settings pages keep 720 px; running text at most 80ch. Row actions stay close to their rows on wide windows.

**Page header (project details)**
- Line 1: Back, its icon on the content edge. `--space-2` below, line 2: title (one line, ellipsis) with the project menu at the right end of the column, centred on the title. `--space-4` to the tabs, `--space-5` from tabs to panel.

**Costs**
- h2, then the summary: "Total" as a muted caption label, the value below it in `--text-metric`, the token sentence on its own muted body line. The leading " · " stays in the text but is visually hidden.
- `--space-4` below: notes group (unpriced note, then legend; caption, muted, `--space-1` apart). "Settings > Prices" uses the link button variant on the note's baseline.
- `--space-5` below: table group (caption, table, Show more). Order of elements is unchanged.

**Data tables (Costs, Archive, Prices)**
- Header cells: caption size, weight 600, muted, one style; may wrap to two lines. A sort button fills its header cell and its padding equals the cell padding, so the label shares the values' edge; no extra offset on hover or focus.
- Text columns left, numeric columns (Input, Output, Cache, cache writes and read, Cost) right, tabular numbers, no wrapping; dash follows its column.
- All body cells use body size on one baseline; secondary values (date, source) differ by muted colour only.
- Costs: workspace rows and Total are weight 600; session rows are regular and indented `--space-4` (the header aligns with workspace names). Total row has a `--color-border-strong` top line.
- Set price… moves to the last cell of its row: Source text left, buttons at the right end, sharing one right edge, centred on the row (Q13).
- When too narrow, the table scrolls inside its region; the focus ring of the region and of controls at its edges is not clipped.

**Archive**
- Toolbar: h2 left, search and status at the right end; the heading shares the baseline of the field text; labels stay above fields. When narrow, both fields wrap together below the heading.
- Group row (023 R22 already did vertical centring, row padding and the heading margin leak; do not repeat): at least `--control-h-lg`: fixed 16 px chevron slot, name in h3 style, then "(archived workspace)", deleted date and summary as muted captions `--space-3` apart. Restore at the row end, centred. Hovering or keyboard-focusing the toggle fills the whole row; the focus ring stays on the toggle.
- Group row to its table `--space-1`; after an open table `--space-4`; between closed groups `--space-2`.
- All group tables use the same column widths, so columns line up between workspaces. Long names wrap.
- The session name button's label sits on the column edge and row baseline; its fill extends into the cell padding; the selected marker sits in the padding and does not shift the name.
- A session row whose deletion date and time, as displayed, equal its archived workspace's shows "deleted" only; the date stays as visually hidden text and in the existing tooltip. Any other row shows its label and date.

**Select**
- Done in 023 (R23, `src/renderer/ui/Select.tsx`); not part of this task. Chevron and padding stay as 023 left them.

**Other views**
- Overview: three facts with caption labels and `--text-metric` values on one line each; the cost sentence is a muted caption under its value.
- Archived projects: rows with a hairline; name in weight 600, date and counts on one muted line below; Restore and Delete permanently in two fixed columns at the row end, centred; the busy label does not move them; an error takes a full row below.
- Settings: h2, then a muted description, `--space-4`, cards `--space-5` apart. Help text under a checkbox starts on the label text edge. Harnesses: name, command and status form columns across rows, row menu at the end. Prices: "Needs a price" rows put Set price… at one right edge; "Your prices" follows the table rules, row menu in the last column; the remove confirmation moves to a full-width row under its price. Keyboard: label, shortcut and action columns. Notifications and Theme follow the same gaps.
- Sidebar: names align per tree level; count, status and "…" are aligned slots at the row end; header actions centred on "Projects"; the bottom links keep their place; while Archived projects is open the tree and bottom links are hidden and only "Back to projects" shows (T1).
- Canvas toolbar, zoom control, frame headers, tiles, open session bar: no size changes; name is weight 600, harness and status are muted captions on its baseline, cost right-aligned, actions at the end.
- Dialogs: field to field `--space-3`, help and error `--space-1` under their field, actions `--space-5` above the buttons; Cancel stays left.
- Command palette and shortcut list: more space above a group label (`--space-3`) than below (`--space-1`); shortcuts in one right-aligned column.
- Lost view, history search, stored output viewer: title or name first, its meta `--space-1` below, content `--space-3` to `--space-4` below.
- Banners and toasts: icon on the first text line; text takes the free width, actions at the end, centred.

**States, focus, accessibility**
- Loading, empty, error and success keep their elements and texts; skeletons and banners start on the content edge.
- DOM order equals visual order after every move; no CSS `order` or reversed flex direction. Targets stay at least 24 x 24 px; focus rings are never clipped.
