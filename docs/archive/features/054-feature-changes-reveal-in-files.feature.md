---
id: 054-feature-changes-reveal-in-files
title: "Changes: compact status chip and open file in Files pane"
status: done
type: feature
depends: []
relates: [051]
tracker:
ui: true
---

# Changes: compact status chip and open file in Files pane

## Abstract

The Changes pane is narrow, and each row spends much of its width on a status chip with a letter plus the full word. This task makes the chip compact (letter only, full word kept for assistive technology and tooltip) and makes the file path a separate action that opens the file in the Files pane: selected in the tree, ancestors expanded, content previewed. For users reviewing an agent session's changes who want to jump straight to a file.

## Requirements

A. Compact status chip
- The chip shows only the letter (M/A/D/R/U/C) as a square of `var(--chip-size)` × `var(--chip-size)` (20px, width equals height, centred). The letter is `aria-hidden`; the full word from `STRINGS.changes.statusLabel` is the chip's `aria-label` and `title`.
- The row's accessible name includes the status (for example "Modified, path/to/file"). The full status is also shown as text in the expanded body.
- Contrast stays WCAG 2.2 AA in the light and dark themes (tokens in `src/renderer/styles/tokens.css`).

B. Separate actions per row
- The row still expands and collapses the accordion, only through its chevron button (user decision), including the existing roving-focus keyboard navigation.
- The file path is its own native button. Clicking it reveals the file in the Files pane. Both targets are keyboard reachable and meet WCAG 2.5.8 target size. No button nested inside a button.

C. Reveal in Files
- Revealing switches the session to the Files pane, expands every ancestor folder, selects the file in the tree and loads it into the previewer.
- The Files panel is mounted only while it is the active kind, so the reveal request must survive the remount (passed as a prop or held in lifted state).
- Works in a linked git worktree session exactly as in a normal session. For a renamed entry the target is the new path.

D. Path mapping (Q1, decided: option a)
- Changes entries are relative to the git top-level; the Files tree is rooted at the session directory (`ShellService.cwdFor`). They differ for a session in a repository subdirectory and in a linked worktree.
- The Changes snapshot gains the absolute git top-level. The reveal request carries the absolute file path. Files reveals only a path under its own root and computes the path relative to that root.

E. File not revealable (Q2, decided)
- When the file lies outside the Files root, or does not exist (for example a deleted entry), nothing changes in the Files tree and a message with `role="status"` is shown. Its text lives in `src/renderer/projects/strings.ts`; the same message serves both cases. Never a silent failure.

F. Constraints
- All user text through `src/renderer/projects/strings.ts`. Follow `.codex/rules/seh-ux-a11y-*.md` (accessible names, native buttons, focus, colour tokens). Keep the existing loading, empty and error states of both panes.

## Acceptance criteria

