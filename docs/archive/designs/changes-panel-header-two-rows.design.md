---
id: changes-panel-header-two-rows
title: Changes pane header in two rows
status: draft
---

# Changes pane header in two rows

## Context

Header of the Changes side pane (feature 050, `src/renderer/changes/ChangesPanel.tsx`, `.changes-panel__head` in `src/renderer/styles/sessions.css`). It is one flex row: branch label, count, Commit, Push, Commit + Push, Options. On the narrow pane the three buttons wrap unevenly (two on one line, "Commit + Push" alone) and the header looks cluttered. User request (Polish): "może ta sekcja powinna zostać zrealizowana w 2 wierszach?". Only layout changes; behaviour, labels, disabled reasons, keyboard order and the commit form placement stay as they are.

## User flows

- Open the pane: row 1 tells where you are (branch, how many files changed); row 2 is what you can do (Commit, Push, Commit + Push).
- Commit / Commit + Push: the commit form opens below the header, unchanged. Cancel returns focus to Commit, unchanged.
- Options (right end of row 1): Expand all / Collapse all menu, unchanged.

## Screens / layout

Header is a vertical stack of two rows, same horizontal padding (`--space-3`), row gap `--space-2`, bottom border unchanged.

- Row 1 (identity): `[branch label — flexible, truncates] [count — fixed, nowrap] [Options — icon-only, fixed]`. Options stays the last element on the right so it never moves between states.
- Row 2 (actions): the group of three buttons as a 3-column grid, `grid-template-columns: repeat(3, minmax(0, 1fr))`, gap `--space-1`. Each button fills its cell, so widths are equal and nothing wraps unevenly. Labels are single-line (nowrap, ellipsis as last resort).
- Pane widths (evidence): the side pane is at least `MIN_PANE_PX = 320` px (`src/renderer/shells/sessionLayout.ts:34`); its default share is `shellWidthPct: 50` (`:31`), clamped to 25-75 % and to the 320 px minimum (`widthBounds`, `:68`). So the pane is 320 px or wider in Split (a 640 px body gives the 320 px default), and full body width in Replace.
- Threshold derivation: content width = pane width - 2 x `--space-3` (12 px) = 296 px at the minimum. Three equal cells with two `--space-1` (4 px) gaps give (296 - 8) / 3 = 96 px per cell. The longest label "Commit + Push" in the compact button (`--text-caption`, 12px/16px, `--control-pad-sm` 8 px each side, `base.css:206-212`) needs about 80 px text + 16 px padding = 96 px (estimate, not measured). That leaves no margin, so the 3-column grid is used only when each cell is at least 104 px: 3 x 104 + 8 + 24 = 344 px. Narrow fallback: container width (`container-type: inline-size` on `.changes-panel`) below 344 px switches the grid to 2 columns: Commit and Push on the first line, Commit + Push spanning both columns on the second. Consequence: at the 320 px minimum pane the fallback always applies; from 344 px up the three buttons share one line with no ellipsis. The threshold is a layout constant, not a token (see Criteria). The builder must check it in the running app and may adjust it only upward, never so that "Commit + Push" is ellipsised in the 3-column layout.
- The header height changes only when the pane crosses the threshold (a width change); it never changes between states (loading, busy, no changes, changes present) at a given width. The fallback adds one 24 px button line plus one `--space-1` row gap.
- Row 2 is rendered only when the repository is usable (`ok`), as the actions group is today. Otherwise the header is row 1 only.
- Branch truncation: the label is `flex: 1 1 auto; min-width: 0` with ellipsis at the end (the `Branch ` prefix and the start of the name stay visible). The full text is the `title` tooltip of the label. Count and Options never shrink, so the branch is the only element that gives way.

## States

- Loading (snapshot not yet available): row 1 with empty branch/count and Options; no row 2; the loading text below the header, as today.
- No repository / no git / error: row 1 without count and (as today) no actions; the state message and Try again stay below the header. Options stays enabled as today.
- No changes: row 1 shows "0 changed files"; row 2 shown, Commit and Push dimmed with `aria-disabled="true"` and their reason as tooltip and via the hidden reasons line (unchanged). Commit + Push dimmed the same way when not available. Options enabled; its Expand all / Collapse all items disabled.
- Changes present: all enabled actions at full opacity; Commit stays the primary variant, the other two secondary.
- Running (busy): all three buttons are aria-disabled as today; layout does not change (no width jump, because cells are equal).
- Action error: error line below the form/header as today; header unchanged.
- Form open: the form appears directly below row 2, unchanged.

## Interactions

