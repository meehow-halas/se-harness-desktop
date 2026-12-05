# Implementation prompt

## Goal

Per-status desktop notifications, attention badge and tray with quick jumps, fed by the 011 aggregation. Spec: `docs/archive/features/012-notifications-badge-and-tray.feature.md`.

## Order

1. Notification service on status transitions into Needs input, Idle or Error while the session is not Visible (011: open in the viewport AND window focused) and the matching setting is on. Once per transition; none for "Maybe needs input"; none for Idle of a child session once 016 exists (expose the check so 016 can supply the child relation); after a restart, leaving Unknown does not notify for Idle (Needs input and Error do); more than 3 transitions within 2 s collapse into one "N sessions need you" whose click opens the canvas. Content: titles from the 011 live-region wording, one-line body of at most 120 characters, no terminal text, no sound or action buttons. Click shows and focuses the window and opens the session; a missing session opens the canvas with the toast "That session is no longer available."
2. Settings > Notifications (after General): three checkboxes saved at once in the 001 `settings` table, "Send test notification", permission / unsupported Banners, Linux AppIndicator hint.
3. Badge count = the 011 attention number (not affected by notification settings); 0 clears it; Linux without badge support uses the window title "(<n>) <app name>".
4. Tray icon (five shape-distinct variants) and menu (macOS and Linux), replacing the minimal tray from 007; "Quit" goes through the 007 Quit flow.
5. Tests for when a notification fires (including the Visible rule, the Unknown→Idle exception and the 2 s collapse) and the badge count; manual check on the signed macOS build. The live Ubuntu 24.04 check is a release criterion done by the user before the first release, not a blocker for this task (Q5, Q6).

## New dependencies

None expected.

## Existing code to reuse

- `brainstorming/poc/risk-tests/electron/notification.js` — notification on a signed build; reference only.
- `brainstorming/poc/risk-tests/linux/electron-main.js` — tray/badge calls on Linux.
- Aggregation (011), app lifecycle and tray (007).
- Button, Banner, native checkbox pattern, toast (003/004/006); 011 shared label/icon map and counters text. New feature components (not shared): NotificationSettings; main-process TrayMenu and NotificationContent builders.

## What not to change

- Aggregation rules in 011.
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
