---
id: 086-bug-window-size-lost-on-logout
title: Window size lost on logout
status: done
type: bug
depends: []
relates: [066-feature-manual-linux-vm-test-desktop-integration]
tracker:
ui: false
---

# Window size lost on logout

## Abstract

The main window's size, maximised and full screen state are saved only when the window is closed. A GNOME logout (or a killed process) never closes the window, so after the next login the app opens with the size from the last close, not the size the user had at logout. The state must also be saved while the window changes, so the last state survives an exit without `close`. For every user who leaves the window open across a logout, shutdown or crash.

## Requirements

- Steps to reproduce: install the deb built from `linux-support` after task 072; start the app; close the window and show it again (state saved); resize it to a clearly different size; with the window open, log out from the GNOME menu; log in; start the app.
- Expected: the window opens with the size it had at logout; a window maximised or full screen at logout opens maximised or full screen.
- Actual: the window opens with the size from its last close.
- Environment: Ubuntu 24.04, GNOME, Wayland session (observed by the user during 066 T19). App version, CPU architecture: unknown.
- Cause (from reading the code): `keepWindowState` in `src/main/lifecycle/windowState.ts` writes `window.state` only on the window `close` event; a logout does not emit it.
- The state (`bounds` from the normal bounds, `maximized`, `fullScreen`) is saved, debounced, after the window is resized, moved, maximised, unmaximised, or enters or leaves full screen. One burst of changes gives one write.
- Closing the window still saves at once, as today.
- No save runs after the window is closed or destroyed, and none runs when `canSave()` is false at the time of the write (database closed during quit).
- Saved-state format, the `window.state` key, restore (`windowBounds`, `parseWindowState`, reapplying maximised / full screen) stay as they are.
- Out of scope: the window position on Wayland (the compositor chooses it); a change made in the last debounce interval before the process dies may be lost.

## Acceptance criteria

- A test drives `keepWindowState` with a fake window: after a resize event and the debounce delay, with no `close`, the store holds the new size. This test fails on the code before the fix.
- Same for a maximise and a full screen change: the stored state has `maximized: true` / `fullScreen: true` without a `close`.
- Several resize / move events inside the debounce delay give exactly one store write, with the last state.
- A pending save does not write after the window was closed, and does not write when `canSave()` returns false when it fires.
- `close` still writes the current state at once (existing tests unchanged and green).
- `npm test` passes.
- No version bump in `package.json`, `package-lock.json` or `CHANGELOG.md` (Linux batch rule).

## Architectural decisions

- Save on change, debounced (trailing, a few hundred ms), instead of hooking logout signals: Electron gives no reliable event on a GNOME logout or a kill, and a save on change covers both. Debouncing keeps drag-resize from writing to SQLite on every frame.
- The debounce lives in `keepWindowState` (main process, `src/main/lifecycle/windowState.ts`), with timers injectable or driven by fake timers, so the behaviour is testable without Electron.
- Normal bounds, not current bounds, are stored while maximised or full screen, as today, so unmaximising after a restart returns to the user's size.