- Clicking the path opens the Files pane with that file selected, all ancestors expanded and the preview loaded.
- Clicking the chevron toggles the accordion and does not open Files; clicking the chip, counts or row background does neither.
- Path and toggle are separate keyboard-focusable native buttons; arrow-key navigation between rows still works.
- With the session directory a subdirectory of the repository, and in a linked worktree session, the correct file is revealed.
- A file outside the Files root, or a missing/deleted file, leaves the tree unchanged and shows the status message.
- Changes snapshot contains the absolute top-level; tests use a top-level different from the Files root (no hardcoded equality).
- Existing tests pass, including `tests/renderer/worktreesKind.test.ts` and the Changes tests. New tests cover the path mapping, reveal across the Files remount, and the outside-root and missing-file messages.
- UX: each row is, in order, a chevron button, a non-interactive status chip (`role="img"`), a path button and the counts; the chip is not inside any button, and no button is nested in a button.
- UX: the chevron button is the only control that expands or collapses the row; clicking the chip, the counts or the row background does not toggle and does not reveal.
- UX: the chevron button's accessible name is `Show diff: <path>` when closed and `Hide diff: <path>` when open (functions in `strings.ts`); it has `aria-expanded` and `aria-controls` pointing at the body; its icon is `aria-hidden`.
- UX: the expanded body (`role="region"`) has `aria-labelledby` pointing at the path element's id (`<baseId>-path-<index>`), so its name is the path and does not change between Show and Hide.
- UX: the chevron has no transition or animation under `prefers-reduced-motion: reduce`.
- UX: the chevron button and the path button are each at least `var(--control-h-sm)` (24px) high and wide (WCAG 2.5.8), and `.changes-item__path` has `min-width: var(--control-h-sm)` so it cannot shrink below 24px in a narrow pane.
- UX: the Changes chip shows one letter, is a square of `var(--chip-size)` × `var(--chip-size)` (computed width equals height, 20px), the letter centred, no colour per letter; its `aria-label` and `title` hold the status word (`STRINGS.changes.statusLabel`), which is also part of the row's accessible name and visible as text in the expanded body.
- UX: the path button's accessible name is `Show <path> in Files` (function in `strings.ts`) and contains the visible path text (WCAG 2.5.3).
- UX: for a rename, `← <origPath>` is plain text outside the path button (a sibling, not inside it) and is not part of its name; the button reveals the new path.
- UX: the path button's accessible description is the status word, via `aria-describedby` pointing at the chip's id (`<baseId>-chip-<index>`).
- UX: tab order within a row is chevron button, then path button, then the next focusable element; only the current row's chevron button and path button are tabbable, other rows' are not.
- UX: Down/Up move focus to the next/previous row's chevron button and Home/End to the first/last row's, also when focus is on a path button; Left and Right do nothing.
- UX: Enter and Space on the path button reveal the file; Enter and Space on the chevron button toggle the row.
- UX: after a successful reveal, once the revealed tree row is rendered (after the Files remount and loading of its ancestors), keyboard focus is on that row in the Files tree.
- UX: for a file outside the Files root or missing on disk, one `role="status"` message from `strings.ts` appears in the Files panel and the Files tree is unchanged; the message is not focusable, and focus goes to the Files tree's current row, never to `body`.
- UX: the message stays until the next selection (a click or keyboard selection of a Files tree row) or until the Files panel unmounts, which clears it.
- UX: the new styles use only existing tokens from `tokens.css` (no new colour literals): `--color-chip-bg`, `--color-chip-bg-on-row`, `--radius-pill`, `--text-caption`, `--weight-bold`, `--color-border`, `--color-border-strong`, `--color-muted`, `--color-hover`, `--color-accent`, `--control-h-sm`, `--space-1`, `--space-2`, `--font-mono`; the only new tokens are `--chip-size`, `--radius-chip`, `--color-chip-bg` and `--color-chip-bg-on-row` (chip spec above and the contrast fix below).
- UX: one shared chip definition (`.chip`, in `base.css`, replacing the rules of `.badge`, `.status-badge`, `.tree-count-chip`, `.worktrees-row__badge`, `.changes-badge`) sets: height `var(--chip-size)`, `min-width: var(--chip-size)`, `padding: 0 var(--space-2)`, `background: var(--chip-fill, var(--color-chip-bg))`, no border, `color: var(--chip-text, var(--color-muted))`, `font: var(--text-caption)`, `white-space: nowrap`; `.badge` and `.status-badge` are in the same selector list. Shape: default `var(--radius-pill)`; modifier `.chip--square` (one letter, fixed `width: var(--chip-size)`, `padding: 0`, `border-radius: var(--radius-chip)`, `font-family: var(--font-mono)`, `font-weight: var(--weight-bold)`). New tokens in `tokens.css` root block: `--chip-size: 20px`, `--radius-chip: 4px`; per theme `--color-chip-bg` (light `#d9d9d9`, dark `#333333`) and `--color-chip-bg-on-row` (light `#ffffff`, dark `#444444`). Tone variants only through the existing `-bg` / text token pairs (`--color-error-bg`/`--color-error`, `--color-need-bg`/`--color-need`, `--color-working-bg`/`--color-working`, `--color-idle-bg`/`--color-idle`); a tone chip also carries icon or text, never colour alone.
- UX: contrast of the neutral chip (supersedes the `--color-neutral-bg` figures): letter `--color-muted` on `--color-chip-bg` at least 4.5:1 in both themes (computed 4.74 light, 5.31 dark). No border, no tint via `color-mix`.
- UX: the neutral chip fill is visible against the side pane: `--color-chip-bg` against `--color-side-pane-bg` at least about 1.2:1 in light (computed 1.22: `#d9d9d9` on `#eeeeee`; the old `--color-neutral-bg` `#ededed` was 1.0, invisible); dark computed 1.39.
- UX: on a hovered or selected row (`.tree-node:hover`, `.tree-node.selected`, `.changes-item__head:hover`, `.worktrees-row:hover`) `--chip-fill` is `--color-chip-bg-on-row` and `--chip-text` is `--color-fg`, so a neutral chip shows the on-row fill (`#ffffff` light, `#444444` dark) with text at least 4.5:1 (computed 18.42 light, 8.70 dark). Tone chips (need, error, working, idle) set their own background and colour and keep their tone on these rows.
- UX: verification of the chip contrast and on-row fill is in the running Electron app, in both themes, on the Changes pane, the Worktrees pane and the sidebar tree (rest, hover, selected), screenshots attached to the log; jsdom cannot evaluate `:hover` or load the CSS.
- UX: the path button has no visible border, background or shadow at rest, on hover and when pressed (computed `border-width: 0`, `box-shadow: none`, background transparent); its hover shows an underline and its focus-visible shows the 2px accent outline. The reset is scoped to `.changes-item__path` and `.changes-item__toggle`; `ui/Button.tsx` and the global `button` rule are unchanged. Verification: manual check in the running Electron app, screenshots at rest, hover, pressed and focus in both themes, attached to the log (jsdom cannot evaluate `:hover`/`:active` or load `sessions.css`; no test reads the CSS source).
- UX: the focus outline of the chevron and path buttons is visible (2px `--color-accent`, `outline-offset: -2px`); visual check: the chevron outline at the row's left edge is not clipped.
- UX: row density: head padding `0 var(--space-2)`, head gap `var(--space-1)`, head `min-height: var(--control-h-sm)` (no `--row-h`), body padding `0 var(--space-2) var(--space-1)`. Checkable result: a collapsed row is 24px high plus the 1px divider, within 1px, measured in the Electron app (DevTools box size).
- UX: every chip-like element of the app uses `.chip`: list in the UX section (`Chips across the app`); after the change no `border-radius: 4px` chip, no chip with a `color-mix` tint and no chip with a border remains in `src/renderer/styles/*.css`, and no chip sets its own height, background or font size.


