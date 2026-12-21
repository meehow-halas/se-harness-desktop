# Implementation prompt

## Goal

On Linux GNOME Wayland, the first tray "Show window" or Activities start after closing the window shows and focuses the window. Establish the cause on a real Linux run first. Spec: `docs/features/072-bug-linux-first-show-window-after-close-does-nothing.feature.md`.

## Order

1. Diagnose (no product fix yet): add temporary, removable logging of the window lifecycle on the show paths (`ready-to-show`, `show`, `did-finish-load`, `isVisible()`, `isFocused()`, timestamps; activation token env such as `XDG_ACTIVATION_TOKEN` / `DESKTOP_STARTUP_ID` if seen). Build a Linux deb (CI `package.yml` on `linux-support`; push is off in config, ask the user first), ask the user to run 066 T7 and T8 on the Ubuntu 24.04 Wayland VM and to check Activities overview / Alt+Tab and any "is ready" notice after the first request. Record the cause as a `repro:` row (spec R5, H1-H3).
2. Test first: a unit test at the level of the cause that fails on the current code.
3. Fix for Linux only; keep spec R8/R9. Remove the temporary logging.
4. `CHANGELOG.md` `[Unreleased]` line. Ask the user to rerun 066 T7, T8, T4, T18 and T19 with the new deb and record the results.

## New dependencies

None.

## Existing code to reuse

- `src/main/singleInstance.ts` — `showMainWindow`, `WindowLike`; tests in `tests/main/singleInstance.test.ts`.
- `src/main/main.ts` — `createWindow` (:128), `showWindow` (:869), second-instance handler (:990), close / closed handlers (:793-812).
- `staysRunningWithoutWindow` in `src/main/lifecycle/quit.ts:15` (platform switch already used in `src/main/main.ts:785`).
- `src/main/notify/trayModel.ts:75` — tray "Show window" item.

## What not to change

- macOS window, Dock and reopen behaviour; `app.on('activate')`.
- `src/main/lifecycle/closeHint.ts` semantics, the quit flow (`before-quit`, `IPC.appQuitChoice`), `src/main/lifecycle/windowState.ts` restore rules.
- Do not weaken or delete existing tests. No version bump (Linux batch rule).
