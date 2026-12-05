---
id: 022-global-search-in-the-command-palette
title: Global search in the command palette
status: done
type: feature
depends: []
relates: [018-keyboard-shortcuts, 004-projects-and-workspaces, 006-terminal-view-and-session-actions, 011-status-display-aggregation-and-unread, 014-session-archive, 019-archive-and-restore-projects-and-workspaces, 021-session-auto-name-from-first-prompt]
tracker:
ui: true
---

# Global search in the command palette

## Abstract

Users need to find any workspace or session regardless of which project is active on the canvas. The 018 command palette already searches sessions, workspaces and projects of all projects, so this task extends it instead of adding a second search: picking a result lands on the right frame, archived sessions and status words become searchable, session rows show their status, and a visible Search button in the sidebar makes the palette discoverable without knowing the chord.

## Requirements

Reused as is (no change): palette field, grouping, ranking, keyboard model, states and actions (018); cross-project tree load (018 `loadTree`); open session view and the lost-session view (006, 006 D15); frame centre and focus on selection (004); status labels and icons (011); project details Archive tab and stored output dialog (014, 019); session names from the first prompt (021).

New or changed:

1. Workspace result. Enter (or click) on a workspace shows its project's canvas, selects the workspace, centres its frame and focuses it, the same as selecting the workspace node in the tree (004). This also works when the workspace belongs to a project other than the current one, including when that project's workspaces are still loading.
2. Session result. Enter on a live or ended session selects its project and workspace, centres the workspace frame on the canvas behind the view, and opens the session (006). A lost session shows the 006 D15 view. Back to canvas returns focus to the session's tile, which is visible.
3. Archived sessions. With a non-empty query the palette also matches archived sessions (014) of non-archived projects, in a group "Archived sessions" shown last, below every other group. Context: "<project> / <workspace>". Enter opens project details of that project on the Archive tab with the session selected and its stored output in the 019 dialog (the 006 D15 entry path). With an empty query the group does not appear. Sessions of archived projects (019) are not listed (they have the Archived projects page); archived workspaces and projects are not listed (018).
4. Status matching. Each query word may match the session name, the context or the session's status label from the 011 label map (Starting, Working, Idle, Needs input, Maybe needs input, Error, Exited, Status off, Unknown). "needs input" also matches "Maybe needs input". The word "unread" matches unread sessions (011). Archived sessions match by their final status text (exited, killed, lost). Matching stays case-insensitive and every word must match somewhere (018 rule).
5. Status in session rows. Every session row (Needs input, Sessions, Archived sessions) shows the 011 status badge on the right, as 018 required. Unread sessions show the 011 unread marker. Status is never colour only.
6. Sidebar Search button. The sidebar header "Projects" gets an icon button "Search" (magnifier) next to "+". It opens the palette; after the palette closes focus returns to the button. Tooltip "Search (<palette chord>)" for the current platform (⌘K on macOS, Ctrl+Shift+K on Linux), from the 018 shortcut map. No text field in the sidebar.
7. Loading and failure. The archived sessions load with the rest of the palette data: skeleton while loading; on failure the existing "Some results could not be loaded." with Retry, and loaded results stay usable (018 states).

## Acceptance criteria

- Picking a workspace of another project in the palette shows that project's canvas with the workspace's frame centred, selected and focused, also right after app start.
- Picking a workspace of the current project whose frame is off screen centres and focuses that frame.
- Picking a session of another project opens it; after Back to canvas the canvas shows that project with the session's frame centred and focus on its tile.
- Picking a lost session shows the 006 D15 view ("This session ended and has no live terminal.") with focus on "Back to canvas".
- Typing part of an archived session's name lists it under "Archived sessions", last; Enter opens that project's details on the Archive tab with the session's stored output in the dialog.
- With an empty query no archived session is listed; sessions of an archived project are never listed.
- Typing "needs input" lists sessions in "Needs input" and in "Maybe needs input" status and no others; typing "error" lists sessions with status Error; typing "unread" lists unread sessions; typing a word plus a status word (for example "api working") narrows to sessions matching both.
- Each session row shows its 011 status badge with text; an unread session shows the unread marker.
- The sidebar "Search" button opens the palette with focus in its field; Esc returns focus to the button; its tooltip shows the palette chord of the current platform.
- When loading archived sessions fails, the palette shows "Some results could not be loaded." with Retry and the other results still open.
- UX: The sidebar header shows an icon button with the accessible name "Search" before "+", with the same size and focus ring as "+".
- UX: Hovering or focusing the Search button shows the tooltip "Search (⌘K)" on macOS and "Search (Ctrl+Shift+K)" on Linux.
- UX: Activating the Search button with Enter or Space opens the palette with focus in its field; Esc returns focus to the button.
- UX: Every session row in "Needs input", "Sessions" and "Archived sessions" shows a status badge with a text label on the right; an unread session also shows the unread marker; no status is shown by colour alone.
- UX: The accessible name of a session result includes its status text (and "unread" when applicable).
- UX: "Archived sessions" is the last group, shows only with a non-empty query and at least one match, and each row shows "<project> / <workspace>" and its final status text.
- UX: After picking a workspace or session result, the target frame is centred once its project's frames have loaded, with no jump to a wrong position.
- UX: While archived sessions load, the skeleton rows show; if the load fails, "Some results could not be loaded." and "Retry" show and the other results stay selectable.
- UX: The palette shows no filter chips and no new always-visible control other than the sidebar Search button.

