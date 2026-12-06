# Notifications

The app tells you when a session needs you, through:

- **Desktop notifications**: for sessions you are not looking at.
- **Dock badge** (macOS): the attention count.
- **Tray icon** (macOS): the attention count, and a menu listing sessions that need attention.

## Choose which statuses notify

1. Open **Settings > Notifications**.
2. Tick any of **Needs input**, **Idle**, **Error**.
3. Click **Send test notification** to check delivery.

Notifications appear only for sessions you are not looking at. A burst of changes within 2 seconds becomes one notification.

## If macOS blocks notifications

The settings page shows a warning. Click **Open System Settings** and allow notifications for the app under **System Settings > Notifications**.

## Badge and tray

- The dock badge and tray count are always on. They do not depend on the notification choices above.
- The tray menu lists sessions that need attention and has **Show window** and **Quit**.

## Platform notes

- Dock badge and tray are implemented for macOS.
- Unverified: Linux launcher badge, tray icon and notifications. The source marks Linux badge and tray as not done yet. The PRD lists Linux checks as pending.

Back to the [guide index](index.md).

## Sources

- src/renderer/settings/NotificationSettings.tsx
- src/shared/notifications.ts
- src/main/notify/notifier.ts
- src/main/notify/delivery.ts
- src/main/notify/content.ts
- src/main/notify/trayModel.ts
- src/main/main.ts
