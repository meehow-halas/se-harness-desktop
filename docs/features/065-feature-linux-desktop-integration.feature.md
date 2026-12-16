---
id: 065-feature-linux-desktop-integration
title: Linux desktop integration - background run, tray, launcher badge and notification banners
status: todo
type: feature
depends: [063-bug-unit-tests-green-on-macos-and-linux]
relates: [064-feature-linux-deb-packaging-and-runtime-dependencies, 066-feature-manual-linux-vm-test-desktop-integration]
tracker:
ui: true
---

# Linux desktop integration - background run, tray, launcher badge and notification banners

## Abstract

On Linux the app does not yet keep its core promise: closing the window quits the app, there is no tray icon and no badge, the first-close hint is never shown, and Settings > Notifications has none of the Linux banners. 007 and 012 specified this behaviour for Linux, but the code gates it on macOS (`src/main/main.ts:782`, `src/main/main.ts:917`, `src/renderer/settings/NotificationSettings.tsx:96`, `src/renderer/app/CloseHintDialog.tsx:15`). This task implements the Linux side of 007 and 012 on Ubuntu 24.04 GNOME (the target named in 064), so a user can close the window, leave agents working, and get called back by tray, badge and notifications. For engineers running the app on Ubuntu.

## Requirements

- R1 Background run (007 on Linux): closing the last window does not quit the app on Linux; sessions and status tracking continue. The app is reached again through the tray menu "Show window", a notification click, or by launching the app again (single instance, 001, shows the existing window). Quit happens only through the tray menu "Quit" or the command palette action "Quit SE Harness" (`src/renderer/projects/ProjectsView.tsx:1343`), both through the 007 Quit flow; there is no Quit shortcut on Linux (007).
- R2 First close on Linux (007): the one-time "Sessions keep running" dialog is shown on Linux too, with the 007 wording for Linux: "Closing the window does not stop your sessions. The app stays in the tray. To stop the app, use Quit in the tray menu." macOS keeps "dock" / "app menu".
- R3 Tray on Linux (012): the same tray as macOS: five shape-distinct variants, tooltip with the 011 counters text, the same native menu (header, attention sessions, "Show window", "Quit"), rebuilt on change. Linux differences:
  - The glyph is drawn white (opaque `#FFFFFF` pixels on transparent), because Linux has no template images and the GNOME top bar is dark in both light and dark themes (Q1).
  - No text next to the icon (`Tray.setTitle` is macOS only); the count is in the tooltip and the menu header.
  - The icon click follows the host: on GNOME with the AppIndicator extension a click opens the menu; "Show window" in the menu is the path to the window (Q2).
- R4 Launcher badge on Linux (012): the badge count (011 attention number) is set with `app.setBadgeCount(n)` (0 clears). When that call returns `false`, the window title is "(<n>) SE Harness" while n > 0 and "SE Harness" at 0. The renderer's `<title>` must not overwrite the fallback title while it is in use. macOS keeps the Dock badge and the tray title.
- R5 Settings > Notifications on Linux (012 UX decisions, copy as designed there):
  - When delivery failed or `Notification.isSupported()` is false (both are already `state.failed`, `src/main/notify/delivery.ts:33`): Banner (default info tone; `Banner` has only `info` and `error`, `src/renderer/ui/Banner.tsx:5`) with the sentence "Desktop notifications are not available. Install libnotify and a notification daemon." and below it the line "Install: `sudo apt install libnotify-bin`" with a "Copy" button that copies `sudo apt install libnotify-bin` (pattern of the tmux banner in `src/renderer/settings/HarnessesView.tsx:201-221`).
  - On Linux, in every state except the load-error state: info line "No tray icon? On GNOME, turn on the AppIndicator extension."
  - The macOS Banner and its "Open System Settings" button stay macOS only; the main-process handler `notificationsOpenSystemSettings` does nothing on Linux (it must not open an `x-apple.` URL).
- R6 Docs: `docs/guide/notifications.md` describes the Linux tray, badge fallback and banners and drops the "Unverified ... not done yet" line; `docs/guide/troubleshooting.md` adds: no tray icon (enable Ubuntu AppIndicators: `gnome-extensions enable ubuntu-appindicators@ubuntu.com`), window position not restored on Wayland (the compositor places windows; size is restored), and how to reach a running app with no tray (launch it again).

