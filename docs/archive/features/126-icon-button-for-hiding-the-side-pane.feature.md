---
id: 126-icon-button-for-hiding-the-side-pane
title: Icon button for hiding the side pane
status: done
type: feature
depends: []
relates: [029-open-a-shell-from-a-session-workspace-or-project, 038-sidebar-session-naming-and-side-pane-ux-fixes, 055-feature-consistent-tab-strip, 118-reorder-side-pane-tabs-by-dragging]
tracker:
ui: true
---

# Icon button for hiding the side pane

## Abstract

The side pane's bar ends with an icon button that switches between full and split view and a text button such as "Hide changes". The text button takes width from the tabs and looks different from its neighbour. This task makes it an icon button with a tooltip and puts both buttons close together at the right edge, for users who work in a narrow split pane.

## Requirements

1. The hide button in the side pane's bar is an icon-only button with the same size and look as the full/split view button next to it.
2. Its tooltip and accessible name are the current label for the shown tab ("Hide shell", "Hide files", "Hide changes", "Hide worktrees", "Hide artifacts", "Hide tasks"). They change with the tab.
3. The two buttons stand next to each other at the right end of the bar, view button first and hide button last, with a gap of at most 4px. The width this frees goes to the tabs.
4. In the full-body pane of a workspace or project, "Back" is an icon-only button too, with the back arrow and the tooltip and name "Back".
5. What the buttons do, where focus goes, the announcements and the shortcuts do not change.

## Acceptance criteria

1. In a session's pane the hide button shows an icon and no text, for every tab.
2. Its accessible name and tooltip equal the label for the shown tab, and follow a tab change.
3. Pressing it by mouse, Enter or Space hides the pane as before.
4. In the full-body pane the button shows the back arrow, is named "Back", and returns as before.
5. The view button comes directly before the hide button, both are outside the tab list, and the gap between them is one 4px token.
6. With more tabs than fit, the tabs scroll and both buttons stay whole at the right edge.
7. UX: the hide / Back button and the view button have the same width (24px), height, icon size, colour, hover, pressed and focus-visible looks.
8. UX: the hide button shows the `PanelRightClose` icon on every tab; the full-body pane shows the back arrow.
9. UX: the tooltip shows on hover and on keyboard focus, contains the label only, and is fully inside the window.
10. UX: the last button is 8px from the bar's right edge; with overflowing tabs, the tab strip ends 8px before the first button.
11. UX: Tab moves from the tabs to the view button and then to the hide button.

## Gates

- G1 command: DOM tests prove the name, tooltip, missing text, order and press action of the button, for a session pane with at least two tabs and for the full-body pane.
- G2 human: in the app, the two buttons look like a pair and sit close together at the right edge, in a wide and a narrow split pane.

## Architectural decisions

- The button stays in the shared `SidePane` bar and the labels stay in `STRINGS`; the icon comes from the shared `Icon` set and the tooltip from the shared `Button`. One bar serves every pane.
- The Designer chooses the hide icon. It must differ from the view button's icon and from the back arrow.
- The view button's icon does not change.

## UX/UI decisions

- Layout: the bar is tabs, free space, view button, hide button. The two buttons are 4px (`--space-1`) apart, and the last one keeps the bar's 8px (`--space-2`) right padding. When the tabs overflow, only 8px separates the tab strip from the view button (today at least 16px), so the tabs get the rest.
- Look: the hide / Back button is the same control as the view button: shared `Button`, icon-only, compact, 24px wide, same height, icon size, muted colour, hover, pressed and focus ring (ux-conventions).
- Hide icon: lucide `PanelRightClose`, added to the shared `Icon` set, the same for every tab. It reads as "put away the right pane". Rejected: `X` (suggests the shell is closed, but it keeps running) and `EyeOff` (suggests hidden content).
- Back icon: the existing `back` arrow. In the full-body pane it is the only button and stands at the right edge.
- Tooltip and name: the label alone, without a shortcut chord, on hover and keyboard focus. No new strings.
- Keyboard: Tab order stays tabs, view button, hide button. Focus, announcements and shortcuts do not change.
- States: none added. The button has no loading, disabled or error state.