## Architectural decisions

- Extend the 018 palette, no second search mechanism (user decision Q1): one matcher and one result model keep search consistent.
- Archived sessions only with a query and in the last group (Q2), so the default palette stays focused on live work.
- Status matching uses the existing 011 label map, no `status:` filter syntax (Q3); the 018 groups already filter by type.
- Visible Search button in the sidebar (Q4). Deliberate change to done task 018: its "No new always-visible control" decision is replaced by this one button; the first-run hint stays.
- Sessions of archived projects are out of the palette (Q5): the 019 Archived projects page owns them.
- Workspace and session results reuse the tree selection path (centre and focus, 004), not a parallel implementation; centring must wait until the target project's frames are loaded.
- New IPC only if no existing call gives archived sessions or unread state across projects; reuse `projects.archiveList` and the 011 status summary first.

## UX/UI decisions

### Search button (sidebar)
- The sidebar header "Projects" gets an icon-only button before "+": magnifier icon, accessible name "Search". Same size, hit target (at least 24x24), hover state and focus ring as "+". Reason: both are header actions of one kind; the existing pattern stays.
- Tooltip "Search (⌘K)" on macOS, "Search (Ctrl+Shift+K)" on Linux, taken from the 018 shortcut map, not hardcoded. Shown on hover and on keyboard focus.
- Click or Enter/Space opens the palette with focus in its field. When the palette closes (Esc, outside click, or a result that stays on the canvas), focus returns to the button. When the picked result moves focus to a tile or terminal, focus goes to that target.
- The palette chord and the first-run hint stay. No text field in the sidebar.

### Rows and status
- Session rows in "Needs input", "Sessions" and "Archived sessions" use the 018 row (32 px, icon, name, muted context). The 011 StatusBadge (icon and text label) sits on the right; the 011 unread marker next to it. Status is never colour only.
- The accessible name of a session option includes its status and "unread" when applicable, for example "api-refactor, Project / Workspace, Needs input, unread".
- Workspace and project rows have no badge (018).
- Reuse StatusBadge and the 011 labels (src/renderer/status/StatusBadge.tsx); no new colours or tokens.

### Archived sessions group
- Only with a non-empty query and at least one match; always the last group, below Actions (the 018 "best group first" order does not apply to it).
- Row: archive icon, session name, muted context "<project> / <workspace>"; on the right the final status (Exited, Killed, Lost) as a neutral text badge, no live-status colours, no unread marker.
- Enter or click closes the palette and opens project details on the Archive tab with the session selected and its stored output in the 019 dialog. Closing the dialog returns to the Archive tab with focus on the session row (014/019).
- Inside the group the 018 order applies: name start, word start, other. No count in the heading.

### Matching and empty state
- Each query word may match the name, the context or the status label (011 map), case-insensitive; "unread" matches unread sessions. No filter chips, no "status:" syntax (Q3).
- No highlight of a matched status word; the badge already shows it.
- "No results for "<query>"." stays as in 018. Actions stay searchable.

### Result targets
- Workspace: closes the palette, shows that project's canvas, selects the workspace, centres and focuses its frame. While the project loads, its existing loading state shows and centring happens once frames are loaded; no extra message.
- Session: the canvas is prepared behind the view (project, workspace frame centred), then the session opens with focus in the terminal. A lost session shows the 006 D15 view with focus on "Back to canvas". Back to canvas shows the canvas with the frame centred and focus on the session's tile.
- The 018 keyboard model (Up/Down wrap, first row preselected, Esc, focus in the field) is unchanged.

### Loading and failure
- Archived sessions load with the rest of the palette data: 018 skeleton rows while loading; on failure the 018 message "Some results could not be loaded." with "Retry"; loaded results stay selectable; Retry reloads everything.
- If only archived sessions fail, the other groups show and the same single message appears; no per-group message.

### Components to reuse
CommandPalette (018), StatusBadge and unread marker (011), the sidebar "+" icon button, the 019 stored-output dialog and Archive tab, the 018 shortcut map for the tooltip.
