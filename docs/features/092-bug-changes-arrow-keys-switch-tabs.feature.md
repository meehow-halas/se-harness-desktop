---
id: 092-bug-changes-arrow-keys-switch-tabs
title: "Changes: arrow keys collapse and expand changes instead of switching tabs"
status: todo
type: bug
depends: []
relates: [050-feature-session-changes-tab, 079-feature-focus-aware-side-pane-shortcuts]
tracker:
ui: true
---

# Changes: arrow keys collapse and expand changes instead of switching tabs

## Abstract

In the Changes tab, Shift+Left/Right does not collapse or expand the changes, and Left/Right switches the side pane tabs. Focus stays on the tab strip or the pane header instead of the file list, and Left/Right on a file row (promised by 050) does nothing.

## Requirements

- Steps: open a session, choose the Changes tab, press Shift+Right, then Right.
- Expected: after Changes is chosen (tab click, or a shortcut, palette or menu command that shows the pane or switches to Changes), focus is on the first file row, once the list has loaded. Right expands and Left collapses that file. Shift+Right / Shift+Left expand / collapse all.
- Actual: Shift+Left/Right does nothing to the changes; Left/Right switches tabs.
- Environment: macOS; Linux unknown.
- Shift+Left/Right works with focus anywhere in the side pane while Changes is selected, the tab strip included, and does not switch tabs. It does not act in the commit message field or while text is selected (as today).
- Plain Left/Right switches tabs only when focus is on the tab strip. Moving across Changes with the arrow keys keeps focus on the tab strip.
- Focus is not pulled into the list if the user has moved it elsewhere while the list was loading.
- Up, Down, Home, End, the "expand all" cap and the other tabs behave as today.

## Acceptance criteria

- Clicking the Changes tab (also when already selected), or a shortcut, palette or menu command that shows the pane or switches to Changes, puts focus on the first file row.
- With Changes already shown, the chord behaves as in 079: it hides the pane (focus in the pane, or Replace mode), or, in Split with focus in the harness, moves focus to the element last focused in the pane, else to the default target (first file row, or the Changes tab when there is no list).
- Right / Left on a file row (chevron or path) expands / collapses only that file and does not switch tabs.
- Shift+Right / Shift+Left work from a file row, the side pane bar (split and Hide buttons), the Changes header (worktree selector, Options) and the tab strip.
- In the commit message field and with selected text, Shift+arrows behave as in any text.
- Arrowing through the tab strip passes over Changes without losing focus.
- With no changes or no repository, choosing Changes causes no error and focus stays usable by keyboard.
- UX: Shift+Tab from the list reaches the tab strip.
- UX: the chevron of the first file shows a visible focus ring after Changes is chosen by mouse click as well as by keyboard.
- UX: while the list loads and in the no-changes, no-repository, no-git and error states, focus is on the selected Changes tab.
- UX: Right on an expanded file and Left on a collapsed file change neither the tab nor the focus.
- UX: Shift+Right / Shift+Left on the tab strip leave Changes selected and focus on its tab.
- UX: Shift+Right / Shift+Left on the tab strip while the list loads or in the no-changes, no-repository, no-git and error states do nothing and do not switch tabs.
- UX: a list that appears after "Try again" or a background refresh does not move focus.
- UX: the Worktrees row menu "Changes" puts focus on the worktree selector.

## Architectural decisions

- Extends the focus and key handling of the pane; no new global shortcuts and no change to `src/shared/shortcuts.ts`.
- Focus moves on an explicit choice (click, shortcut, palette, menu), never on arrow navigation in the tab strip, so the strip stays usable.

## UX/UI decisions

- Focus target is the first file's chevron button: it carries the expanded state, so it is announced with the file.
- The chevron of the focused row shows the existing inset focus ring also when focus was moved there by choosing Changes with a mouse click, since the arrows act on that row. A selector that reuses the same look is allowed. A direct mouse click on a chevron or path looks as today.
- While the list loads, and when there is nothing to list (no changes, no repository, no git, error), focus is on the selected Changes tab. Tab goes on to the pane's controls. Moving focus off the tab during loading cancels the move to the first file.
- Right on an expanded file and Left on a collapsed one do nothing: no tab switch, no focus move.
- Shift+arrows on the tab strip change only the files; the selected tab and focus stay.
- Plain Left/Right anywhere in the pane outside the tab strip never switches tabs.
- No new controls or texts, and no new visual style. The Options menu keeps showing Shift+Left / Shift+Right, and the "expand all" cap note and announcement stay. Tab order is unchanged.
- Cmd+` uses the same default target (first file row, or the Changes tab when there is no list) when there is no last focused element. The Worktrees row menu "Changes" keeps focus on the worktree selector.
- A list that appears later ("Try again", background refresh) does not pull focus from the Changes tab.
- While there is no list, Shift+arrows do nothing and do not switch tabs.
- Shift+Tab from the list goes back through Options, the worktree selector, Hide and the split button to the tab strip.
