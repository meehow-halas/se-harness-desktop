# Implementation prompt

## Goal

One chord, Cmd+` on macOS and Ctrl+` on Linux, that in the open session view moves focus between the harness terminal and the side pane (Terminal or Files) without hiding the pane in Split. Also, on the user's request, the side-pane Terminal | Files switch is restyled as a compact segmented control. Spec: `docs/features/033-switch-focus-between-the-harness-and-the-side-pane.feature.md`.

## Order

1. Chord table: the new action `switchFocus` (`Backquote`; Meta on macOS, Control on Linux; no Shift), its key label, list row (Terminal group), menu command parsing and enablement (session view open); unit tests in `tests/renderer/shortcuts.test.ts` (matches on both platforms, Ctrl+` on macOS / Shift / Alt variants do not match, `chordsFor` shows ⌘` and Ctrl+`, `electronAccelerator` is `Cmd+``, menu enablement).
2. Decision logic: pure `focusSwitch(layout, split, inPane)` in `src/renderer/shells/sessionLayout.ts` (`to-harness` | `to-pane` | `hide-pane` | `show-pane`); table test in `tests/renderer/sessionLayout.test.ts` covering Split in/out of pane, Replace shown, hidden in Split and Replace.
3. Session view: `switchFocusPane` in `ProjectsView.tsx` applies the plan. Pane focus goes to the remembered element (same session, still connected, still in `.side-pane`), else `focusPaneContent(kind)`. Harness focus goes to `terminalRef`. Show-pane sets a pending focus that runs once the layout shows the pane; a session change clears it. One announcement per press from `STRINGS.switchFocus`.
4. macOS Session menu item (`src/main/appMenu.ts`, next to Terminal and Files); guide row in `docs/guide/keyboard-shortcuts.md`.
5. Kind switch restyle: `.side-pane__kinds` in `src/renderer/styles/sessions.css` only, existing tokens, light and dark theme checked by eye.
6. Version: `0.8.0` is untagged and has a `CHANGELOG.md` entry, so do not bump again; add the 033 line to that entry's Added list (focus chord and kind switch restyle).

## State (2026-12-07)

- Done in the working tree: steps 1-5. Consultant pass 1 rework (pure `focusSwitch`, pending pane focus cleared on session change, announcement helper, tests) applied; pass 2 no must-fix.
- Open: step 6 (changelog line). No DOM test of the `ProjectsView` wiring (focus target, pending focus, announcement); acceptance criteria on focus and announcements are checked by hand. Code comments in `ProjectsView.tsx`, `strings.ts` and `sessionLayout.ts`, and one test title in `shortcuts.test.ts`, still say Ctrl+` / ⌃` for macOS.

## New dependencies

None.

## Existing code to reuse

- `src/shared/shortcuts.ts` — `SHORTCUT_BINDINGS`, `KEY_LABELS`, `parseMenuCommand`, `menuItemEnabled`, `shortcutGroups`
- `src/renderer/projects/ProjectsView.tsx` — `runAction`, `focusPaneContent`, `updateSessionLayout`, `terminalRef`, `setAnnouncement`
- `src/renderer/shells/sessionLayout.ts` — `SessionLayout`, `displayedMode`, `togglePane` (pattern for the pure helper)
- `src/main/appMenu.ts` — Session menu items built from the chord table
- `src/renderer/projects/strings.ts` — UI strings (no i18n library; English only)
- `src/renderer/styles/tokens.css` — `--color-track`, `--shadow-pressed`, `--gradient-selected`, `--selection-tab`, `--control-h-sm`, `--radius-control`
- `src/renderer/terminal/TerminalView.tsx:241-245` — already withholds chord-table matches from the PTY

## What not to change

- `togglePane` semantics and the existing Terminal / Files / Back chords (031, 032)
- Stored session layout format (`session.shellLayout.<id>`), database schema, sehd protocol, harness profiles
- `src/renderer/terminal/chords.ts` (copy / paste / back stay as they are)
- `src/renderer/shells/SidePane.tsx` markup, labels and `aria-pressed` of the kind switch (the restyle is CSS only)
