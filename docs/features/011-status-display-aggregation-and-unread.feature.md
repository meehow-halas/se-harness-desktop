---
id: 011-status-display-aggregation-and-unread
title: Status display, aggregation and unread
status: todo
type: feature
depends: [004-projects-and-workspaces, 006-terminal-view-and-session-actions, 009-claude-code-and-omp-status-adapters, 010-cursor-status-adapter]
relates: [012-notifications-badge-and-tray]
tracker:
ui: true
---

# Status display, aggregation and unread

## Abstract

With many agents running, users need to see at a glance which ones need them. This feature shows each session's status on its canvas tile, aggregates statuses up to workspace and project with counters, and marks sessions as unread when their status or output changed since the user last looked.

## Requirements

- Each session tile shows its status (`starting`, `working`, `needs_input` including the "possible waiting" variant, `idle`, `error`, `exited` with exit code, `unknown`).
- Workspace and project nodes show the most urgent child status and counters, for example "1 needs input · 2 working".
- Aggregation priority: `needs_input` > `error` > `idle (unread)` > `working` > `idle` > `exited`. `starting` ranks with `working`; `unknown` ranks between `idle` and `exited`.
- `needs_input` is styled stronger than `idle`; both mean "user's turn".
- `idle` "may be out of date" (Q4, from 009 Q4 and 010 Q9): when an adapter sets `idle` after 60 s with no hook event and no tmux output change (`window_activity` unchanged; Q5: the one permitted use of tmux activity, as a guard that keeps `working`, never as a source of another status), the session shows the Idle Badge with "May be out of date" in the tooltip and accessible description (same suffix as the stale-updates state); it counts as `idle` in aggregation and unread.
- Unread: a session becomes unread when its status changes or new output arrives while its terminal is not visible; viewing it clears the mark. Unread propagates as a marker to workspace and project.
- Unread state persists across app restarts.
- Updates arrive live from the status store (009/010) without polling the renderer.

## Acceptance criteria

- A workspace with sessions in `working`, `working`, `needs_input` shows `needs_input` and counters "1 needs input · 2 working"; the project above shows the same top status.
- With one `idle` unread and one `working`, the workspace shows idle-unread; after viewing the idle session it shows `working`.
- Output arriving in a hidden session marks it unread; output in the visible session does not.
- A session set to `idle` with the "may be out of date" annotation shows Idle with "May be out of date" in its tooltip and accessible description, and aggregates as `idle` (Q4); a session whose tmux output keeps changing never gets that annotation and stays Working (Q5).
- Unread marks survive an app restart.
- The aggregation order is covered by a test that permutes child statuses.
- UX: Every spec status (starting, working, needs_input, possible waiting, idle, error, exited, unknown) renders with its own label and icon in the tile Badge; none relies on colour alone; Error has the label "Error" with an alert icon.
- UX: Needs input is a filled Badge with stronger weight than Idle; "Maybe needs input" is outlined with a dashed border; the tile header shows the short forms "Input" and "Input?".
- UX: Tile, open-view bar and frame header show the same status label for the same session; the tile accessible name reads "<name>, <status>" plus ", unread" when marked.
- UX: A workspace with working, working, needs_input shows the Needs input Badge and visible frame-header counters "1 needs input · 2 working"; the same text is in the node's accessible description; the project node shows the same top status.
- UX: A workspace node shows the session count (muted text after the name) and, separately in the status slot, the attention number (needs input + error + unread idle, hidden at 0); its accessible description contains both, e.g. "Workspace Alpha, 4 sessions, Needs input, 2 need attention; 1 needs input, 2 working; 1 unread".
- UX: The frame header status slot grows up to 176 px; the name truncates before the Badge, counters and cost slot; the cost slot stays 56 px.
- UX: With one unread idle and one working session the workspace top status is Idle with the unread dot; after the idle session is opened with a focused window it shows Working and no dot.
- UX: The unread dot has a text alternative ("unread" on a session, "N unread" on aggregates) and is shape-based, not colour alone.
- UX: Selecting a tree node, hovering, focusing a tile or seeing its canvas thumbnail does not clear unread; opening the session in the viewport with a focused window does.
- UX: Output arriving in the open session while the window is blurred marks it unread; it clears when the window regains focus with the session still open.
- UX: A status change causes no layout shift of name, cost or neighbouring tiles.
- UX: Before the first status update a restored session shows Unknown with the tooltip "Waiting for the first status update"; unread marks from before restart are visible immediately.
- UX: When status updates stop arriving, slots keep the last status with "May be out of date" in the tooltip and the info Banner appears without taking focus.
- UX: Transitions of a non-Visible session into Needs input or Error are announced once through a polite live region (batched at most every 2 s); no focus move, sound or toast.
- UX: Status tooltips open on keyboard focus and the same text is in the accessible name or description; slot targets are at least 24 px with a visible focus ring; colours come from tokens only.

## Architectural decisions

