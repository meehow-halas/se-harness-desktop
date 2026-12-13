---
id: 056-bug-archive-actions-column-aligned
title: "Archive: align the Actions column and the workspace-row buttons across all groups"
status: done
type: bug
depends: []
relates: []
tracker:
ui: true
---

# Archive: align the Actions column and the workspace-row buttons across all groups

## Abstract

In Project details > Archive, each workspace group has its own header row and its own `<table>` with auto layout. The Actions column lands at a different x position in each table. The Restore and Delete buttons on the header row of an archived workspace sit at yet another position. The fix puts the Actions column of every table and those header buttons on one shared x range, for users scanning the archive.

**New (tab screens redesign, design `docs/designs/project-details-tabs.design.md`):** the same pass also makes the three Project details tabs (Overview, Costs, Archive) consistent: square tab corners, one gap under the tab divider, one shared panel heading, an Archive filter row, the shared empty state, workspace groups as bordered cards and a single page scroll. The Actions-column alignment above is kept as is.

## Requirements

- Steps to reproduce: open Project details > Archive with at least two groups, one an archived workspace with archived sessions (for example "Chores" and "test (archived workspace)").
- Expected: all Actions columns and the archived-workspace header buttons line up on the same x position.
- Actual: the positions differ per table, and the header buttons do not line up with the Actions column.
- Environment: unknown.
- Approach:
  - Fixed table layout on `.archive-table` (`table-layout: fixed`, `width: 100%`).
  - A fixed-width Actions column class, passed via the `Column` `className` at `src/renderer/projects/ProjectDetailsView.tsx:457`.
  - One shared width token (CSS custom property) used by both the Actions column and the header-button area.
  - The group-row button area (`.archive-group-row`, `ProjectDetailsView.tsx:384-433`) gets the same fixed width and the same right inset as the table cell padding (`--space-2`); the buttons are right-aligned inside the Actions column's x range (Q1).
  - The other columns share the remaining width. Long session names truncate with an ellipsis and keep their full text available.
  - The width fits Restore and Delete side by side.
- Scope (bug part): only the archive tables and archived-workspace header rows. Do not change `src/renderer/ui/Table.tsx`, the shared `.data-table` styles (`src/renderer/styles/controls.css`), the cost table or other DataTable users. The tab screens redesign below widens the scope only as listed there.
- Unchanged: labels, `aria-label`s, `title`s, keyboard order, and the heading toggle's hover/focus fill of the whole group row.

### NEW: Tab screens redesign (from the design file)

Problems seen: (1) tabs have rounded top corners, and the focus ring plus the accent bar read as broken; (2) "No sessions in this workspace." is a bare muted `<p class="archive-panel__empty">` (`ProjectDetailsView.tsx:446,462`) and the two page-level empties (`:331-343`) are raw markup without the icon, unlike `ui/EmptyState`; (3) no space under the divider (`.project-details__strip` margin, `sessions.css:1161`, is on the whole `Tabs` root); (4) group header row and table do not share edges and groups are not separated.

Requirements:

- **Tabs (D1, D10):** `.tabs__tab` (`controls.css:109-123`) gets `border-radius: 0`; delete the `.project-details__tabs [role='tab']` override (`sessions.css:1165-1177`) and the strip margin. The session side pane tabs (`shells/SidePane.tsx:81`) get the same square corners (settled, Q2).
- **Gap under the divider (D2):** `--space-4` as `padding-top` of `.tabs__panel` inside the project-details strip, passed through `TabPanelBox` `className` (`ui/Tabs.tsx:67`) on all three panels; `rootClassName` (`ui/Tabs.tsx:48`) carries only the root class. Panels add no top margin of their own. Between blocks in a panel `--space-3`; between group cards `--space-3`.
- **Panel head (D3, D11):** `.details-panel__head`: `h2` left, optional controls right, `--space-3` below; replaces `.cost-heading-row` (`sessions.css:662-672`) and the h2 rule `.archive-toolbar h2` (`:975`). Overview gets a visible `h2` "Overview" above the fact cards; Costs keeps the "Include archived" checkbox at the right end; **CHANGED (Q3): the Archive head carries the filters at its right end** (was: no controls).
- **Archive filter row (D4):** ~~below the head~~ **CHANGED (Q3, user decision): on the same line as the "Archive" heading, right-aligned** (`.details-panel__head` + `.archive-toolbar`, `margin-left: auto`). `role="search"` stays: search field and Status select, `align-items: flex-end`, share the heading's last baseline, wrap on narrow width. This reverses D4 of `docs/designs/project-details-tabs.design.md` (filters below the heading); the design file is read-only for the Architect and was not edited, so this spec is the source for this block.
- **Empty states (D5, D8):** use `ui/EmptyState` for every empty message of these panels: nothing archived (icon `archive`, "Nothing archived yet. Archived sessions and workspaces appear here with their output."), filter matches nothing (icon `search`, "No sessions match the filter.", action Clear filter), workspace without sessions (icon `info`, "No sessions in this workspace."). The duplicate `matching.length === 0` / DataTable `emptyState` copies collapse into one. New strings go to `src/renderer/projects/strings.ts`.
- **Group card (D6, D9):** `.archive-section` becomes a bordered card (`1px solid --color-border`, `--radius-card`, `overflow: clip`); header row `--color-frame`, `min-height: calc(var(--control-h-md) + var(--space-1))`, `padding-inline-end: var(--space-2)`, toggle `padding-inline-start` `--space-2` (was `--control-pad-md`, `sessions.css:1018`), so the chevron, the "Session" column text and the empty-state icon share one x. The per-group restore `Banner` sits inside the card under the header. 056's width token and right inset for Restore/Delete stay.
- **Single scroll (D9, Q1):** remove `max-height` and `overflow: auto` from `.project-details__list-scroll` (`sessions.css:800-803`); the page scroll is the only one and the sticky `th` sticks to it (hence `overflow: clip`, not `hidden`, on the card).
- **NEW (round 2, user: "zaktualizuj plan 056 o wszystkie dodatkowe zmiany i poprawki"), implemented and checked in the running app:**
  - **Group header hover (Q4):** `.archive-group-row:hover` (`sessions.css:1062`) fills the whole header band (name toggle, Restore/Delete area, and up to the card border) with `--color-hover`. The name toggle and the header Restore button have no own global button hover fill (`base.css` `button:hover`): `.archive-group__toggle:hover` (`:1045`) and `.archive-group-row .archive-restore:not(.destructive):hover` (`:1056`) are transparent. The red Delete keeps its own hover. This replaces the earlier "hover fill on the toggle" line (D6 / Group header).
  - **Card border (Q5):** the border stays on `.archive-section` (`:1075`). An attempt to move the border onto the header and table was reverted: the empty-state card lost its border.
  - **Simpler header markup (Q6):** the wrapper `div.archive-group-row__actions` and its CSS are removed. Restore/Delete are direct children of `.archive-group-row` (`ProjectDetailsView.tsx:392+`); spacing is the row `gap`; `.archive-group-row > button.archive-restore` has `margin-left: 0` (`sessions.css:1051`) so the x positions equal the Actions-column buttons below. `h3.archive-group` and `button.archive-group__toggle` stay. The 056 width token and right inset (`padding: 0 var(--space-2) 0 0`, `:919`) stay.
  - **Workspace empty state (Q7):** "No sessions in this workspace." renders icon and text on one row (`.archive-panel .empty-state--start`, `:929`).
  - **Overview spacing (Q8):** `.project-overview__facts` margin-bottom is `--space-4`, so "Session limit" starts `--space-4` below the fact cards (`:1204`).
- Verify (not assume) that the Restore/Delete tooltips and the confirm dialog are portaled and not clipped by the card; a clipped tooltip is a defect to fix in the card, not by removing the clip.
- Tokens only, no new colours or sizes (D7). Out of scope: behaviour, data, existing copy, 056 column widths (kept), Costs table internals, the stored output dialog.
- Scope widening vs the bug part: this part may change `.tabs__tab` in `controls.css`, `ui/Tabs.tsx` usage and `EmptyState` use; the `.data-table` styles, `ui/Table.tsx`, the cost table and other DataTable users stay untouched.

