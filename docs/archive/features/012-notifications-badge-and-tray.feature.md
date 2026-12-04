---
id: 012-notifications-badge-and-tray
title: Notifications, badge and tray
status: done
type: feature
depends: [006-terminal-view-and-session-actions, 007-background-run-and-app-exit, 011-status-display-aggregation-and-unread]
relates: [002-packaging-and-signing, 016-agent-session-orchestration]
tracker:
ui: true
---

# Notifications, badge and tray

> **WiP (Linux):** Linux support is deferred (user decision 2026-12-04): its requirements and criteria in this task, including the Ubuntu 24.04 release criterion, are not tracked as open work until the topic is taken up again. Requirements and code are unchanged.

## Abstract

Agents work while the user is elsewhere, so the app must call the user back when a session needs them. This feature adds desktop notifications on status changes, a dock/launcher badge with the number of sessions needing attention, and a tray icon with the overall state and quick jumps to sessions.

## Requirements

- Desktop notification when a session moves to `needs_input`, `idle` or `error` while the user is not viewing that session. Each of the three statuses can be turned on or off in settings (default: all on; stored in the 001 `settings` table).
- Child sessions (016): once 016 exists, a child session of an orchestrator raises no Idle notification, because its orchestrator is woken instead; Needs input and Error notify as for any session. Badge and tray count children as any session.
- Clicking a notification opens the app on that session.
- Badge on the dock icon (macOS) / launcher (Linux) shows the number of sessions needing attention: `needs_input`, `error`, or unread `idle`.
- Tray icon shows the aggregated state (same aggregation as 011) and a menu listing sessions needing attention; choosing one opens it. It replaces the minimal Linux tray from 007 and is also present on macOS.
- Notifications require a signed build on macOS; ad-hoc signing (002) is sufficient.

## Acceptance criteria

- A hidden session going to `needs_input` raises one notification; the same change in the visible session raises none.
- Turning off `idle` notifications stops them for `idle` and keeps `needs_input` and `error`.
- A hidden child session (016) moving to `idle` raises no notification and still counts in badge and tray when unread; moving to `needs_input` raises one.
- Clicking the notification shows the session's terminal.
- The badge count equals the number of sessions in `needs_input`, `error` or unread `idle`, and updates when one is viewed or changes status.
- The tray menu lists exactly the sessions needing attention and opens the chosen one.
- On the ad-hoc signed macOS build, notifications are shown (not `failed`).
- After an app restart, a session going from `unknown` to `idle` raises no notification; one going from `unknown` to `needs_input` or `error` raises one.
- Release criterion (Q5, Q6): manual, by the user, before the first release: notification, badge and tray verified on a live Ubuntu 24.04 desktop (GNOME needs the AppIndicator extension for tray).
- UX: Settings has a section "Notifications" after General with a fieldset "Notify me when a session needs me" holding native checkboxes "Needs input", "Idle", "Error", all checked by default, each with a description linked by aria-describedby.
- UX: A checkbox change is saved at once with no Save button; on failure it reverts and shows "Could not save this setting. Try again."; with all three off, "All notifications are off. The badge and the tray still update." is shown.
- UX: Unchecking "Idle" does not change the badge count or the tray list.
- UX: No notification is raised for a session open in the viewport with the window focused; the same session raises one when the window is blurred or the session is not open.
- UX: Notification titles are "<session name> needs input", "<session name> is idle" and "<session name> has an error", with a one-line body of at most 120 characters and no terminal text.
- UX: Clicking a notification or a tray session item shows and focuses the window and opens that session's terminal in the viewport; a missing session opens the canvas with the toast "That session is no longer available."
- UX: More than 3 transitions within 2 s produce one notification "N sessions need you" whose click opens the canvas.
- UX: The badge shows the 011 attention number, is cleared (no "0") at 0, and on Linux without badge support the window title shows "(<n>) <app name>".
- UX: The tray icon has five shape-distinct variants (default, working, idle unread, needs input, error) and a tooltip with the 011 counters text; macOS shows the count as text while above 0.
- UX: The tray menu shows a disabled header "<n> sessions need attention" / "No sessions need attention", then one item per attention session as "<session name> (<workspace>) — <status label>", then "Show window" and "Quit"; "Quit" opens the 007 Quit flow. This supersedes the 007 criterion requiring exactly "Show window" and "Quit".
- UX: When delivery fails on macOS or is unavailable on Linux, Settings > Notifications shows the matching Banner ("Open System Settings" on macOS; "Copy" of the install command on Linux); no modal appears.
- UX: On Linux, Settings > Notifications shows "No tray icon? On GNOME, turn on the AppIndicator extension."
- UX: "Send test notification" is disabled and aria-busy while sending and reports the result in a role="status" line.
- UX: All new controls are keyboard-operable with a visible focus ring, targets are at least 24 px, colours come from tokens, and no state is conveyed by colour alone.

## Architectural decisions

- Counts come from the 011 aggregation service in main, one source for tree, badge and tray.
- Open risk (not a blocker): Linux notifications, badge and tray visibility were not verified on a live desktop, only in a container (brainstorming/open-risks.md pt 3, brainstorming/poc-prompt.md pt 11 covers macOS only). Covered by the release criterion: manual, by the user, before the first release (Q6); it does not block implementation or review of this task.

## UX/UI decisions