- Aggregation is computed in the main process and pushed to the renderer, so tray and badge (012) reuse the same numbers.
- "New output" is detected from the PTY data stream of attached clients and from tmux for detached sessions; the exact mechanism is the Implementer's, but it must not use tmux activity heuristics as a status source.

## UX/UI decisions

- **Status Badge (one component, all places).** Reuse Badge (003): height 20 px, icon 14 px + text 12 px, tokens only. Labels, icons, tooltips from 010 D8 and 007: Starting (hourglass), Working (activity), Idle (check-circle), Needs input (bell, filled, stronger weight than Idle), Maybe needs input (outlined bell, dashed border), Error (alert-circle, filled, tooltip carries the reason when the adapter gives one), Exited (muted, tooltip "Exited with code <n>"), Status off (slashed circle), Unknown (muted, tooltip "Waiting for the first status update"). Icons static, with text alternative; no spin or pulse.
- **Tile header.** Badge in the 32 px header right of the name, max 88 px, name truncates first. Needs input and Maybe needs input use short forms "Input" and "Input?"; other labels in full. The tile stays one primary button; the status tooltip is its accessible description (aria-describedby). Accessible name "<name>, <status>" plus ", unread" when marked. Footer (lifecycle) unchanged (006 D2).
- **Open view bar.** After the harness Badge, the same Badge in full-text form (no short form), plus reason text for Needs input or Error as plain text when present. Ended session: "Exited (<code>)" or "killed" (006 D14).
- **Aggregation (workspace node, project node, frame header).** Top status by priority needs_input > error > idle(unread) > working (starting ranks with working) > idle > unknown > exited, shown as the same Badge plus counters. When the only needs-input children are possible-waiting, the top Badge is "Maybe needs input" / "Input?". Counters: non-zero segments in priority order, separated by " · ": "N needs input", "N error", "N unread", "N working", "N idle", "N unknown", "N exited" (starting counted as working). Example: "1 needs input · 2 working". Frame header status slot is flexible, up to 176 px (changes 004 D21; name truncates first; cost slot 56 px unchanged); shows the Badge and counters as visible text, up to 3 segments then "+N more". The workspace node keeps two numbers, distinguished by position, look and label: the session count (004), muted, no background, after the name; and the attention number inside the 64 px status slot as one pill with the Badge icon, status weight and colour, hidden at 0. The unread dot stays left of the Badge. Attention = needs input + error + unread idle; unread in other statuses appears only in "N unread". Accessible description and tooltip are one sentence, e.g. "Workspace Alpha, 4 sessions, Needs input, 2 need attention; 1 needs input, 2 working; 1 unread" ("1 needs attention" for 1). Project node: the same without the session count part. The description matches the frame name in 004 D26. Node with no sessions: empty reserved slot, no "0".
- **Unread marker.** 8 px filled dot with 2 px surface-colour ring (shape, not colour only), left of the Badge on tile, frame header and tree nodes (workspace and project nodes only; there are no session nodes). Text alternative: visually hidden "unread" on a session, "N unread" on workspace/project (N = unread sessions in the workspace, archived excluded). Tooltip: "Unread: status or output changed since you last looked". Static. Name not bolded (bold marks selection, 004). Any status can be unread; only Idle gets the extra priority.
- **Clearing unread.** Marked when status changes or output arrives while the session is not Visible. Visible = session open in the viewport (006 D6) AND the app window has focus. Cleared when a session becomes Visible (opening it, or window regaining focus while it is open). Selecting a node, hovering, tile focus and the canvas thumbnail never clear it. While the window is blurred, new output in the open session marks it unread. No "mark all read" in this feature. Marks persist across restarts and show at once, with Unknown status until the first update (007).
- **Live updates.** In-place updates, no layout shift (reserved slots; frame header slot reserves its 176 px max once any session exists), no animation. One visually hidden polite live region announces only transitions into Needs input or Error of non-Visible sessions: "<session> in <workspace> needs input" / "<session> in <workspace> has an error"; batched at most once per 2 s; a batch of 3+ stays "3 sessions need input"; the workspace name is used only when the batch has one session. No sound, focus change or toast (012 owns notifications).
- **States.** Loading: slots reserved and empty under the 004 loading state (aria-busy); restored sessions show Unknown (007). Empty: no sessions, empty slot. Error: when status updates stop arriving, slots keep the last status with tooltip suffix "May be out of date" and a dismissible info Banner above the tree: "Status updates are not reaching the window. Restart the app if this continues." (role="status"; returns if it recurs). Cursor declined setup: "Status off" (010 D9), ranks as unknown in aggregation.
- **Accessibility.** Status never colour only; text contrast 4.5:1, icons and dot 3:1; status tokens defined once (needs-input, error, working, idle, muted), no hex literals; slot targets at least 24 px; visible focus ring on tile, node, slot; tooltips on focus and hover, never the only carrier, Esc closes; no motion; strings centralised (no i18n library).
- **Reuse.** Badge, Banner (003), Tree slots (004), tile header and bar slots (006). New feature components (not shared): StatusBadge, UnreadDot, AggregateSummary, all on one shared label/icon map. Tabs not used.