Linux status of the other platform-dependent parts (code reading, no change in this task; checked live in 066 / 067):

- Keep the system awake (007): `powerSaveBlocker` is cross-platform — works.
- System quit on logout or shutdown (007): `powerMonitor` `shutdown` is emitted on Linux — works.
- Notification click opens the session (012): Electron `Notification` `click` on Linux — works.
- Theme (017): `nativeTheme` follows the GTK / GNOME colour scheme — works.
- Single instance (001): `requestSingleInstanceLock` is cross-platform — works.
- Wayland vs Xorg: Electron 45 picks the native platform of the session; no switch is added (Q3).

## Acceptance criteria

- Unit tests (platform passed in, both `darwin` and `linux` cases, no reliance on the test machine's `process.platform`):
  - the app stays running after the last window closes on `linux` and on `darwin`;
  - the first-close hint is held and shown on `linux` (`holdsClose` with the Linux situation) and its text is the Linux wording; on `darwin` the macOS wording;
  - a tray is created on `linux` and on `darwin`; on `linux` every opaque glyph pixel is `#FFFFFF`, on `darwin` the image is a template;
  - on `linux`, `setBadgeCount` returning `false` with n = 3 sets the title "(3) SE Harness", then n = 0 sets "SE Harness"; returning `true` leaves the title alone; on `darwin` the Dock badge and tray title are set as before;
  - `notificationsOpenSystemSettings` on `linux` calls no `openExternal`.
- DOM tests of Settings > Notifications with the Linux platform (the component prop `isMac` set to `false`; Windows is not a target): the libnotify Banner appears when the state is failed and not otherwise, "Copy" writes `sudo apt install libnotify-bin` to the clipboard (a rejected write leaves the label "Copy" and throws no unhandled rejection), the AppIndicator line is present while loading and when ready and absent in the load-error state; with the macOS platform neither Linux element appears and the macOS Banner behaves as before.
- Existing 007 and 012 tests stay green on macOS and on the Linux CI runner.
- `docs/guide/notifications.md` and `docs/guide/troubleshooting.md` state what R6 lists.
- Live behaviour on Ubuntu 24.04 is checked by the manual plan 066, not here.
- UX: on Linux the first-close dialog "Sessions keep running" shows exactly "Closing the window does not stop your sessions. The app stays in the tray. To stop the app, use Quit in the tray menu." with the same Cancel / "Close window" buttons and focus behaviour as on macOS.
- UX: on Linux, when `state.failed` is true, the banner in the `role="status"` region shows the sentence "Desktop notifications are not available. Install libnotify and a notification daemon." and below it "Install: " followed by `<code>sudo apt install libnotify-bin</code>` and a "Copy" button; after a successful copy the label is "Copied" and stays so; the command appears once, in `<code>`, not in the sentence.
- UX: on Linux the line "No tray icon? On GNOME, turn on the AppIndicator extension." is a `<p className="help">` below the choices card (not a Banner), shown while loading and when ready, absent in the load-error state.
- UX: on Linux the Settings > Notifications elements named below do not mention macOS, System Settings or the dock: the notifications banner, the AppIndicator line, the help line "Notifications appear only for sessions you are not looking at..." and `ALL_OFF`; on macOS none of them mentions libnotify, the tray menu or AppIndicator (the macOS tray text in `ALL_OFF` / the help line is shared and stays neutral: "badge and the tray").
- UX: the Linux tray tooltip and menu header carry the same counters text as macOS, and the tray glyph is white (`#FFFFFF`) with its five variants still distinguishable by shape alone.
- UX: with the badge fallback in use the window title reads "(<n>) SE Harness" for n > 0 and "SE Harness" for n = 0, with no other text added.

## Architectural decisions

- Q1 White Linux glyph: GNOME's top bar is dark in both themes; a black glyph (today's alpha-only bitmap, `src/main/notify/trayIcons.ts:108`) would be invisible there. Other desktops with light panels are not supported targets (064 Q1).
- Q2 No custom left-click handling on Linux: StatusNotifierItem hosts (GNOME AppIndicator) open the menu on click and do not deliver `click` reliably; "Show window" in the menu is the documented path. This replaces "tray click opens or focuses it" of 007 on Linux.
- Q3 No `--ozone-platform` override: Electron's default (Wayland on Wayland sessions, X11 on Xorg) is kept; 066 tests both sessions.
- One platform decision point per behaviour, passed into pure functions (`src/main/lifecycle/closeHint.ts`, `src/main/lifecycle/quit.ts`, `src/main/notify/trayIcons.ts`) so both platforms are testable on either OS.
- Version: new Linux behaviour under `src/` is a minor bump; the Implementer proposes it and waits for approval, or extends the open unreleased entry if 064 already raised it (AGENTS.md "Versioning").

