---
id: 091-feature-new-session-takes-over-side-pane-layout
title: A new session takes over the side pane layout of the open session
status: todo
type: feature
depends: []
relates: [029-open-a-shell-from-a-session-workspace-or-project, 038-sidebar-session-naming-and-side-pane-ux-fixes, 062-feature-session-view-state-files-changes]
tracker:
ui: true
---

# A new session takes over the side pane layout of the open session

## Abstract

A new session always starts with the side pane closed and the harness full screen. When the user creates a session while another session's view is open, the new one should start with the same side pane setup, so the user does not rebuild it every time.

## Requirements

- Applies to every session the user creates while a session view is open (shortcut, button, dialog, palette, menu), also in another workspace or project. The open session is the source. Sessions started by agents, and sessions created with no session view open, are unaffected.
- The new session takes over from the source: pane shown or hidden, selected tab (also when hidden), mode (split or full view) and width.
- Source pane shown as full view: the new session shows the pane in split, with split as its own mode.
- When the window is too narrow for split (the pane would be drawn as full view), the new session starts with the pane hidden and the harness visible.
- When the new session works in the same directory as the source, it also takes over the expanded folders in Files and Artifacts and the expanded files in Changes, from the source's own directory view. Paths that no longer exist are skipped.
- Not taken over: file or artifact preview, chosen worktree.
- Keyboard focus in the new session stays on the harness.
- The source session's layout and view state do not change, and later changes in either session do not affect the other.

## Acceptance criteria

- Source in split with each tab kind selected: the new session opens with the pane shown, the same tab, mode and width.
- Source pane hidden: the new session opens with it hidden; showing it gives the source's tab, mode and width.
- Source pane shown in full view, wide window: the new session shows the harness and the pane side by side. Narrow window: harness only.
- Same directory: the expanded folders and Changes files match the source. Different directory: none are taken over.
- No preview is open and no worktree is chosen in the new session.
- Both creation paths (quick start and the New session dialog) behave the same.
- Created with no session view open: default layout, as today.
- The taken-over layout survives leaving the session and restarting the app.
- UX: typing right after creation goes to the new session's harness.
- UX: with Terminal as the taken-over tab and the pane shown in split, typed text goes to the harness, not to the pane's shell, also after both have finished loading.
- UX: right after creation, the close-view shortcut leaves the session view instead of hiding the pane.
- UX: focus moved by the user while the new view is loading stays where the user put it.
- UX: creating a session with a taken-over pane shows no new message, toast or screen reader announcement about the layout.
- UX: a taken-over tab with nothing to show (for example Changes outside a repository) stays selected and shows its existing empty state.
- UX: after a narrow-window creation, widening the window does not show the pane.

## Architectural decisions

- The layout is copied once, at creation, into the new session's own stored layout. No link to the source and no new app-wide setting.
- Expansion state is copied in the in-memory view store (062) and is not persisted, as today.
- The "Replace always starts on the harness" rule (029) is unchanged for entering existing sessions.
- Renderer only: no change to the session start contract, database or harness launch.

## UX/UI decisions

- Focus: after creation, keyboard focus and the focus region are on the harness, whatever tab is taken over and in whatever order the harness terminal and the pane content become ready. The pane content, the shell terminal included, does not take focus. If the user moves focus while the view is still loading, it is not pulled back. Reason: the user creates a session to type to the harness.
- Feedback: no new UI text, toast, hint, screen reader announcement or setting; the existing announcements stay as they are. Reason: the result is visible and repeats what the user already had on screen.
- Tab content: the taken-over tab is kept when it has nothing to show in the new session; the pane shows that tab's existing loading, empty or error state, with no switch to another tab. Reason: a predictable layout.
- Narrow window: a pane that starts hidden stays hidden when the window gets wider, until the user shows it. Reason: the layout does not move while the user types.
- Expansion: only what is expanded is taken over; selection and scroll position start as in a newly opened view. Paths that no longer exist are skipped silently.