- Tab order unchanged: Commit, Push, Commit + Push, Options. Today the DOM is branch, count, spacer, actions group, Options (`ChangesPanel.tsx:361-396`; group at `:366`, Options after it at `:384`). Visual order puts Options in row 1 before row 2, so DOM order keeps the actions group before Options and CSS (grid areas) places Options in row 1. This is a CSS-only change: the DOM stays as is. Visual and tab order then differ for Options only; this is a deliberate trade-off against the visual-order focus rule (`seh-ux-a11y`): moving Options before the actions in the DOM would change the existing keyboard order and the focus return of Cancel to Commit. The builder verifies that Cancel still returns focus to Commit and that Tab goes Commit, Push, Commit + Push, Options.
- Aria-disabled buttons stay focusable and press does nothing, unchanged.
- Focus rings visible on every button; the grid gap and row padding must not clip the 2px outline.

## UI copy

No new strings. Existing `STRINGS.changes` keys are reused (branch, count, commit, push, commitPush, optionsLabel, actionsLabel).

## Accessibility

- Every target keeps at least 24x24 CSS px: compact buttons keep their current height; Options stays an icon-only compact button with its accessible name.
- Adjacent targets in row 2 are separated by `--space-1`; targets are at least 24 px so no overlap rule applies.
- Truncated branch name is still available as text to assistive tech (the element content is complete; truncation is visual only) and as tooltip.
- Disabled state stays conveyed by `aria-disabled`, dimming, tooltip and the `aria-describedby` reasons line, not by colour alone.
- Header remains a `<header>`; the actions group keeps `role="group"` with its label.

## Components / design system

Reuse `Button` (compact, primary variant), `Menu`, `Icon name="more"`. Tokens only: `--space-1`, `--space-2`, `--space-3`, `--color-muted`, `--color-border`, `--weight-strong`. No new colours. CSS changes limited to these existing rules in `src/renderer/styles/sessions.css`: `.changes-panel__head` (`:1631`, the flex row becomes a grid with areas), `.changes-panel__branch` and `.changes-panel__count` (`:1639-1640`), `.changes-panel__head .changes-panel__actions` (`:1721`, today `display: flex`; it becomes the 3-column grid), and the spacer rule (`:1641`, removed with the spacer element when unused). Do not change the generic `.changes-panel__actions` rule (`:1716`, `display: flex; flex-wrap: wrap`): it is the source of today's uneven wrapping but it is also used by the commit form buttons (`ChangesPanel.tsx:428`, a second element with the same class, outside the head). Every new grid rule must be scoped with `.changes-panel__head` so the form's action row is untouched; the form action row keeps its current look.

## Decisions

- D1: Row 1 = branch + count + Options, row 2 = the three git actions — identity and secondary menu on top, primary actions on their own row, matching the user's suggestion.
- D2: Actions in an equal-width 3-column grid — equal cells remove uneven wrapping and width jumps when disabled or running.
- D3: Below 344 px container width (derived from the 320 px minimum pane, 96 px cell vs ~96 px label, plus margin), Commit + Push spans a full second line (2 + 1) — a deliberate symmetric fallback instead of free wrapping and ellipsis of the longest label.
- D4: Branch is the only shrinking element, end ellipsis, full name in `title` — the count and Options must stay readable and reachable.
- D5: DOM and tab order unchanged (Commit, Push, Commit + Push, Options); Options is placed in row 1 with CSS only — keeps the existing keyboard order and commit-form focus return; the visual/tab mismatch for Options is accepted knowingly.
- D8: Grid rules are scoped to `.changes-panel__head`; the form's `.changes-panel__actions` and the generic rule at `sessions.css:1716` stay untouched — the class is shared.
- D9: Header height changes only with pane width (threshold), never with state — no layout jump when busy or when changes appear.
- D6: Count stays in row 1 with the branch (not row 2) — row 2 needs the full width for three buttons.
- D7: Row 2 is hidden when the repository is not usable — same condition as today's actions group; no empty row.

## Criteria

- UX: the Changes header shows two rows when the repository is usable: row 1 with the branch label, the count and the Options button; row 2 with Commit, Push and Commit + Push.
- UX: at a pane width of 344 px or more the three action buttons are equal width in one line and "Commit + Push" is not ellipsised; below 344 px (including the 320 px minimum pane) Commit and Push share the first line and Commit + Push alone spans the full second line. The header height is the same in every state at a given width.
- UX: a long branch name is truncated with an ellipsis, shows its full text as a tooltip, and the count and Options button stay visible and unclipped.
- UX: with no changes, Commit and Push are dimmed, remain focusable, and expose their reason as tooltip; the count reads "0 changed files".
- UX: while an action runs, all three buttons are aria-disabled and the header size does not change.
- UX: in the no-repository, no-git and error states the header shows only row 1 (no action row), and Options is still present.
- UX: Tab order is Commit, Push, Commit + Push, Options; the commit form still opens directly below the header and Cancel returns focus to Commit.
- UX: every header button is at least 24x24 px with a visible focus ring, and the header uses only existing theme tokens for spacing, colour and type; the 344 px threshold is the one allowed literal (container-query constant, not a token).
- UX: the commit form's action buttons (`ChangesPanel.tsx:428`) look and wrap as before the change.

## Open questions

- None blocking. The label width (~80 px) is an estimate; the builder confirms it in the running app and may raise 344 px, never lower it below the measured need.
