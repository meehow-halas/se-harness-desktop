# Prompt: 057-feature-changes-worktrees-shortcuts

## Goal
Changes: Cmd+Shift+D (macOS), Ctrl+Shift+D (Linux). New Worktrees action: Cmd+Shift+G (macOS), Ctrl+Shift+G (Linux). `toggleSidePaneMode` on Linux moves from Ctrl+Shift+D to Ctrl+Shift+S (macOS Cmd+D unchanged). Spec: `docs/features/057-feature-changes-worktrees-shortcuts.feature.md`.

## Order (phases)
1. `src/shared/shortcuts.ts`: change the `changes` binding (both platforms), move the Linux `toggleSidePaneMode` binding to KeyS, update its 038 comment, add the `worktrees` action and bindings, extend `ShortcutAction`, `parseMenuCommand`, `menuItemEnabled`, `shortcutGroups` (row "Switch between session and worktrees"). Tests for matching and uniqueness.
2. Wire the action where `files` / `changes` are handled: the show / hide / switch logic in `src/renderer/shells/sessionLayout.ts` (as the Files chord), the key handler and menu command dispatch, `src/main/appMenu.ts`.
3. `src/renderer/shells/sidePaneHints.ts`: `kindAction` returns the worktrees action, tooltip shows the chord; update the stale "no chord (051)" comment and the 050 comment in shortcuts.ts.
4. Manual check on macOS (Linux deferred per project memory). Version and `CHANGELOG.md`: propose a minor bump, wait for approval.

## Dependencies
None. No new packages.

## Reuse
Existing `SHORTCUT_BINDINGS` table, `primaryChord`, `withChord` in `src/renderer/ui/shortcutHint.ts`, existing `files` / `changes` handling.

## Do not change
macOS `toggleSidePaneMode`, `toggleShell`, `files` chords; terminal chords in `src/renderer/terminal/chords.ts`; Changes / Worktrees panel behaviour.
