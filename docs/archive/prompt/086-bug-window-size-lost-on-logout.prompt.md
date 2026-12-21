# Window size lost on logout — implementation prompt

Spec: `docs/features/086-bug-window-size-lost-on-logout.feature.md`.

## Goal

Persist the main window's state (normal bounds, maximised, full screen) while it changes, debounced, so a logout or kill that never emits `close` keeps the last state.

## Order (phase grain)

1. Test first: extend `tests/main/windowState.test.ts` so the fake window can emit `resize`, `move`, `maximize`, `unmaximize`, `enter-full-screen`, `leave-full-screen`, `close` (the current fake keeps only one listener). Add the failing tests from the acceptance criteria; use fake timers. Confirm they fail on the current code.
2. Fix `keepWindowState` in `src/main/lifecycle/windowState.ts`: debounced save on those events, immediate save on `close` that cancels the pending one, no save after close or when `canSave()` is false. Widen `StatefulWindow.on` to the events used; `BrowserWindow` must still satisfy it, so `src/main/main.ts:155` keeps compiling unchanged if possible.
3. Run the narrowest test, then `npm test`.

## New dependencies

None. Do not add a debounce library.

## Reuse

- `WINDOW_STATE_KEY`, `WindowState`, `StateStore`, `memoryStore` / `fakeWindow` helpers in `tests/main/windowState.test.ts`.
- The existing `canSave` callback (`() => db?.open === true` in `src/main/main.ts`).

## Do not change

- `parseWindowState`, `windowBounds`, `readWindowState`, the stored format and key.
- Quit / logout handling in `src/main/main.ts` (`before-quit`, `isSystemQuit`, `shutdown`).
- `package.json`, `package-lock.json`, `CHANGELOG.md`: no version bump (Linux batch rule).
- Do not weaken or delete existing window state tests.

## Base

The user asked to base the work on branch `linux-support` (config `agents.baseBranch` is `dev`).