## UX/UI decisions

- D1 Close-hint dialog: the existing `CloseHintDialog` is reused unchanged in structure (title, one paragraph, Cancel, primary "Close window" with autofocus); only the paragraph text depends on the platform, chosen from the platform passed in. Reason: same flow on both systems, copy from 007; no new component.
- D2 Linux wording is the R2 sentence, with "tray" and "Quit in the tray menu" replacing "dock" and "app menu". Reason: the Linux user has no dock or app menu for this app; the words must name what they see.
- D3 Notifications banner (Linux, `state.failed`, which already includes "notifications unsupported"): reuse `Banner` with the default info tone, the same tone as the macOS banner it replaces in that slot. `Banner` has no warning tone and the tmux banner's error tone is for a blocked feature; here the tray, badge and sessions still work. Layout follows the tmux banner (`HarnessesView.tsx:201-221`): paragraph "Desktop notifications are not available. Install libnotify and a notification daemon.", then paragraph "Install: <code>sudo apt install libnotify-bin</code>" and a "Copy" Button. Differences from tmux, kept on purpose: info tone and `role="status"` (the existing region at `NotificationSettings.tsx:95`, polite) instead of `error` / `alert`; no new `Banner` tone is added. The macOS banner shares the slot and is never shown together with the Linux one.
- D4 Copy: success sets the label "Copied" and it stays until the banner unmounts, as in the tmux banner; the change of label is not announced separately, a deliberate choice since the command stays visible and the action is user-initiated. A rejected clipboard write is caught (`.catch(() => undefined)`): the label stays "Copy", the command stays visible and selectable in `<code>`, no toast. Reason: the command is the content, the button a convenience.
- D5 AppIndicator line: `<p className="help">` below the choices card, in the same fragment as the card, so it follows the existing structure: shown while loading and when ready, not in the load-error state (where the card is not rendered). Reason: a permanent hint, not a warning; a banner would read as a fault when the tray works; the line is static, so it needs no loaded data.
- D6 No new toggles, buttons or dialogs for tray, badge or background run on Linux. Reason: 007/012 define them as behaviour, not settings; the tray menu and the title fallback are the UI.
- D7 Tray: the menu content and order equal macOS (header, attention sessions, "Show window", "Quit"); no text beside the icon, count lives in tooltip and header. The white glyph keeps the five shapes of 012, so state is not conveyed by colour alone. Reason: a11y (colour independence) and parity.
- D8 Title fallback: only the numeric prefix changes; the renderer's `<title>` must not overwrite it while used (R4). When `setBadgeCount` returns `true` after an earlier `false`, the title returns to "SE Harness" and the fallback is off. Reason: the window title is the only badge a user sees when the launcher gives none.
- D9 Platform source: both `NotificationSettings` and `CloseHintDialog` take an optional prop `isMac: boolean`, default `isMacPlatform()` from `src/renderer/terminal/chords.ts:44` (already used by `NotificationSettings.tsx:96`, so no IPC or preload change). Tests pass the prop and do not depend on `process.platform` or the user agent. Platform-specific copy is chosen from this one value, not from separate screens; macOS-only and Linux-only elements are mutually exclusive. "Linux" is the only non-macOS platform handled; Windows is not a target.
- D10 Strings are inline in the components as in the existing code (the project has no i18n layer); text exactly as in R2, R5 and these decisions. Reason: follows current code.
- D11 The dialog text "The app stays in the tray" is kept (007 wording) although without the AppIndicator extension no tray is visible. Conscious decision: the AppIndicator help line in Settings and the troubleshooting page (R6) cover that case; the dialog does not branch on the tray state. Reason: the app cannot detect it reliably.
