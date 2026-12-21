---
id: 072-bug-linux-first-show-window-after-close-does-nothing
title: Linux - first "Show window" or launch after closing the window does nothing
status: done
type: bug
depends: []
relates: [065-feature-linux-desktop-integration, 066-feature-manual-linux-vm-test-desktop-integration, 070-feature-linux-ubuntu-26-04-alongside-24-04]
tracker:
ui: false
---

# Linux - first "Show window" or launch after closing the window does nothing

## Abstract

On Ubuntu GNOME Wayland, after the user closes the window with its close button (the app stays in the tray and sessions keep running), the first request to bring the window back shows nothing; only a second request opens it. Both ways back are affected: tray "Show window" (066 T7) and a start from Activities (066 T8). Linux users who close the window to keep sessions in the background cannot get back in one step. The root cause is not established yet: this spec lists the hypotheses and requires the cause to be proven on a real Linux run before the fix.

## Requirements

- R1 Steps to reproduce (from 066 T7 and T8, log rows `T7 wayland 24.04` and `T8 wayland 24.04` in `docs/feature-log/066-feature-manual-linux-vm-test-desktop-integration.log.md`):
  1. Start the app; open a project and workspace and start a Claude Code session.
  2. Close the window with its close button (the one-time "Sessions keep running" dialog already shown before). The app stays in the tray, the session keeps running.
  3. Wait about 10 s. Either click tray > "Show window" (T7), or start SE Harness from Activities (T8).
- R2 Expected behaviour: the first request shows the window on the canvas and gives it focus, with the earlier project, workspace and the running session tile; one main process stays (T8 `pgrep` count `1`).
- R3 Actual behaviour: the first request shows nothing. T7: the pointer turns into a loading cursor (spinner next to the tray icon). T8: no loading cursor. A second request opens the window with the earlier workspace and session tile, also while the loading cursor from the first is still shown. Reproduced twice, once on a clean single instance started with `setsid`; `/tmp/seh.log` from the app was empty (no main-process errors). T8 with the window open: one main process.
- R4 Environment: Ubuntu 24.04.5 arm64, GNOME, Wayland session, UTM virtual machine on an Apple Silicon Mac; deb `se-harness-desktop_0.19.1_arm64.deb` from build run 49895652801; Electron `^45.5.0` (`package.json`). GNOME Shell version: unknown. Xorg session: not tested. Ubuntu 26.04: not tested. Whether the window was actually mapped but hidden (behind another window, visible in the Activities overview or Alt+Tab) after the first request: unknown.
- R5 Root cause first. Before changing product code, the Implementer establishes the cause on a real Linux run (Ubuntu 24.04 GNOME Wayland VM) and records it in the log as a `repro:` row with the evidence (what was observed, `path:line`). A fix without a recorded cause does not meet this spec. The hypotheses below are leads, not findings; the cause may be none of them.
- R6 Facts from the code (read-only analysis, 2026-12-17):
  - The window is not hidden on close: on Linux the close goes through (`holdsClose` in `src/main/lifecycle/closeHint.ts` holds only the first-ever close), the window is destroyed and `mainWindow` becomes `null` (`src/main/main.ts:150-152`).
  - So the first request runs `createWindow` (`src/main/singleInstance.ts:28` -> `src/main/main.ts:128`), a new window with `show: false` that shows itself only on `ready-to-show` (`src/main/main.ts:138`, `:147`) or `did-fail-load` (`:149`). `show()` + `focus()` (`src/main/singleInstance.ts:30-31`) are not called on that path.
  - The second request finds that new window (not destroyed) and calls `show()` + `focus()` on it directly; this is the request that works.
  - Tray path: `src/main/notify/trayModel.ts:75` -> `showWindow` (`src/main/main.ts:869`), which also calls `app.focus({ steal: true })`. Launch path: `second-instance` -> `showMainWindow` (`src/main/main.ts:990-992`), without `app.focus`. Both fail the same way, so `app.focus` is not the cause on its own.
  - The first window at app start shows correctly (066 T2 pass), with the same `createWindow`.
- R7 Hypotheses to test (each with what supports it):
  - H1 The new window is mapped but not raised or focused: GNOME's focus-stealing prevention places a window without a valid activation token (xdg-activation on Wayland) below the focused window, or shows a "SE Harness is ready" notice instead. Supports: the window at app start (launched with a token) appears; later windows are created without one; the second request calls `focus()` on an existing window. Check: after the first request, look in the Activities overview / Alt+Tab and for a "is ready" notice.
  - H2 `ready-to-show` does not fire (or `show()` in it has no effect) for a window created while the app has no other window, so the window stays unmapped until the explicit `show()` of the second request. Supports: the only difference between the failing and the working request is that the working one calls `show()` directly. Check: log `ready-to-show`, `show`, `did-finish-load` events and `isVisible()` with timestamps for the first request.
  - H3 The tray loading cursor is a GNOME startup notification (from the AppIndicator menu activation) that the new window never completes because it is created without the token it expects. Supports: the spinner in T7 stays after the window is open. It may be a separate symptom of the same cause as H1.
- R8 The fix applies to Linux. macOS behaviour (window, Dock, close, reopen) stays as it is.
- R9 Kept behaviour: close still detaches the view and counts nothing as seen (`src/main/main.ts:808-812`); the one-time close dialog (007); the quit flow (`before-quit`); the window size restore of 066 T18; a single main process.

## Acceptance criteria

- The log has a `repro:` row from a real Ubuntu 24.04 GNOME Wayland run that names the established cause with its evidence, written before the fix.
- On Ubuntu 24.04 GNOME Wayland with the fixed deb: after close (X), the first tray "Show window" shows the window on the canvas and focuses it, with the earlier project, workspace and running session (066 T7 passes).
- Same, the first start from Activities shows and focuses the existing window; the `pgrep` count prints `1` (066 T8 passes).
- After the first "Show window" in T7, no loading cursor is left spinning, or the log records with evidence that the cursor comes from outside the app and cannot be cleared by it.
- A unit test fails on the current code and passes with the fix, at the level the cause lives (for example the show-on-request contract in `tests/main/singleInstance.test.ts`); it stubs only Electron and the compositor, not the logic under test.
- macOS: closing the window and reopening from the Dock, a notification or a second launch works as before (`npm test` green; no macOS behaviour change).
- 066 T4, T18 and T19 still pass on 24.04 Wayland with the fixed deb.

## Architectural decisions

- Cause before fix (R5): the hypotheses come from reading code and a user report; none is proven. A fix chosen blindly (for example calling `show()` twice) could hide the cause and break on 26.04 or Xorg.
- The fix may change how a closed window comes back on Linux (for example hide instead of destroy, or show and activate a newly created window with an activation token), but it must keep R9. A choice that keeps the window alive must still give the user the "nothing on screen" state of `src/main/main.ts:808-812`.
- Do not change `src/main/lifecycle/closeHint.ts` semantics or macOS code paths.
- No new dependency. No version bump (Linux batch rule); one `CHANGELOG.md` `[Unreleased]` line.
- `ui: false`: the fix restores the existing behaviour of 066 T7/T8; no screen, text or interaction is designed.
