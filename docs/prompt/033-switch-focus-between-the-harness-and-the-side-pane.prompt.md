# Implementation prompt

## Goal

One chord, Ctrl+` (macOS and Linux), that in the open session view moves focus between the harness terminal and the side pane (Terminal or Files) without hiding the pane in Split. Spec: `docs/features/033-switch-focus-between-the-harness-and-the-side-pane.feature.md`.

## Order

1. Chord table: the new action and its binding, list row, menu command parsing and enablement; unit tests in the style of `tests/renderer/shortcuts.test.ts` (matches on both platforms, Shift/Alt/Cmd variants do not match, existing chords unchanged, `chordsFor` / `electronAccelerator` output).
2. Session view behaviour: the action handler (Split focus swap, Replace body switch, hidden-pane show), last-focused-element memory for the pane, announcement; DOM tests for the three cases and for "pane state unchanged in Split".
3. macOS menu item and Settings > Keyboard / shortcut list text; guide page `docs/guide/keyboard-shortcuts.md` row.
4. Version: a change under `src/` bumps `package.json` / `package-lock.json` and adds a `CHANGELOG.md` line. This is new behaviour (minor); propose the level and wait for approval, or extend the unreleased entry if one exists.

## New dependencies

None.

## Existing code to reuse

- `src/shared/shortcuts.ts` — `SHORTCUT_BINDINGS`, `parseMenuCommand`, `menuItemEnabled`, `shortcutGroups`
- `src/renderer/projects/ProjectsView.tsx` — `runAction`, `togglePaneKind`, `focusPaneContent`, `hideSessionShell`, `updateSessionLayout`, `terminalRef`, `setAnnouncement`
- `src/renderer/shells/sessionLayout.ts` — `SessionLayout`, `displayedMode`
- `src/main/appMenu.ts` — Session menu items built from the chord table
- `src/renderer/projects/strings.ts` — UI strings
- `src/renderer/terminal/TerminalView.tsx:241-245` — already withholds chord-table matches from the PTY

## What not to change

- `togglePane` semantics and the existing Terminal / Files / Back chords (031, 032)
- Stored session layout format (`session.shellLayout.<id>`), database schema, sehd protocol, harness profiles
- `src/renderer/terminal/chords.ts` (copy / paste / back stay as they are)