## Architectural decisions

- Q1: option (a), absolute top-level in `ChangesSnapshotDto` (`src/shared/changes.ts`), set in `readChanges` (`src/main/changes/gitChanges.ts`). Option (b), assuming root equals top-level, was rejected: it fails silently in a subdirectory.
- Q2: an explanatory `role="status"` message, one text for outside-root and missing file.
- The containment check lives with Files (it owns the root); Changes only supplies an absolute path.
- Version: shipped paths under `src/` change and a snapshot field plus behaviour are added, so a **minor** bump applies (approved by the user). Extend or add the matching `CHANGELOG.md` entry (Added/Changed). The Implementer bumps `package.json` and `package-lock.json`; the Architect does not.

## UX/UI decisions

Row layout.
- Layout: `[chevron button][status chip][path button][counts]` in `src/renderer/changes/ChangesPanel.tsx` and `src/renderer/styles/sessions.css`. The single head `Button` (lines 466-490, no chevron today) is split into separate siblings, so nothing is nested and each target has one job. Per-row ids follow the `headId` pattern (`${baseId}-...-${index}`): `bodyId` (existing), `pathId` (`-path-`), `chipId` (`-chip-`).
- Chevron button: the only expand/collapse control. Icon from `ui/Icon.tsx` (`chevron-right` / `chevron-down`), `aria-hidden`; name `Show diff: <path>` / `Hide diff: <path>`; `aria-expanded`, `aria-controls` (`bodyId`); at least `--control-h-sm` (24px) square; no animation under `prefers-reduced-motion`.
- Body region: `aria-labelledby` = `pathId`, an element whose text is the path. The chevron name changes between Show and Hide, so it is not used for the region name.
- Status chip (user review: square proportions, wrong colours, chips must match app-wide): the chip is a member of one shared chip family, `.chip` in `base.css`, with the square modifier `.chip--square` for one letter. Square: `width = height = var(--chip-size)` (20px, the height the app's `.badge` and `.tree-count-chip` already use), letter centred, radius `var(--radius-chip)` (4px, not the pill: a pill at 20×20 would be a circle). Fill `--color-chip-bg` (on a hovered or selected row the on-row fill, see Contrast), no border, letter `--color-muted`, mono bold, `--text-caption`. This drops the 16% tint and the 1px border (they were the "wrong colours": a translucent muted tint and a muted border that fall to 1.1-3:1 against the hover row). Layout stays `inline-flex`, centred, `flex: 0 0 auto`. `id` = `chipId`, `role="img"`, `aria-label` and `title` = `STRINGS.changes.statusLabel[letter]`, letter `aria-hidden`; no per-letter colour. Not interactive, not in any button.
- Chip family (one definition, same in light and dark; only the tokens change): height `var(--chip-size)`; `min-width` the same, so a one-digit count is a circle and a longer text grows as a pill; `padding: 0 var(--space-2)`; fill `--color-chip-bg`; text `--color-muted`; `--text-caption`; pill radius, except `.chip--square`. Tones (error, need, working, idle) only as the existing `-bg`/text pairs and always with icon or text. Disabled/missing state (Worktrees "missing") uses the error tone pair, not an error border.
- Contrast (computed from tokens.css; contrast fix after the first chip review, D35-D37): the neutral fill is `--color-chip-bg` (light `#d9d9d9`, dark `#333333`), not `--color-neutral-bg`, because `#ededed` was invisible on the `#eeeeee` side pane. Letter `--color-muted` on it 4.74 light, 5.31 dark (needs 4.5). Fill against the side pane 1.22 light, 1.39 dark. The fill is a non-essential decoration (meaning is in the letter and label), so no 3:1 boundary is required.
- On-row rule: `base.css` sets `--chip-fill: var(--color-chip-bg-on-row)` and `--chip-text: var(--color-fg)` on `.tree-node:hover`, `.tree-node.selected`, `.changes-item__head:hover`, `.worktrees-row:hover`. On-row fill `#ffffff` light, `#444444` dark (`tokens.css`); text on it 18.42 / 8.70. Tone chips set their own background and colour and are unaffected.
- Known limitation (decided, not fixed): the tone chip fills in light (`--color-need-bg` `#fbebd8`, `--color-error-bg` `#fff1eb`, `--color-idle-bg` `#e2f0f5`, `--color-working-bg` `#e3f0dc`) are also faint against `#eeeeee`; out of scope for 054. Chips in the command palette hover row are not checked.
- Chips across the app that must adopt `.chip` (class or selector change only, same text and markup roles): `.badge` and `.status-badge` (`base.css:901`, used by `status/StatusBadge.tsx`, `settings/HarnessesView.tsx:179-184`, `projects/CommandPalette.tsx:171`; already close: height 20, pill, neutral-bg, so they become the base of `.chip`); `.tree-count-chip` (`app.css:345`; its 22px slot `--tree-chip-slot` stays, only the chip inside uses `--chip-size`); `.worktrees-row__badge` (`sessions.css:1767`, bordered 4px tint: becomes `.chip`, missing = error tone); `.changes-badge` (`.chip.chip--square`); `.tree-badge` (`sessions.css:945`, archived count in the sidebar link: `.chip`). Not chips, unchanged: `.cost-badge` (plain muted text in a table cell), `.unread-dot`, the segmented control.
- Path button: native button, `aria-label` `Show <path> in Files` (`strings.ts`); at least `--control-h-sm` high. Visible text is the dir and file name (`--font-mono`, dir in `--color-muted`), contained in the name (WCAG 2.5.3). `.changes-item__path` has `min-width: var(--control-h-sm)` so it cannot shrink below 24px when the path is truncated. `aria-describedby` = `chipId`: the status word is the description, outside the name.
- Path is plain text, not a chip. Cause: the app-wide `button` rule (base.css:86-117) gives every button `background: var(--color-hover)`, `box-shadow: var(--shadow-control)`, `border-radius: var(--radius-control)`, `min-width: var(--control-h-md)`, `justify-content: center`, a transition, and `button:hover/:active:not(:disabled)` (specificity higher than a single class) re-apply a hover background and shadow. The existing `.changes-item__path` reset covers border, background, padding and min-height only. The reset is scoped to `.changes-item__path` and `.changes-item__toggle` in sessions.css; `ui/Button.tsx` and base.css do not change, so no other button is affected: add `box-shadow: none; border-radius: 0; transition: none; justify-content: flex-start`, and `.changes-item__path:hover:not(:disabled), .changes-item__path:active:not(:disabled), .changes-item__toggle:hover:not(:disabled), .changes-item__toggle:active:not(:disabled) { background: transparent; box-shadow: none; }`. Verification of this reset: jsdom cannot evaluate `:hover`/`:active` or load `sessions.css`, so it is a manual check in the Electron app (screenshots at rest, hover, pressed and focus, both themes) recorded in the log; no test reads the CSS source. Hover feedback: the row (`.changes-item__head:hover`, `--color-hover`) plus `text-decoration: underline` on the path; focus-visible keeps `2px solid var(--color-accent)` with `outline-offset: -2px` (the path clips overflow, so an outer offset would be cut).
- Density (user: space is wasted). Before to after, all in tokens: head padding `var(--space-1) var(--space-3)` (4/12 px) to `0 var(--space-2)` (0/8); head gap `var(--space-2)` (8) to `var(--space-1)` (4); head `min-height: var(--row-h)` (40) to `var(--control-h-sm)` (24), since `--row-h` is a minimum and the row has no control that needs more; body padding `0 var(--space-3) var(--space-2)` (0/12/8) to `0 var(--space-2) var(--space-1)` (0/8/4). Chevron and path stay at least `var(--control-h-sm)` (24px) in both directions (WCAG 2.5.8): toggle `min-width` and `min-height` unchanged at `--control-h-sm`. Row height is then 24px plus the 1px divider (checked in the Electron app within 1px). Focus outline offset `-2px` on the chevron at the row edge is a visual check (not clipped). The chip height follows its text (below 24px, it is not a target).
- Rename: `← <origPath>` stays outside the path button as plain text (sibling, `--color-muted`). It is not part of the button name; the button reveals the new path. The visible label of the button (the path) is contained in its name, so 2.5.3 holds.
- Keyboard within a row and between rows: Tab goes chevron button, then path button, then the next focusable element. Only the current row's two buttons are tabbable (roving). Down/Up always move to the next/previous row's chevron button, also from a path button; Home/End to the first/last row's chevron button. Left/Right are not used. Enter/Space activate the focused button.
- Status word: in the chip label and title, and as text in the expanded body.
- Focus after reveal: Files remounts, so focus is set once the revealed tree row is rendered (ancestors loaded and expanded), on that row. Failure path: the `role="status"` message is not focusable; focus goes to the Files tree's current row, never to `body`.
- Not revealable: one `role="status"` message in the Files panel (text in `strings.ts`), same text for outside-root and missing file; the tree is not changed. "Selection" is a click or keyboard selection of a Files tree row; the message stays until then, and unmounting Files clears it.
- Tokens only; existing hover and focus-visible styles of the row reused (`--color-hover`, `2px solid var(--color-accent)` outline); no new colour literals.
