---
id: 014-session-archive
title: Session archive
status: todo
type: feature
depends: [004-projects-and-workspaces, 005-tmux-session-backend, 006-terminal-view-and-session-actions, 010-cursor-status-adapter, 013-usage-collection-and-pricing]
relates: [015-cost-presentation]
tracker:
ui: true
---

# Session archive

## Abstract

Users delete sessions and workspaces they are done with, but still want their cost history. This feature makes deleting a session or workspace a soft delete into an archive (process ended, metadata and usage kept), hides archived items from the tree, and adds a separate, confirmed hard delete for a whole project including its history.

## Requirements

- Delete session: ends the process if running (005), sets `deleted_at`, keeps metadata and usage records.
- Delete workspace: soft-deletes the workspace and all its sessions the same way, after a confirmation listing running sessions.
- Archived items are hidden in the tree by default and visible in project details and cost reports (015).
- Usage records keep denormalized project, workspace and session names, so reports stay readable after deletion (fields owned by 013).
- Hard delete of a project: separate action with a confirmation that names the project and states that history is removed; ends all its sessions, removes the project, its workspaces, sessions and usage records, and removes the app's entries from the project's `.cursor/hooks.json` after a second consent (010).
- When a session ends (exit, end, delete), the app stores its last scrollback (`capture-pane -e -p -S -`) with the session, limited to 5 MB per session; above the limit the oldest lines are dropped. Archived and ended sessions show this scrollback read-only in project details. Storage: table `session_output`, one row per session, column `body` TEXT (the scrollback with ANSI codes) and a `truncated` flag set when older lines were dropped.
- On delete, the tmux session is removed after the scrollback is stored.
- The Archive list in project details also lists ended sessions that are not yet archived, with their status text; selecting one shows its stored output.

## Acceptance criteria

- Deleting a running session ends its process (not in `tmux ls`) and removes it from the canvas and from the workspace's session count; its usage records remain and still count in project totals with archived items.
- Deleting a workspace removes it from the tree and its sessions from the canvas; their records remain.
- Archived sessions and workspaces are listed in project details.
- An ended session that is not yet archived is listed in the Archive list with its status text; selecting it shows its stored output read-only.
- Hard delete asks for confirmation; after it, no rows for that project remain and the app's Cursor hook entries are gone while other entries in that file are unchanged.
- Declining the hooks consent during hard delete keeps the file unchanged and still deletes the project.
- After a session is deleted, its stored scrollback (with colours) is shown read-only in project details and accepts no input.
- A session whose history exceeds 5 MB stores at most 5 MB, keeping the newest lines and dropping the oldest.
- UX: "Delete session…", "Delete workspace…" and "Delete project…" are the last item in their menus, after a separator, text-labelled, and absent from the open-view bar.
- UX: The session delete dialog's initial focus is "Cancel"; its destructive button is "Delete session"; the text says the session moves to the archive and cannot be restored.
- UX: The workspace dialog lists running session names (max 10, then "and <k> more") and omits the list when none run.
- UX: The hard-delete dialog names the project, states history and stored output are removed and it cannot be undone; "Delete project permanently" stays disabled until the project name is typed exactly.
- UX: During deletion the dialog buttons are disabled with progress and aria-busy; on failure a Banner states the reason and the dialog stays open with "Try again".
- UX: A hard-delete failure leaves the project in the tree and the Cursor hooks file unchanged.
- UX: After a successful hard delete, the 010 D11 removal dialog opens once per hooks file that still holds app entries, titled "File <i> of <n>", each with its own consent; "Keep entries" or a write failure does not bring the project back.
- UX: No Restore or Undo control appears in menus, dialogs, toasts or the archive list.
- UX: After a delete, focus lands on the next sibling (else previous, else parent), a polite live region announces it, and the toast offers "Open project details".
- UX: Deleted sessions and workspaces are absent from tree, canvas and 011 counters at once; remaining tiles move up in grid order.
- UX: Project details opens from the project node menu, the project header button and the 006 D15 button; focus moves to its heading and returns to the trigger on Back.
- UX: The Archive section is listed regardless of the 015 "Include archived" filter (the filter affects only cost totals and breakdown), grouped by workspace, with name, harness, status text and deletion date.
- UX: Selecting an archived session shows its stored output read-only with colours; the pane has no input, typing does nothing, and text can be selected and copied.
- UX: "Older output was dropped (limit 5 MB)" appears only for sessions whose output was truncated.
- UX: The archive list and the viewer each have loading, empty and error (Banner with "Retry") states; a session without stored output shows "No stored output for this session." with a reason.
- UX: Below 720 px the archive list and the viewer are stacked, with "Back to list" in the viewer.
- UX: All interactive elements are native buttons, at least 24 px, with visible focus; status is text, not colour only.

