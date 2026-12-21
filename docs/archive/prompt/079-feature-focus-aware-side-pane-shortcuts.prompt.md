# Implementation prompt

## Goal

Session view: one focus region (`harness` | `pane`) that pane chords, Cmd+W and Cmd+` act on, including presses on non-focusable pane content, plus the subtle indicator from the spec's UX/UI decisions. On the canvas, Terminal / Files chords run "Open shell" / "Browse files" for the selected workspace, else the selected project. See `docs/features/079-feature-focus-aware-side-pane-shortcuts.feature.md`.

## Order

1. Pure logic: region-aware chord decision and Cmd+W decision in `src/renderer/shells/sessionLayout.ts` (next to `togglePane`, `focusSwitch`), with unit tests over (layout, displayed mode, region).
2. Region tracking in the session view: `focusin` / `pointerdown` (capture) on the harness area and `.side-pane`; set by every action that moves focus; reset rules from the spec.
3. Wire `togglePaneKind`, `runAction('backToCanvas')` and `switchFocusPane` in `src/renderer/projects/ProjectsView.tsx` to the region; replace the `document.activeElement?.closest('.side-pane')` checks.
4. Canvas chords: pure target choice from the selection in `src/renderer/projects/shortcutTargets.ts` (tests); `toggleSessionShell` / `togglePaneKind` with no session and no full-body pane call the same path as `onProjectMenu` / `onWorkspaceMenu` (`shell`, `files`); no-directory toast with the menu's reason; chord shown on the two items in `src/renderer/projects/objectMenus.ts` (`MenuItem.shortcut`); `menuItemEnabled` + an optional `MenuStateDto` field so the macOS menu items are enabled on the canvas.
5. Indicator per the UX/UI decisions, using existing tokens in `src/renderer/styles/tokens.css`; shortcut list / menu labels if the wording no longer matches.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/shells/sessionLayout.ts` — `togglePane`, `focusSwitch`, `displayedMode`
- `src/renderer/projects/ProjectsView.tsx` — `togglePaneKind`, `focusPaneTarget` (remembered pane focus, 033 D2), `focusPaneContent`, `hideSessionShell`, `switchFocusPane`, `runAction`
- `src/shared/shortcuts.ts` — `shortcutGroups` rows for the shortcut list; `primaryChord` for menu hints; `menuItemEnabled`
- `src/renderer/projects/objectMenus.ts` — Open shell / Browse files items and their disabled reason
- `src/renderer/projects/ProjectsView.tsx` — `onProjectMenu`, `onWorkspaceMenu`, `openShell`, `shellOk`, `selection`, `hideShell`
- `src/renderer/projects/shortcutTargets.ts` — home for the pure canvas target function

## What not to change

- Chord bindings in `src/shared/shortcuts.ts` (`SHORTCUT_BINDINGS`).
- Workspace / project full-body pane behaviour once shown (`toggleFullPaneKind`, Cmd+W closing it to the canvas).
- `currentWorkspaceId` semantics (used by New session and next / previous).
- Archive (Cmd+Shift+W), mode toggle (Cmd+D), width, kind persistence and `src/main/appMenu.ts` wiring (only the enabled state it receives changes).
- Terminal copy / paste chords in `src/renderer/terminal/chords.ts`.
- Do not move DOM focus on a press in non-focusable pane content.
