---
id: 055-feature-consistent-tab-strip
title: Consistent tab strip across the app
status: done
type: feature
depends: []
relates: [054-feature-changes-reveal-in-files]
tracker:
ui: true
---

# Consistent tab strip across the app

## Abstract

The tab groups in the app (the session side pane kinds Terminal, Files, Worktrees, Changes; the project details tabs) are drawn as segmented controls: pill-like buttons in a rounded recessed container. They read as a row of grouped buttons, not as tabs. This task gives every tab group in the app one tab-strip look: a shared baseline under the strip, the selected tab visibly connected to its content, and the same states everywhere. It is for all users of the sessions and project screens.

## Requirements

- One shared tab-strip style is used by every tab group in the app that switches a content area: the session pane kinds (Terminal, Files, Worktrees, Changes) and the project details tabs (Overview, Costs, Archive). Inventory all tab-like groups first and list them in the log.
- The strip reads as tabs: tabs sit on one baseline with a divider line under the strip; the selected tab is marked as part of the content below it (no divider under it, or an accent indicator joined to the line), not as a raised button; unselected tabs are flat.
- Hover, focus-visible, selected and disabled states are the same in every strip; sizes use the control size tokens; colours use tokens only (no new literals).
- Keyboard and screen reader behaviour is kept: Arrow keys, Home/End, `role=tablist` / `tab` / `tabpanel`, selected panel labelled by its tab. Where a group is not yet a real tablist (the session pane kinds), it becomes one if it switches a panel.
- The extra controls in the session pane header (terminal icon, Hide shell) stay, aligned to the strip; they are not tabs and do not look like tabs.
- Narrow widths: the strip does not wrap into several rows; it scrolls horizontally or truncates without losing the selected tab.
- Not tabs, unchanged: the `SegmentedControl` (theme and General settings), which is a setting choice, not navigation.
- No change to what each tab shows, to tab order, labels or the pane-switching logic.

## Acceptance criteria

- The session pane and the project details screen render tabs with the same shared component or style; no second tab look remains (`.side-pane__kinds` and `.project-details__tabs` segmented look removed or reduced to layout).
- In both themes the selected tab is distinguishable from the others by more than colour alone (indicator or joined surface), and its text and indicator meet contrast (text 4.5:1, indicator 3:1).
- Each tab target is at least 24x24 px; the focus ring is visible and not clipped.
- Arrow keys, Home and End move between tabs; each panel is labelled by its tab.
- At a narrow side pane width the strip stays on one row and the selected tab remains reachable.
- Existing tests for the session pane kinds and project details tabs pass; new tests assert role and selection state of the tabs and keyboard movement.
- Manual check in Electron, both themes: session pane (all four tabs, with and without the shell) and project details.
- UX: In the session pane and on the project details screen the tabs use the same `Tabs` styles, one baseline, 1px divider under the strip; unselected tabs have no background or shadow; no raised or recessed segmented container remains.
- UX: Selected tab has a 2px accent bar joined to the divider plus stronger font weight, in both themes. Text contrast at least 4.5:1, bar at least 3:1.
- UX: Hover, pressed, focus-visible (2px accent ring, not clipped) and disabled look the same in every strip, colours only from tokens, no new literals.
- UX: Each tab target at least 24x24 px; side pane uses compact size, project details uses `--control-h-md`.
- UX: Session pane kinds are `role=tablist` with `role=tab` items and `aria-selected`. Pane body is the `tabpanel` labelled by the selected tab. Arrow keys, Home and End move between tabs.
- UX: Terminal icon button and Hide are right-aligned on the same row as the strip, not in the tablist, show no tab indicator.
- UX: At narrow side pane width the strip stays on one row and scrolls horizontally; the selected tab is scrolled into view.
- UX: Project details panel content starts directly below the strip divider. Tab labels, order and SegmentedControl look unchanged.

## Architectural decisions

- Build on the existing `src/renderer/ui/Tabs.tsx` (React Aria) and make it the single tab component; the session pane adopts it. A second look would break the consistency this task is for.
- The visual change is CSS-level (`src/renderer/styles/controls.css`, `sessions.css`, `tokens.css` for any new token); markup changes only where the session pane is not yet a tablist.
- Do not change `SegmentedControl` in `src/renderer/ui/Forms.tsx` or its `.segmented` styles.
- The Designer decides exact visuals (indicator style, spacing, overflow behaviour) after this spec.

## UX/UI decisions

- D1: One `Tabs` component (ui/Tabs.tsx) and one CSS block in controls.css (`.tabs__list`, `.tabs__tab`) are the only tab look. `.project-details__tabs` and `.side-pane__kinds` keep layout only (margin, placement).
- D2: Layout is an underline strip. A 1px divider (`--color-border`) runs under the whole strip. Tabs are flat, sit on one baseline, no background, radius or shadow.
- D3: The selected tab has a 2px `--color-accent` bar at its bottom edge, overlapping the divider so the bar joins the line. Text `--color-fg` with `--weight-strong`. Unselected text `--color-muted`.
- D4: Hover on an unselected tab: `--color-hover-strong` background and `--color-fg` text. On the selected tab, hover only keeps the bar. Pressed matches hover.
- D5: Focus-visible: 2px `--color-accent` outline with negative offset (not clipped). Disabled: `--color-muted` at the existing disabled opacity, default cursor, no hover.
- D6: Project details strip uses `--control-h-md` and `--control-pad-md`. Side-pane strip is a compact variant (modifier `tabs__list--compact`) using `--control-h-sm`, `--space-2` padding, `--text-caption`. Both at least 24px high.
- D7: Session pane kinds become a real `Tabs` (tablist, `aria-label` = existing switch label, one tab per kind). `side-pane__body` becomes the tabpanel of the selected kind, labelled by its tab. Exactly one panel mounted, as today. `title` tooltips stay. Pane-switching logic unchanged.
- D8: Side pane bar is one row. Strip left, fills free width. Terminal icon button and Hide stay right-aligned after a spacer, outside the tablist, flat, no bottom bar. Divider runs under the whole bar.
- D9: `.tabs__list` is `flex-wrap: nowrap`, `overflow-x: auto`, hidden scrollbar. Tabs `flex: none`, `white-space: nowrap`. Selected tab scrolled into view on change. Extras keep their size.
- D10: Project details panels sit directly below the strip (margin under divider, `--space-4`). Tab labels and order unchanged. Session pane without `onKindChange` keeps plain title, no strip.
- D11: SegmentedControl (`.segmented`) untouched.
