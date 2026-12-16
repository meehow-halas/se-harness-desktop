---
id: project-details-tabs
title: Project details tabs (Overview, Costs, Archive) - consistent, calmer, on shared UI elements
status: ready
---

# Project details tabs

## Context

Project details (`src/renderer/projects/ProjectDetailsView.tsx`) has a header (Back, name, Project actions) and a tab strip with three panels: Overview (fact cards + session limit), Costs (`CostSection.tsx`), Archive (toolbar, one collapsible group per workspace, a sessions table per group). User request (Polish): make the tabs more UI/UX friendly, consistent, attractive and in line with the app's UI standards; standardising shared elements is allowed. Problems seen on Archive:

1. Tabs have rounded top corners; the selected/focused tab shows an outline only on the sides. Cause: `.tabs__tab` in `controls.css:117` has `border-radius: var(--radius-control) var(--radius-control) 0 0`, and `.project-details__tabs [role='tab']` (`sessions.css:1165-1177`) re-applies a rounded top over the 055 shared strip. The inset focus ring (`controls.css:142-145`, offset -2px) follows the round corners and meets the 2px accent bar, so the shape reads as broken.
2. "No sessions in this workspace." is a bare muted `<p class="archive-panel__empty">` (`ProjectDetailsView.tsx:446,462`), unlike the app's empty state (`ui/EmptyState.tsx`: icon + sentence, used in `PricesView.tsx:143,163`, `ArchivedProjectsView.tsx:90`, `CostSection.tsx:216`). The two page-level empties at `ProjectDetailsView.tsx:331-343` are raw `.empty-state--start` markup without the icon.
3. No space under the divider. `.project-details__strip { margin: var(--space-2) 0 var(--space-4) }` (`sessions.css:1161`) is on the whole `Tabs` root (strip + panels), so it adds space around the block, not between divider and panel content. All three panels start flush under the line.
4. Workspace group rows: the header row (toggle + Restore/Delete) has `padding: var(--space-2) var(--space-2) var(--space-2) 0` (`sessions.css:901-907`) while the table below uses `--space-2` cell padding on both sides; chevron, workspace name, "Session" column text and buttons do not share edges, and nothing separates one group from the next (header and table float on the canvas).

Out of scope: behaviour, data, copy of existing messages, 056 column widths (kept), Costs table internals, the stored output dialog.

## User flows

- Open Project details: header, then tabs; the first thing under the tab line is the panel heading, with breathing room.
- Switch tab (click, arrows, Home/End): same strip, same panel structure; heading row, optional controls, content.
- Archive: filter (search + status) -> expand a workspace -> open a session output / restore / delete. Unchanged.
- Empty or filtered-out archive: shared empty state with the one action that leads out (Clear filter).

## Screens / layout

Vertical rhythm for the page (tokens only, one owner per gap):

- Header bottom margin `--space-4` (existing `.project-details__bar`), then the strip directly (the strip loses its own margin; D2).
- Divider (`.tabs__bar` bottom border) to panel content: `--space-4`, set once on the project-details panels as `padding-top` of `.tabs__panel` inside `.project-details__strip` (D2). Panels do not add their own top margin.
- Between blocks inside a panel: `--space-3`; between group cards in Archive: `--space-3`.

Every panel starts with the same **panel head**: `h2` (existing `--text-title`) on the left, optional controls at the right end of the same row, bottom margin `--space-3`. One class (`.details-panel__head`) replaces `.cost-heading-row` and the h2 part of `.archive-toolbar` (D3).