## Acceptance criteria

- With two or more groups, the Actions column has the same left edge and width in every archive table, whatever the other columns contain.
- On an archived-workspace header row, the Restore and Delete workspace buttons fall inside the same x range as the Actions column below them, with the same right inset.
- A header row without buttons (non-archived workspace) does not shift the table or other rows.
- Rows without actions keep the same column position.
- The cost table and other DataTable users are unchanged.
- Keyboard order and accessible names are unchanged.
- Long names do not push the Actions column out of place.
- Checked by comparing bounding boxes of the Actions headers, cells and header buttons across groups (not by asserting class, token or `table-layout` names).
- UX: in every archive table the Actions column has the same left edge and width, whatever the cell contents.
- UX: on an archived-workspace header row, the Restore and Delete icons' right edge equals the right edge of the Actions cell content below, in every group (same right inset, `--space-2`).
- UX: the "Actions" header text and the buttons in the cells are right-aligned to that same right edge, also for a row with one button (Delete only).
- UX: a header row without buttons leaves the table columns at the same x positions as in other groups.
- UX: a session name longer than its column is cut with an ellipsis (on `.archive-name`), and the full name is that element's `title`; the row button keeps its date `title` unchanged.
- UX: Harness, Status, Date and Cost cells never wrap; text longer than its column is cut with an ellipsis; at a narrow window the Session column shrinks first and the Actions column keeps its width.
- UX: a per-session restore error shows inside the Actions cell on its own line below the buttons, right-aligned, wrapping within the cell width; the buttons keep their x position and the Actions column width is unchanged.
- UX: the Restore and Delete workspace buttons keep their `aria-label`s, tooltips, tab order and red destructive variant, and Delete still opens the confirm dialog.
- UX: while a restore is busy, the buttons stay at the same position and size.
- UX: the keyboard focus ring of a row button and of an Actions button is fully visible (not clipped by the cell).
- UX: verified by comparing bounding boxes of the Actions headers, cells and header buttons across groups, not by checking class or CSS names.

NEW (tab screens redesign):

