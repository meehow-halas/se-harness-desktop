# Implementation prompt

## Goal

On Linux the app stays running without a window, shows the first-close hint, has a visible tray with the 012 menu, a badge or title fallback, and the Linux banners in Settings > Notifications; macOS behaviour is unchanged.

## Order

1. Lifecycle: Linux stays running on window-all-closed; close hint on Linux with the Linux wording (main `src/main/main.ts` lifecycle block, `src/main/lifecycle/closeHint.ts`, `src/renderer/app/CloseHintDialog.tsx`). Tests in `tests/main/quitFlow.test.ts` and a DOM test of the dialog.
2. Tray and badge: lift the `darwin` gate around the tray block (`src/main/main.ts:916-965`); platform-specific glyph colour, template flag, title, badge fallback with title handling. Tests for glyph pixels, badge fallback and title.
3. Notifications settings: Linux banner with Copy, AppIndicator line, no-op system-settings handler on Linux. DOM tests in `tests/renderer/`.
4. Docs (`docs/guide/notifications.md`, `docs/guide/troubleshooting.md`), version proposal, CHANGELOG.

## New dependencies

None.

## Existing code to reuse

- `src/main/notify/trayModel.ts`, `src/main/notify/trayIcons.ts`, `onModelChange` and `trayMenu` in the tray block — same model on both platforms.
- `src/main/lifecycle/quit.ts` (`quitPlan`), `src/main/lifecycle/closeHint.ts` (`holdsClose`) — extend with the platform input, do not fork.
- `src/renderer/settings/HarnessesView.tsx:213` — Copy-to-clipboard banner pattern.
- `src/renderer/terminal/chords.ts` `isMacPlatform` — the renderer's platform check.
- `src/renderer/ui/` wrappers (`Banner`, `Button`) — no raw controls (026 scan test).

## What not to change

- macOS behaviour: Dock badge, tray title, template image, app menu (`src/main/appMenu.ts`), Cmd+Q / Cmd+W.
- `src/shared/shortcuts.ts` — no Quit shortcut on Linux (007).
- Packaging config and CI — that is 064 and 068.
- 012 notification rules (`src/main/notify/notifier.ts`, `content.ts`, `delivery.ts` behaviour).
