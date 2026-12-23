# Settings

Open with **Cmd+,** (Linux: **Ctrl+,**), or **SE Harness > Settings...** on macOS. The sidebar has five sections: General, Sessions, Notifications, Harnesses and Prices.

## General

- **Appearance > Theme**: System, Light, or Dark. System follows your computer's appearance.
- **Keyboard**: buttons that open the command palette and the keyboard shortcut list.
- **Power > Keep the system awake while agents are working**: prevents sleep while any session is working. It does not prevent sleep when you close the lid.
- **Canvas > Session tiles per row**: how many tiles fill a row before a new one starts. Applies to new sessions only.
- **Side pane > Default side-pane mode**: used by sessions that have not changed their own mode.
- **Files**: the paths the Files pane hides.

## Sessions

Settings about how sessions run.

- **Tool activity**: how much sessions print, with one value for omp and one for Claude Code. Default **Concise**. A change applies to new and resumed sessions; running sessions keep their current view. It does not affect Cursor Agent sessions. See [Harnesses](harnesses.md#tool-activity).
- **Agent orchestration > Max child sessions per orchestrator**: default 10, maximum 10. Applies to new sessions only.
- **Session limit > Session limit per workspace**: 0 to 100, 0 means no limit. When a new session exceeds it, sessions are archived without confirmation: idle ones first, oldest first; a running one only when no idle one is left.
- **Terminal > Screen reader mode for terminals**: turn on if you use a screen reader and your system does not report it.

## Notifications

Choose which statuses notify: **Needs input**, **Idle**, **Error**. Send a test notification, or open System Settings if macOS blocks them. See [Notifications](notifications.md).

## Harnesses

Check status and edit or add profiles. See [Harnesses](harnesses.md).

## Prices

Your own API prices per million tokens, overriding the shipped table. Models without a price are listed under **Needs a price**. See [Costs and usage](costs-and-usage.md).

Back to the [guide index](index.md).

## Sources

- src/renderer/App.tsx
- src/renderer/settings/GeneralView.tsx
- src/renderer/settings/SessionsView.tsx
- src/renderer/settings/SessionLimitCard.tsx
- src/renderer/settings/ThemeSetting.tsx
- src/renderer/settings/KeyboardSetting.tsx
- src/renderer/settings/ToolActivitySetting.tsx
- src/shared/toolActivity.ts
- src/renderer/settings/NotificationSettings.tsx
- src/renderer/settings/HarnessesView.tsx
- src/renderer/settings/PricesView.tsx
- src/renderer/settings/PriceDialog.tsx
- src/shared/orchestration.ts
- src/main/appMenu.ts