- **Overview**: panel head `h2` "Overview"; below, the three fact cards (`.project-overview__facts`, unchanged look: `--color-frame`, `--radius-card`, `--elevation-raised`); then Session limit section (existing `h3`), `--space-4` below the cards. Today Overview has no h2 and starts with cards.
- **Costs**: panel head "Cost" with the "Include archived" checkbox at the right end (as today, now the shared head); summary, notes, table as today.
- **Archive**: panel head "Archive" with the filters at the right end of the same row (D4): a **filter group** (`role="search"`, `margin-left: auto`) holding the search field (grows, min 180px, max 360px) and the Status select (fixed), `align-items: flex-end` so both controls share the heading's last baseline with their labels above; wraps on narrow width. Then the group list.
- **Group card** (`.archive-section`): a bordered container (`1px solid --color-border`, `--radius-card`, `overflow: clip`; D9), `--space-3` between cards. Inside: group header row, then (when expanded) the table edge to edge. Header row has `--color-frame` background, `min-height: calc(var(--control-h-md) + var(--space-1))`, `padding-inline-end: var(--space-2)` and no inline-start padding on the row (same inset as table cell padding on the right), `align-items: center`, no vertical padding on the row itself (the toggle's own padding gives height). The toggle's `padding-inline-start` changes from `--control-pad-md` (`sessions.css:1018`) to `--space-2`, so the chevron's left edge sits exactly `--space-2` from the card's inner edge, the same x as the `th`/`td` text start (cell padding `--space-2`, `sessions.css:1092+`). Chevron left edge, "Session" column text and the empty-state icon share one x (the `--space-2` inset); the Restore/Delete buttons keep the 056 width token and right inset, so their right edge equals the table's Actions right edge. Expanded: a 1px divider between header and table (the `th` bottom border already provides it).
- The nested scroll is removed (Q1, D9): delete `max-height` and `overflow: auto` from `.project-details__list-scroll` (`sessions.css:800-803`); the page scroll (`.project-details { overflow: auto }`) is the only one. The sticky `th` (`.archive-table th`, `sessions.css:1090`, `top: 0`) then sticks to the top of the page scroll area, not of the card. `overflow: hidden` on the card would make it the nearest scroll container and break `position: sticky`, so the card uses `overflow: clip`: it clips to the rounded border without creating a scroll container. The `th` keeps its canvas background. While the page scrolls, the `th` sits over the table of its own group only (it cannot leave its table), so it never overlaps another card's header.

## States

Loading / empty / error for each panel:

- **Overview**: loading: fact values show `…` as today (no layout shift; cards keep size); session limit has its own loading as today (`SkeletonRows` with `STRINGS.sessionLimit.loading`, `SessionLimitSection.tsx:85`). Empty: counts show `0`. Error of the archive load: the counts keep `…`; the error is shown on the Archive tab, not here (unchanged).
- **Costs**: skeleton list while loading, `Banner tone="error"` with Retry on error, shared `EmptyState` when there is no cost (all as today, `CostSection.tsx:200-227`). Nothing changes except the panel head and spacing.
- **Archive**:
  - Loading: three skeleton rows under the filter row (unchanged), `aria-busy`.
  - Error: `Banner tone="error" role="alert"` + Retry (unchanged).
  - Nothing archived at all: `EmptyState` icon `archive`, text "Nothing archived yet. Archived sessions and workspaces appear here with their output." (D5). No action.
  - Filter matches nothing: `EmptyState` icon `search`, text "No sessions match the filter.", action Clear filter (existing button) (D5).
  - Workspace with no sessions (expanded, or all filtered out in that group): `EmptyState` icon `info`, text "No sessions in this workspace.", inside the card with `padding: var(--space-3) var(--space-2)` so icon and text start on the same x as the table's first column (D5). The same component is used for the DataTable `emptyState` slot and for the `matching.length === 0` branch (today two copies of the same `<p>`: one is dead code once the table renders its own empty state; keep one).
  - Per-group restore error: `Banner` inside the card under the header row (unchanged content, now inside the card, no outer margin jump).
  - Restoring (busy): header buttons disabled with `aria-busy` as today.
  - Group collapsed: header row only; card border keeps the group visually closed.

## Interactions

- Tabs: unchanged semantics (React Aria `Tabs`; arrows, Home, End; selected panel labelled by its tab). Selected tab: `--color-fg`, strong weight, 2px accent bar on the divider. Hover: `--color-hover-strong` fill on a rectangular tab. Focus-visible: 2px `--color-accent` ring, inset (offset -2px), now a full rectangle because corners are square (D1).
- Group header: the whole row except the action buttons toggles (toggle button stays `width: 100%`); hover fills the toggle with `--color-hover`; keyboard focus ring inset on the toggle (`controls.css:406`, unchanged). Restore and Delete stay icon-only, Delete in the destructive variant with tooltip and confirmation dialog (ux-conventions, `ProjectDetailsView.tsx:424-431`).
- Tab order inside Archive: search, status, then each group's toggle, buttons, table. Unchanged.

## UI copy

All strings stay. New: "Overview" panel heading (the tab label, so no new wording). New strings go to `src/renderer/projects/strings.ts` (the project's catalog), not hardcoded; existing hardcoded strings in the view may stay, or move if the builder touches the line anyway (not required). Empty-state texts are the existing sentences; only icons are added.

## Accessibility

- Contrast and states via tokens only; no hex/rgb. The card border, header background and focus ring use `--color-border`, `--color-frame`, `--color-accent`.
- Focus ring of a tab is never clipped: the strip has `overflow-x: auto` (`controls.css:101`), so the ring stays inside the tab (inset), as today.
- Clipping: the group card clips with `overflow: clip`; the builder verifies that the Restore/Delete tooltips and the confirmation dialog are portaled (React Aria `Tooltip` / modal render in a portal) and not clipped by the card; if a tooltip is clipped, it is a defect to fix in the card, not by removing the clip.
- Targets: tabs `--control-h-md`; header icon buttons `--control-h-sm` (>= 24px) with `--space-2` gap.
- Empty-state icon is decorative (`aria-hidden`, existing `Icon`); the sentence carries the meaning. State by text, not by colour.
- Headings keep the app's levels (h1 name > h2 panel > h3 workspace group); the Overview h2 adds a missing level for the panel, with the session-limit `h3` below it (today an h3 follows no h2 there).
- `role="search"` stays on the filter row; inputs keep their visible labels.

## Components / design system

Shared elements standardised (D1-D6), with every place that uses them:

| Element | Change | Other users that get the same look |
|---|---|---|
| Tab strip `.tabs__tab` (`controls.css:109-123`) | `border-radius: 0` (square tabs; the accent bar and ring are rectangles). Delete the `.project-details__tabs [role='tab']` override (`sessions.css:1165-1177`) and the `.project-details__strip` margin; keep a strip class only for the panel `padding-top`. The class is passed to `TabPanelBox` through its `className` prop (`ui/Tabs.tsx:67`) on each of the three panels; `Tabs` `rootClassName` (`ui/Tabs.tsx:48`) carries only the root class. | Session side pane tabs (`shells/SidePane.tsx:81`, compact variant) - the only other `Tabs` user; it also loses its top rounding. Builder checks it visually. |
| Panel head `.details-panel__head` (new, `sessions.css`) | h2 left, controls right, `--space-3` below. Replaces `.cost-heading-row` (`sessions.css:662-672`) and the h2 rule `.archive-toolbar h2` (`:975`). | Costs and Archive panels, new Overview heading. |
| Empty state | Use `ui/EmptyState` for every empty message of these panels; add inline padding variant for use inside a card (`.archive-panel .empty-state--start`). Generic `.empty-state*` rules in `base.css:835-865` unchanged. | Same component as `PricesView.tsx`, `ArchivedProjectsView.tsx`, `CostSection.tsx`. |
| Group card + header row `.archive-section`, `.archive-group-row` | Bordered card, `--space-2` inline padding on header, same inset as the table. 056's `--archive-actions-width` stays. | Used only in Archive; the card pattern is reusable for other grouped lists but no other screen is changed now. |

Reuse: `Tabs`/`TabPanelBox`, `EmptyState`, `Banner`, `Button` (compact, iconOnly, destructive), `Select`, `SearchField`, `DataTable`, `CostValue`. Tokens: `--space-*`, `--radius-card`, `--color-border`, `--color-frame`, `--color-hover`, `--color-hover-strong`, `--color-accent`, `--text-title`, `--text-caption`, `--control-h-sm|md`.

No existing `ux-conventions.md` rule is deviated from (it has one rule, on destructive icon-only row actions, kept). No deviation from `ux-a11y`.

## Decisions

- D1: Square tab corners in the shared strip (not only here) — the accent bar is a straight line on the divider and the focus ring is a rectangle; rounded top corners made side-only outlines. One look app-wide per 055.
- D2: The gap under the divider belongs to the panel (`padding-top` `--space-4` on `.tabs__panel` of this strip), not to the strip's outer margin — the old margin could not reach the space between divider and content; header->strip stays `--space-4` from the header's margin.
- D3: One panel head (h2 + right-aligned controls) for all three panels, Overview included — consistent entry point, and heading levels become valid (h2 before the h3 of session limit). Cost: "Overview" repeats the tab name; accepted for consistency with Costs and Archive, which already repeat theirs.
- D4: Archive filters (search field "Name or harness" and the Status select) sit on the same line as the "Archive" heading, right-aligned, on one baseline (user decision in spec 056, Q3; supersedes the earlier "own row below the heading") — one line saves vertical space and matches Costs, where controls also sit at the right end of the panel head; wraps on narrow width.
- D5: All empty messages use the shared `EmptyState` (icons: archive, search, info) — the bare muted text looked foreign; the same pattern is used elsewhere.
- D6: Workspace groups become bordered cards with a framed header row and `--space-2` inline inset equal to the table's cell padding — header and table share edges, groups are visibly separate, and Restore/Delete line up with the Actions column (056 kept).
- D7: Tokens only, no new colours or sizes besides the combinations above — keeps contrast checked in one place.
- D9: Q1 answered (user: remove the nested scroll in Archive) — one scroll, no double scrollbars; the card uses `overflow: clip` so the sticky `th` keeps working against the page scroll.
- D10: Q2 answered (user: yes) — square tab corners also apply to the session side pane tabs; settled, not open.
- D11: Q3 answered (user: keep) — the visible h2 "Overview" stays (D3).
- D12: Critique round 2026-12-13: all `should` items applied (clip/portal check, Q2 settled, Overview h2 verification, chevron inset as token, Q1 change and sticky behaviour); nits applied.
- D8: Archive empty-text duplicates (`matching.length === 0` branch and the DataTable `emptyState`) collapse into one `EmptyState` — avoids two sources of the same message.

## Criteria

- UX: (settled by Q2/D10) tabs of Project details and of the session side pane have square top corners; the selected tab shows a 2px accent bar along its bottom edge and a keyboard-focused tab shows a full rectangular 2px ring (no side-only outline).
- UX: no `border-radius` override for `[role='tab']` remains in `sessions.css`; Project details uses the shared tab look unchanged.
- UX: in every tab the first content (panel heading) starts `--space-4` (16px) below the tab divider, measurably the same on Overview, Costs and Archive.
- UX: each panel begins with an `h2` panel head (in Overview the h2 "Overview" is the first child of `.details-panel__head` and is found by role heading level 2 with name "Overview" above the fact cards); Costs shows the "Include archived" checkbox at the right end of that row.
- UX: in Archive the search field and the Status select sit on the same row as the "Archive" heading, right-aligned, with their controls on one baseline, and the row wraps without overlapping at 640px width.
- UX: "No sessions in this workspace.", "Nothing archived yet...", and "No sessions match the filter." each render the shared empty state with an icon; the Clear filter button appears only for the filter case.
- UX: each workspace group is a bordered card; the chevron, the workspace name and the "Session" column text share the same left x (`--space-2` inset from the card's inner edge: toggle `padding-inline-start` `--space-2`, same as `th`/`td` padding), and the Restore/Delete buttons of an archived workspace end at the same x as the Actions column buttons of the table.
- UX: between two group cards there is `--space-3` (12px); collapsed groups show only the header row inside the card.
- UX: the Archive page has a single scrollbar (the page scroll) and the table header stays sticky at the top while a group's rows scroll under it; no `max-height` remains on `.project-details__list-scroll`.
- UX: loading shows skeleton rows in Archive and `…` in the Overview counts; an Archive load error shows the error banner with Retry; Costs states are unchanged.
- UX: every interactive element keeps an accessible name, a visible focus ring, and a target of at least 24x24 px; Delete actions keep the destructive variant, tooltip and confirmation.

## Open questions

None. Q1-Q3 were answered by the user on acceptance (see D9-D11):

- Q1: remove the nested scroll in Archive — yes.
- Q2: square corners also for the session side pane tabs — yes.
- Q3: keep the visible "Overview" h2 — yes.
- Acceptance: user accepted the file ("Yes, accept", with the recommended answers to Q1-Q3); critique round 2026-12-13, verdict ready; status `ready`.
