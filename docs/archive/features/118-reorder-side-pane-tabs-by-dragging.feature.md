---
id: 118-reorder-side-pane-tabs-by-dragging
title: Reorder side pane tabs by dragging
status: done
type: feature
depends: []
relates: []
tracker:
ui: true
---

# Reorder side pane tabs by dragging

## Abstract

The tabs of the side pane (Terminal, Changes, Files, Worktrees, Artifacts, Tasks) have a fixed order. This task lets the user drag a tab to a new place between the others. The order is one setting of the whole app, so it applies in every session, workspace and project. It is for engineers who want the views they use most next to each other.

## Requirements

### Dragging

- Pressing the primary mouse button on a side pane tab, holding it and moving the pointer sideways drags the tab. Releasing it puts the tab at the shown place: before the first tab, between two tabs or after the last one.
- A drag starts only after a small movement of the pointer, with no waiting time. A press without that movement is a click and works as today.
- During a drag the user sees which tab is dragged and where it will land.
- Pressing a tab opens it at once, as today, so a dragged tab is the open one. The drag itself opens no other tab.
- Escape, or a pointer cancelled by the system, ends the drag without a change. That Escape does nothing else. Releasing the tab at its own place changes nothing and saves nothing.
- When the strip is scrolled sideways in a narrow pane, places outside the visible part can be reached during a drag.

### Without dragging

- A side pane tab has a context menu (right-click, ContextMenu key, Shift+F10) with "Move left" and "Move right". Each moves the tab by one visible place. The action is disabled at that end of the strip.
- After a move focus stays on the moved tab, and its new position is announced politely.

### One order for the app

- One order of all six tabs is stored in the app settings. It is not stored per session, workspace, project or directory.
- Every side pane shows its own tabs in that order and leaves out the ones it does not have. Which tabs a view has does not change.
- A tab moved in a view that lacks some tabs is placed in the full order directly before the visible tab on its right, or directly after the last visible tab when dropped at the end. All other tabs keep their order relative to each other.
- A new order applies at once and after an app restart.
- With no stored order the order is Terminal, Changes, Files, Worktrees, Artifacts, Tasks, as today.
- A stored value is checked before use: unknown and repeated names are ignored, and missing tabs are added in their default order after the stored ones. A value that is not a list gives the default order.
- When the order cannot be saved, the tabs return to the last saved order and a toast says so with the reason.

### Unchanged

- Shortcuts, menu and palette actions open the same tab wherever it stands. Arrow keys, Home and End follow the visible order. The open tab of each session stays remembered.

### Documentation

- The guide says that side pane tabs can be reordered, how, and that the order applies to the whole app.

### Out of scope

- Other tab strips (project details, document tabs in Tasks), hiding tabs, a reset action, dragging by touch, syncing between computers.

## Acceptance criteria

1. In a session pane, dragging Files before Changes gives Terminal, Files, Changes, Worktrees, Artifacts.
2. A tab can be dropped before the first tab and after the last one, and dragged both left and right.
3. After criterion 1, another session shows the same order, and so does a session opened after an app restart.
4. From the default order, dragging Artifacts before Files in a workspace pane gives Terminal, Artifacts, Files there, and Terminal, Changes, Artifacts, Files, Worktrees in a session pane.
5. From the default order, dragging Terminal to the end of a project pane gives Files, Artifacts, Terminal there, and Changes, Files, Worktrees, Artifacts, Terminal in a session pane, followed by Tasks where the view has it.
6. Tasks can be moved like any other tab. A view without Tasks shows the rest in the stored order, and Tasks is in its stored place in a view that has it.
7. A press and release without movement, or with movement under the threshold, opens the tab, changes no order and writes no setting.
8. Escape and a cancelled pointer during a drag leave the order and the stored setting as they were. That Escape does not hide the pane or leave the view.
9. A drop at the tab's own place writes no setting.
10. A drag opens no tab other than the dragged one.
11. A missing stored order gives the default order, and so does one that is not a list. A stored `["files", "unknown", "files", "shell"]` gives Files, Terminal, Changes, Worktrees, Artifacts, Tasks.
12. When saving fails, the last saved order is shown again and a toast names the failure and its reason.
13. After a reorder every tab shortcut opens the same tab as before, and arrow keys, Home and End follow the new order.
14. "Move left" and "Move right" move the tab by one visible place, work by keyboard alone, are disabled at the ends, keep focus on the tab and announce its new position.
15. Tab strips outside the side pane cannot be reordered and behave as before.
16. The guide describes reordering and that it applies to the whole app.
17. Verification uses automated unit and DOM tests, typecheck and build only. The app is not started, no hidden Electron window is opened and no screenshot is made. The report names what was therefore not checked: the look and feel of the drag in a real window.
18. UX: during a drag the dragged tab is at 50% opacity, the other tabs do not move, no tooltip appears, and one accent line marks the landing gap, including both ends; there is no line at either boundary of the dragged tab.
19. UX: the cursor is `grabbing` during a drag; at rest tabs look as before and have no grip icon.
20. UX: movement under 4px sideways is a click; the release after a drag does not act as a click on the tab; focus after the drop is where the press put it (the pane content, or the tab where the press leaves it there).
21. UX: in a scrolled strip, holding the pointer within 24px of a side edge or past it scrolls the strip.
22. UX: a window losing focus during a drag ends it with no change.
23. UX: the tab menu is named "<Tab> tab options", holds "Move left" and "Move right", and opening it or choosing an item leaves the open tab as it was.
24. UX: a menu move announces "<Tab> tab moved, position <n> of <count>" in a polite status.
25. UX: a failed save shows the toast "Could not save the tab order: <reason>" without Retry; focus stays on the element that had it and is not left on the document body.
26. UX: when the stored order cannot be read, the default order shows and no error is displayed; until the read ends no tab label shows in another order.

