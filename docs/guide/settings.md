# Settings

Open with **Cmd+,** (Linux: **Ctrl+,**), or **SE Harness > Settings...** on macOS. The sidebar has four sections.

## General

- **Appearance > Theme**: System, Light, or Dark. System follows your computer's appearance.
- **Keyboard**: buttons that open the command palette and the keyboard shortcut list.
- **Power > Keep the system awake while agents are working**: prevents sleep while any session is working. It does not prevent sleep when you close the lid.
- **Agent orchestration > Max child sessions per orchestrator**: default 10, maximum 10. Applies to new sessions only.
- **Terminal > Screen reader mode for terminals**: turn on if you use a screen reader and your system does not report it.
- **Tool activity > Tool activity display**: how much omp sessions print. Default **Concise**. Applies to omp sessions only, started or resumed after a change; running sessions keep their current view. See [Harnesses](harnesses.md#tool-activity-omp).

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
