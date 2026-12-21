# Notifications

The app tells you when a session needs you, through:

- **Desktop notifications**: for sessions you are not looking at.
- **Badge**: the attention count on the Dock icon (macOS) or the launcher icon (Linux).
- **Tray icon**: a menu listing sessions that need attention. The count is in the menu header and the tooltip, and on macOS also beside the icon.

## Choose which statuses notify

1. Open **Settings > Notifications**.
2. Tick any of **Needs input**, **Idle**, **Error**.
3. Click **Send test notification** to check delivery.

Notifications appear only for sessions you are not looking at. A burst of changes within 2 seconds becomes one notification.

## If macOS blocks notifications

The settings page shows a warning. Click **Open System Settings** and allow notifications for the app under **System Settings > Notifications**.

## If Linux cannot show notifications

The settings page shows "Desktop notifications are not available. Install libnotify and a notification daemon." with the command and a **Copy** button:

```bash
sudo apt install libnotify-bin
```

## Badge and tray

- The badge and the tray are always on. They do not depend on the notification choices above.
- The tray menu lists sessions that need attention and has **Show window** and **Quit**.

## Linux (Ubuntu 24.04 or 26.04, GNOME)

- The tray icon is white. It needs the AppIndicator extension; a click opens the menu, and **Show window** brings the window back.
- The count is in the menu header and the tooltip, not beside the icon.
- The launcher badge shows the count. Where the system accepts no badge, the window title reads "(3) SE Harness" while 3 sessions need attention.
- No tray icon? See [Troubleshooting](troubleshooting.md).

Back to the [guide index](index.md).

## Sources

- src/renderer/settings/NotificationSettings.tsx
- src/shared/notifications.ts
- src/main/notify/notifier.ts
- src/main/notify/delivery.ts
- src/main/notify/content.ts
- src/main/notify/trayModel.ts
- src/main/notify/trayIcons.ts
- src/main/notify/attentionUi.ts
- src/main/notify/systemSettings.ts
- src/main/main.ts