## Architectural decisions

- One full order instead of one per kind of view: the user wants the same order everywhere. Placing a tab next to its visible neighbour keeps the hidden tabs in a predictable place.
- The order is stored in the existing app settings store, beside the default side-pane mode, so there is no database or IPC change.
- A tab still opens on press. Opening it on release would change every click, and browsers behave the same way.
- The context menu is there because dragging alone shuts out people who use only a keyboard. It follows the app's convention of one menu per object.
- No new dependency: the strip is one short row, and pointer dragging is already used for the splitters.
- The verification limit is the user's explicit decision for this task. It takes precedence over the project lesson that checks layout in a hidden Electron window or the running app. Missing visual evidence is not a review finding.
- Compatible change: one new app setting; no stored data, command or existing setting is removed or changed.

## UX/UI decisions

**Look during a drag**
- The strip keeps its layout: no tab slides, nothing floats under the pointer, no animation. The dragged tab stays in place at 50% opacity. No tab tooltip appears during a drag.
- A 2px vertical line in the accent colour marks the landing gap, also before the first and after the last tab. It is its own element centred on the boundary, not a border of a tab. It is never clipped, stays visible with forced colours, and is drawn at the strip's edge when the gap is just outside the view. No line at either boundary of the dragged tab: releasing there changes nothing.
- The cursor is `grabbing` for the whole drag. At rest tabs keep today's look and pointer cursor, with no grip icon. Other tabs show no hover look during a drag, and no text gets selected.

**Pointer behaviour**
- A drag starts after 4px of sideways movement. Only the primary mouse button (or pen) drags; Ctrl+click on macOS opens the menu.
- The landing gap follows the pointer's horizontal position only (left or right of each tab's middle), taken at the strip's edge when the pointer is past it, so leaving the strip does not end the drag.
- Within 24px of a side edge of a scrolled strip, or past it, the strip scrolls while the button is held.
- The release after a drag is not a click on the tab. A press moves focus as today (into the pane content for most tabs, on the tab for the open one and for Changes and Worktrees in a session pane). The drag, the drop and a failed save move it no further. An Escape that ends a drag never reaches the pane content, a terminal included.
- Besides Escape and a cancelled pointer, a window that loses focus or a strip that goes away ends the drag without a change.

**Menu**
- The shared context menu (`src/renderer/ui/Menu.tsx:84-99`), named "<Tab> tab options", with "Move left" and "Move right", no letter keys and no "..." button (no room in the strip). At the pointer on right-click, under the tab for ContextMenu / Shift+F10. Strip: `src/renderer/ui/Tabs.tsx:47-60`, `src/renderer/shells/SidePane.tsx:85-99`; today's tab look: `src/renderer/styles/controls.css:99-161`.
- The keyboard opens the menu on the focused tab, which is the open one, since arrowing opens a tab. From pane content the user returns with Shift+Tab; a terminal takes Tab, so there the strip is reached by Tab from the controls before the pane. No new shortcut.
- Opening the menu or moving a tab does not change which tab is open. Esc returns focus to the tab.
- After a menu move a visually hidden polite status says "<Tab> tab moved, position <n> of <count>", counted among the visible tabs, also when the same text repeats. A drag announces nothing.

**States**
- The order is read once at app start. A strip drawn before the read ends keeps its place with the tab labels not yet shown, then shows them in the stored order, so no tab jumps. If the order cannot be read, the default order shows with no message.
- A failed save puts the last saved order back, leaves focus on the element that has it and shows the toast "Could not save the tab order: <reason>", with no Retry: the user moves the tab again.

New UI text goes into `STRINGS`.