## Architectural decisions

- Soft delete with `deleted_at`, not a separate archive table (requirements.md §8).
- Restore from archive is not in v1 (not stated in requirements.md).
- Scrollback is captured from the dead pane kept by `remain-on-exit` (natural exit or End session, which stops only the process, 005), and on delete before the tmux session is removed; a session whose tmux session no longer exists (tmux kill-session, server kill or reboot) is `lost` (005) and has no scrollback to store (Q3, open-risks.md pt 9).

## UX/UI decisions

- Actions and wording. Menu items last in the menu after a separator, destructive by token and text, each with "…": "Delete session…" (tile menu), "Delete workspace…" (workspace node, frame header menu), "Delete project…" (project node). No Delete key or chord. Not added to the open-view bar (006 D6 keeps End session only); deleting an open session from the tile menu closes the view first. Session and workspace delete are soft ("moved to the archive"); only "Delete project…" is permanent.
- Delete session dialog. "Delete session "<name>"?". Running: "This stops the process and moves the session to the archive. Its cost history is kept and its output stays readable in project details. It cannot be restored in this version." Ended or lost: same without the first sentence. Buttons: "Cancel" (initial focus), "Delete session" (destructive). While deleting: both disabled, "Deleting…", aria-busy. Failure: Banner role="alert" "Could not delete "<name>". <reason>. The session was not changed." with "Try again"; dialog stays open. Success: dialog closes, toast (role="status") ""<name>" moved to the archive" with action "Open project details".
- Delete workspace dialog. "Delete workspace "<name>"?". Body: "<n> running sessions will be stopped:" with their names (up to 10, then "and <k> more"), omitted when none run. Then: "The workspace and its <m> sessions move to the archive. Cost history is kept and output stays readable in project details. It cannot be restored in this version." Buttons "Cancel" (initial focus), "Delete workspace" (destructive). Failure: "Could not delete "<name>". <reason>. Sessions already stopped stay stopped and keep their output." Toast: ""<name>" and its <m> sessions moved to the archive".
- Hard delete dialog and flow. "Delete project "<name>" permanently?". Counts load first ("Counting…" skeleton, aria-busy; error Banner "Could not read project data. <reason>" with "Retry", destructive button disabled). Body: "This stops <n> running sessions and permanently removes the project, <w> workspaces, <s> sessions (<a> archived), their stored output and all cost history. This cannot be undone." Field "Type the project name to confirm" (exact, case-sensitive, surrounding spaces ignored); "Delete project permanently" (destructive) disabled until it matches; Enter submits only when it matches. "Cancel" is initial focus. Also reachable from the project details top bar. Order: 1) confirmation; 2) end running sessions (each stores its scrollback first, 005); 3) delete all rows in one transaction; 4) dialog closes, project leaves the tree, toast "Project "<name>" deleted"; 5) for each Cursor hooks.json still holding app entries, the 010 D11 dialog opens one file at a time, heading "File <i> of <n>", separate consent each. Paths kept in memory from step 1. Failures: step 2: Banner "Could not stop <k> of <n> sessions. <reason>. The project was not deleted." with "Try again" (stopped sessions stay stopped, output kept). Step 3 rolls back: "Could not delete the project. <reason>. Nothing was removed." with "Try again". Step 5 failure or "Keep entries" never undoes the deletion; toast "Project deleted. Status hooks in <path> were left in place."
- Undo and restore. None in v1: no Restore or Undo control in menus, dialogs, toasts or the archive list. Every delete confirms and says it cannot be restored. Toasts offer only "Open project details".
- Focus and announcements. Tree delete (workspace or project node): focus to next sibling node, else previous, else parent. Canvas delete: next tile in canvas order, else previous, else the frame. Open view of the deleted session closes to the canvas, same rule. Deleted workspace's frame disappears; other frames do not move; remaining tiles move up in grid order. Polite live region: ""<name>" moved to the archive" / ""<name>" deleted". Archived items leave tree, canvas, 011 aggregates, unread markers and 007 counts at once.
- Project details. Opens in the right viewport (tree stays), 40 px top bar: "Back to canvas", project name (h1, truncated, tooltip), spacer, "Delete project…" (destructive). Entry points: project node menu "Project details", project header button "Project details", 006 D15 button (opens with that session selected). Focus moves to the h1 (tabindex -1), returns to the trigger on Back. Content: (1) cost region reserved for 015 (total, breakdown, filter "Include archived", default off), empty until 015; (2) "Archive" section, always visible and independent of that filter; two columns above 720 px (list 320 px, viewer fills the rest), stacked below 720 px (selecting a row replaces the list with the viewer and "Back to list"). No tabs.
- Archive list. Grouped by workspace. An archived workspace is a non-interactive group heading "<name> (archived workspace)" with its date; its sessions under it. A session archived on its own is listed under its live workspace heading. Each session is one native button "<name>, <harness>, <status text>, deleted <date>" (exited (<code>), killed, lost; text, not colour only). Selected row: aria-current plus a marker. Date short local date and time, full ISO in tooltip. Newest deletion first. A 56 px slot per row reserved for 015 cost. Ended, not-yet-archived sessions are also listed, under their live workspace heading, with their status text and "ended <date>" instead of "deleted <date>"; selecting one shows its stored output. "Open project details" in the 006 D15 view opens this list with that session selected.
- Stored output viewer. Right pane titled with session name and a meta line (harness, status text, ended date, stored size). Read-only region (role="region", name "Stored output of <name>", tabindex 0, scrollable), no input, no caret; monospace; colours via the shared ANSI renderer (006 D3), terminal background token; selectable and copyable. When older lines were dropped: info line "Older output was dropped (limit 5 MB). Showing the newest lines." (needs a truncated flag from storage). Large output renders in chunks. No search in v1. States: loading "Loading output…" (aria-busy); none selected "Select a session to view its output."; no stored output "No stored output for this session." with reason ("It was lost before its output could be stored." for lost; for lost the 006 thumbnail is shown below with "No full output was stored for this session."); error Banner "Could not load output. <reason>" with "Retry".
- Archive states. Loading: skeleton rows, aria-busy. Empty: "Nothing archived yet. Deleted sessions and workspaces appear here with their output." Error: Banner "Could not load the archive. <reason>" with "Retry". The list updates when a delete completes while the page is open.
- Accessibility. Dialogs trap focus, Esc = Cancel, focus returns to trigger (or per the focus rule when gone), bodies via aria-describedby; failures role="alert", success role="status". Native buttons, targets at least 24 px (28 preferred), visible focus, contrast 4.5:1, tokens only. Viewer colours from harness output, surrounding text from tokens. Strings centralised, no i18n library.
- Reuse. Button, Dialog, Badge, Banner, Field (003), Tree (004), toast (004/006), shared ANSI renderer (006), 010 D11 HooksDiff in "Remove" mode. New feature components (not shared): DeleteSessionDialog, DeleteWorkspaceDialog, DeleteProjectDialog, ProjectDetailsView, ArchiveList, StoredOutputViewer. Tabs not used.