- UX: tabs of Project details and of the session side pane have square top corners; the selected tab shows a 2px accent bar along its bottom edge and a keyboard-focused tab a full rectangular 2px ring (no side-only outline).
- UX: no `border-radius` override for `[role='tab']` remains in `sessions.css`; Project details uses the shared tab look unchanged.
- UX: in every tab the first content (panel heading) starts `--space-4` (16px) below the tab divider, measurably the same on Overview, Costs and Archive.
- UX: each panel begins with an `h2` panel head; Overview's is found by role heading level 2 with name "Overview" above the fact cards; Costs shows "Include archived" at the right end of that row.
- UX: **CHANGED (Q3)** in Archive the search field and the Status select sit on the same line as the "Archive" heading, right-aligned, on one baseline with it, and wrap without overlapping at 640px width (was: one row below the heading).
- UX: **NEW (Q4)** hovering anywhere on an archived-workspace header row (name, summary, empty space, Restore/Delete area) shows one uniform `--color-hover` fill over the whole band, without a second fill on the toggle or on Restore; Delete keeps its red hover.
- UX: **NEW (Q6)** the header Restore/Delete buttons have the same x positions as the Actions-column buttons of the table below, with no wrapper element between them and the row.
- UX: **NEW (Q7)** in a workspace card the empty-state icon and "No sessions in this workspace." are on one row.
- UX: **NEW (Q8)** "Session limit" starts `--space-4` (16px) below the Overview fact cards.
- UX: "No sessions in this workspace.", "Nothing archived yet...", and "No sessions match the filter." each render the shared empty state with an icon; Clear filter appears only for the filter case.
- UX: each workspace group is a bordered card; the chevron, the workspace name and the "Session" column text share the same left x (`--space-2` inset from the card's inner edge), and the Restore/Delete buttons of an archived workspace end at the same x as the Actions column buttons (056 criteria kept).
- UX: between two group cards there is `--space-3` (12px); collapsed groups show only the header row inside the card.
- UX: the Archive page has a single scrollbar and the table header stays sticky at the top while a group's rows scroll under it; no `max-height` remains on `.project-details__list-scroll`.
- UX: loading shows skeleton rows in Archive and `…` in the Overview counts; an Archive load error shows the error banner with Retry; Costs states are unchanged.
- UX: every interactive element keeps an accessible name, a visible focus ring and a target of at least 24x24 px; Delete keeps the destructive variant, tooltip and confirmation; Restore/Delete tooltips and the confirm dialog are not clipped by the card.

## Architectural decisions

- The header row stays outside the table, so each group keeps its own table, header and pagination.
- Alignment comes from one shared width token plus a matching right inset, not from merging tables or measuring in JS.
- Fixed layout, because auto layout makes columns drift per table.
- NEW: The redesign is decided in `docs/designs/project-details-tabs.design.md` (D1-D12; this spec is not renumbered to it). Square tab corners are app-wide in the shared strip (side pane included, settled by the user). The gap under the divider belongs to the panel, not the strip's outer margin. One panel head for all three panels. One page scroll; the card uses `overflow: clip` so the sticky `th` keeps working. All empty messages use the shared `EmptyState`.
- NEW (round 2): Q3: filters on the heading line (user decision, reverses design D4); Q4: hover on the whole header row, transparent toggle and Restore hover; Q5: border stays on the card (moving it to header + table broke the empty-state card); Q6: no actions wrapper, buttons are row children and the row `gap` spaces them.
- **OPEN (not fixed here, pre-existing):** 2 failing tests in `tests/renderer/tokens.test.ts` (font-size / font-weight literals in `sessions.css`, present before 056) and 7 failing tests in `tests/renderer/archiveDeleteWorkspace.dom.test.ts` (fail at base too; `window.seh.sessions.onChanged is not a function` in the test mock). Step 8 checks of the prompt (tooltips/dialog clip, side pane tabs) remain to be confirmed in the app.
- NEW: Interplay with 056 above: the Actions `td` keeps `overflow: visible` inside the card; the card clips only at its rounded border, and the tooltip/dialog portal check covers any clipping.

## UX/UI decisions

- **Layout:** `.archive-table` uses `table-layout: fixed`, `width: 100%`. Token `--archive-actions-width: calc(2 * var(--control-h-sm) + var(--space-2) + 2 * var(--space-2))` (two compact icon buttons of 24px, one gap, cell padding on both sides = 72px), defined on `.archive-section` so the table and the header row both read it. The Actions `th`/`td` get `width: var(--archive-actions-width)` with `box-sizing: border-box`.
- **Other column widths:** Harness 14%, Status 12%, Date 18%, Cost 9% of the table; Session takes the rest. Every cell clips with `overflow: hidden; text-overflow: ellipsis; white-space: nowrap` (th already has nowrap). No `min-width` and no horizontal scroll: the table keeps the width of the list, so its right edge stays equal to the header row's. At a narrow window the Session column shrinks first; Actions stays at its width.
- **Spacing between buttons:** one `gap: var(--space-2)` in `.archive-actions` (flex, `justify-content: flex-end`). `button.archive-restore { margin-left }` (sessions.css:1063-1066) is reset to 0 inside `.archive-actions` and `.archive-group-row` only, so the gap is not doubled; the archived-projects page keeps its margin.
- **Alignment of content:** Actions `th` and `td` are `text-align: right`; the buttons and the header "Actions" text end at the right edge of the cell content (cell padding `--space-2`).
- **Header buttons:** `.archive-group-row` gets `padding-right: var(--space-2)`, the same as the cell padding; buttons are right-aligned. Checked in the code: `.archive-group-row` has no horizontal padding or margin today and `.archive-table` is `width: 100%` in the same `.archive-section`, so both end at the same right edge; the bounding-box criterion proves it.
- **Empty header area:** no reserve is needed and no element is added. The header row is outside the table and the columns do not depend on it, so a row without buttons cannot move them; its toggle simply fills the row.
- **Session name:** `title` with the full name goes on `span.archive-name` (ProjectDetailsView.tsx:474; `display: block; min-width: 0` plus ellipsis). The date `title={date.iso}` stays on the row `Button` (:470) unchanged; the name's tooltip wins over the name text, the date tooltip shows over the rest of the row button. The row button is `flex-wrap: nowrap` inside the table.
- **States:** busy/disabled Restore and Delete keep size and position. The workspace error banner stays below the header row and does not shift columns. A per-session error (`span.archive-actions__error`, :525-529) sits in the Actions cell: `.archive-actions` is `flex-wrap: wrap`, the error has `flex: 0 0 100%`, right-aligned, caption font, `overflow-wrap: anywhere`. The row grows in height only; the buttons stay on the first line at the same x, and the column width is unchanged.
- **Focus:** the Actions `td` has `overflow: visible`; ellipsis clipping is only on the inner `.archive-name`, so the row button's ring is not cut; the cell padding (`--space-1`/`--space-2`) leaves room for the Actions buttons' ring.
- **Interaction:** tab order, labels, tooltips, destructive red variant and confirm dialog unchanged. Hover/focus fill of the group row unchanged.
- **Accessibility:** hit target not reduced (24px compact, as now); alignment is visual only, no extra roles or DOM-order changes.
- **Reuse:** `Button` `iconOnly` compact, `--space-*` and `--control-h-sm` tokens, `.archive-restore`. No new component.
- **Out of scope:** `ArchivedProjectsView.tsx:105-115` and `.archived-projects__row`; environment (browsers/platforms) is not specified, the behaviour above is plain CSS.

### NEW: Tab screens redesign (condensed from `docs/designs/project-details-tabs.design.md`)

- **Rhythm:** header bottom margin `--space-4`, strip directly, divider to panel content `--space-4` (panel `padding-top`), blocks `--space-3`, cards `--space-3` apart.
- **Tabs:** selected `--color-fg`, strong weight, 2px accent bar; hover `--color-hover-strong` on a rectangular tab; focus-visible 2px `--color-accent` inset ring (offset -2px), now a full rectangle. Arrows, Home, End unchanged.
- **Overview:** head "Overview", then the three fact cards (look unchanged), then Session limit (`h3`) `--space-4` below (done, Q8). Loading `…` in counts, cards keep size; archive-load error is shown on the Archive tab only.
- **Costs:** head "Cost" with the checkbox; skeleton, error banner with Retry and `EmptyState` as today.
- **Archive states:** loading three skeleton rows (`aria-busy`); error `Banner` `role="alert"` + Retry; the three empty states above; empty-state inside a card has `padding: var(--space-3) var(--space-2)` so icon and text start at the table's first column x; restoring keeps header buttons disabled with `aria-busy`; collapsed group is the header row only.
- **Group header:** the whole row except the buttons toggles; **CHANGED (Q4):** hover `--color-hover` is on the whole row (`.archive-group-row:hover`), not on the toggle; focus ring inset on the toggle (`controls.css:406`); expanded: the `th` bottom border is the divider. Tab order unchanged (search, status, each group's toggle, buttons, table).
- **Accessibility:** tokens only; tab focus ring not clipped (strip `overflow-x: auto`); header icon buttons `--control-h-sm` with `--space-2` gap; empty-state icon `aria-hidden`; headings h1 name > h2 panel > h3 group (Overview h2 fixes the h3 that followed no h2); `role="search"` and visible labels kept.
- **Shared elements and other users:** `.tabs__tab` also affects `shells/SidePane.tsx:81` (check visually); `EmptyState` is the same component as in `PricesView.tsx`, `ArchivedProjectsView.tsx`, `CostSection.tsx`; `.details-panel__head` replaces `.cost-heading-row`.
- **Reuse:** `Tabs`/`TabPanelBox`, `EmptyState`, `Banner`, `Button`, `Select`, `SearchField`, `DataTable`, `CostValue`. No deviation from `ux-conventions.md` or `ux-a11y`.