- Where. New section "Notifications" in Settings, directly after General (007), same navigation pattern as 003/007 (no tabs, no Save button, saved immediately). General untouched.
- Settings fieldset. Heading "Notifications". One native fieldset, legend "Notify me when a session needs me", three native checkboxes, all checked by default, each with a description linked by aria-describedby: "Needs input" — "An agent is waiting for your answer or approval."; "Idle" — "An agent finished and is ready for your next prompt."; "Error" — "An agent reported an error." Note under fieldset: "Notifications appear only for sessions you are not looking at. The badge and the tray icon are always on and do not depend on these settings." A change is saved at once; on failure it reverts and shows "Could not save this setting. Try again." When all three are off, info line (role="status"): "All notifications are off. The badge and the tray still update."
- Test button. "Send test notification" (shows a notification "Test notification" / "Notifications work."). Result line (role="status"): "Test notification sent." or the failure message. Disabled and aria-busy while sending.
- When a notification fires. On a transition of a session into Needs input, Idle or Error while it is not Visible (011: open in viewport AND window focused), and the matching checkbox is on. Once per transition, no repeat for the same status. No notification for "Maybe needs input". No Idle notification for a child session (016); Needs input and Error do notify. Transitions out of Unknown after app restart do not notify for Idle (Needs input and Error do). More than 3 transitions within 2 s collapse into one notification "N sessions need you" (body "Open the app to see them."), whose click opens the canvas.
- Notification content. No custom sound, no silent flag (OS setting rules). No action buttons. No terminal text. Needs input: title "<session name> needs input"; body: adapter reason when given (e.g. "Cursor is waiting for your approval."), otherwise "<project> › <workspace>". Idle: title "<session name> is idle"; body "Ready for your next prompt. <project> › <workspace>". Error: title "<session name> has an error"; body reason when given, otherwise "Open the session to see details." Body one line, max 120 characters with ellipsis. Titles use the 011 live-region wording.
- Click. Shows the window (restores if minimized or hidden, focuses it), selects project and workspace, opens the session in the viewport (006 D6), which clears unread (011). Session no longer exists: canvas opens with toast "That session is no longer available." Same for tray session items.
- Badge. Count = 011 attention number: sessions in Needs input (incl. "Maybe needs input"), Error, or unread Idle; each session once; a Visible session in these states still counts. 0 clears the badge (no "0"). Value from 011 aggregation in main (same as tree numbers). macOS: Dock badge. Linux: app.setBadgeCount where supported; where the call returns false, window title becomes "(<n>) <app name>" while n > 0, and tray tooltip and menu carry the count. Not affected by notification settings.
- Tray icon. Both platforms. Monochrome (macOS template image). Five shape-distinct variants by top 011 status: default (none below, also no sessions, idle, exited, unknown), working (activity dots), idle unread (check mark), needs input (bell), error (alert mark). macOS shows the attention number as text next to the icon while > 0. Tooltip: "<app name>" when no sessions; otherwise "<app name>: " + 011 counters text, e.g. "<app name>: 1 needs input · 2 working". Shape differences at 16–22 px are an open risk; tooltip and menu header carry the exact state.
- Tray menu (native, replaces 007 minimal menu). Top to bottom: (1) disabled header "<n> sessions need attention" (singular "1 session needs attention") or "No sessions need attention"; (2) separator, then one item per attention session in priority order (Needs input, Error, unread Idle), within a group most recent change first: "<session name> (<workspace>) — <status label>", labels in full ("Needs input", "Maybe needs input", "Error", "Idle, unread"), name truncated to 60 characters; no cap; choosing one runs Click behaviour; with none, the header covers it; (3) separator, "Show window", "Quit" (Quit goes through the 007 Quit flow). Menu rebuilds on change; never steals focus. Linux: clicking the tray icon opens or focuses the window (007).
- Permission / unsupported. Banner (003) at the top of Settings > Notifications, announced politely; checkboxes stay enabled (settings saved even when delivery fails). macOS, delivery failed or blocked: warning Banner "macOS is not allowing notifications from <app name>. Turn them on in System Settings > Notifications." with button "Open System Settings". Linux without working notification service (Notification.isSupported() false or delivery fails): warning Banner "Desktop notifications are not available. Install libnotify and a notification daemon, for example: sudo apt install libnotify-bin" with "Copy" button (as 003 tmux banner). Linux always: info line "No tray icon? On GNOME, turn on the AppIndicator extension." A delivery failure outside Settings shows no modal and no toast; badge and tray keep working.
- States. Loading: controls reserved, aria-busy under 003 loading state. Error loading: Banner "Could not load notification settings. <reason>" with "Retry". Empty: only the tray list ("No sessions need attention").
- Accessibility. Native fieldset, legend, checkboxes with labels; descriptions via aria-describedby; status lines role="status"; Banners polite; visible focus ring; targets at least 24 px; tokens only; strings centralised (no i18n library). Status never colour alone: tray variants differ by shape; tray items and notifications carry text labels. Notification text plain (title + one line). No animation. 011 live region unchanged and independent of notification checkboxes.
- Reuse. Button, Banner, native checkbox pattern, toast (003/004/006), 011 shared label/icon map and counters text. New feature components (not shared): NotificationSettings; main-process TrayMenu and NotificationContent builders. Tabs not used.
