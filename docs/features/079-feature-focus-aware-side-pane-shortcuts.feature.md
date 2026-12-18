---
id: 079-feature-focus-aware-side-pane-shortcuts
title: Focus-aware side pane shortcuts and a subtle focus region indicator
status: todo
type: feature
depends: []
relates: [075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle]
tracker:
ui: true
---

# Focus-aware side pane shortcuts and a subtle focus region indicator

## Abstract

In a session view the pane chords (Terminal, Files, Changes, Worktrees) and Cmd+W do not take into account where the user is working. A chord for the pane that is already visible in Split hides it even when the user only wanted to move into it, and Cmd+W closes the session after a click in a pane area that does not take focus (file preview, Changes diff, background); it works only in the Terminal, where real focus exists. This task gives the app one notion of the **focus region** (harness or side pane), uses it in those chords, and shows the region subtly. On the canvas (no session open) the Terminal and Files chords do nothing today; they now run the sidebar's "Open shell" / "Browse files" for the selected workspace or project. It is for every user who works with the side pane in Split or opens shells from the sidebar.

## Requirements

### Focus region

- R1. A session view has one focus region at a time: `harness` or `pane`.
- R2. The region is the area of the last keyboard focus or the last press (pointer down), whichever came last. A press anywhere inside the side pane counts as `pane`, also on content that does not take focus (preview text, diff, empty background, pane bar). A press anywhere inside the harness area counts as `harness`. Q1.
- R3. When the pane is hidden, the region is `harness`. When the displayed mode is Replace (full view) with the pane shown, the region is `pane`.
- R4. Every app action that moves focus (chords, Cmd+`, Insert into session, drop on harness, review note paste, showing or hiding the pane) leaves the region matching where focus went.
- R5. Presses and focus outside both areas (session bar, sidebar, dialogs, palette, menus) do not change the region.

### Pane chords

Applies to every pane kind's chord in a session view: Terminal (Cmd+Shift+T, and Cmd+J on macOS), Files, Changes, Worktrees, and any pane kind added later (075 Artifacts).

- R6. Pane hidden: show that kind, focus goes into it (unchanged).
- R7. That kind shown and region `pane`, or displayed mode Replace: hide the pane, focus goes to the harness input (unchanged).
- R8. That kind shown in Split and region `harness`: the pane stays shown, nothing else changes (kind, width, mode); only focus moves into the pane (to the element that last had focus there, else the kind's default target, as Cmd+` does).
- R9. Another kind shown: switch to that kind, focus goes into it (unchanged), whatever the region.
- R10. Workspace and project panes that fill the body (no session open) keep their current chord behaviour: the chord of the shown kind closes the pane (back to the canvas), the other kind (Terminal ⇄ Files) switches.

### Pane chords on the canvas (no session open, no full-body pane)

- R10a. The Terminal chord (Cmd+Shift+T, Cmd+J on macOS; Linux chords as bound) runs "Open shell" and the Files chord (Cmd+Shift+F on macOS, Ctrl+Shift+E on Linux) runs "Browse files", exactly as the sidebar context menu item does, for the target scope.
- R10b. Target scope: the selected workspace when the selection is a workspace (selected in the sidebar tree or on the canvas, including the workspace a just-closed session belonged to); otherwise the selected project. No selected project: the chord does nothing. Q2.
- R10c. A target without a directory (the case where the menu item is disabled): the chord opens nothing and shows the menu item's disabled reason as a toast.
- R10d. Changes and Worktrees chords do nothing on the canvas (they have no workspace / project scope), as today.
- R10e. The "Open shell" and "Browse files" items of the project and workspace context menus (sidebar and canvas frame) show their chord, right-aligned, as other menu items with chords do.
- R10f. The macOS menu items for Terminal and Files are enabled on the canvas when R10b gives a target.

### Cmd+W (Back to canvas)

- R11. Session view, pane shown and region `pane`: hide the pane and put focus on the harness input (the chat line). The session stays open.
- R12. Session view, region `harness` (or pane hidden): leave the session view, as today.
- R13. Workspace or project Terminal / Files pane that fills the body (opened from the menu or by R10a): Cmd+W closes it and returns to the canvas, as today. Cmd+Shift+W (archive) is unchanged.

### Cmd+` (switch focus)

- R14. Uses the focus region from R1–R5 instead of the element that has focus; its outcomes (to-harness, to-pane, hide-pane, show-pane) stay as they are.

### Indicator

- R15. The current focus region is visible in Split: noticeable at a glance, yet quiet. No outline or ring around the whole side pane or the whole harness. The concrete form is left to the UX/UI decisions.
- R16. The indicator causes no layout shift and does not rely on colour alone where it is the only signal.

### Menu and shortcut list

- R17. The macOS menu item and the shortcut list describe the chords so that they match R6–R13 (for example the shortcut list's "Hide side pane (when it has focus)" row stays true). Chords themselves do not change.

## Acceptance criteria

- AC1. Split, Terminal shown, click in the harness, Cmd+Shift+T: the Terminal stays shown and receives keyboard input; layout, width and kind unchanged.
- AC2. Split, Terminal shown, focus in the Terminal, Cmd+Shift+T: the pane hides and typing goes to the harness input.
- AC3. Replace, Terminal shown, Cmd+Shift+T: the pane hides and the harness is shown with focus.
- AC4. AC1 and AC2 hold for Files (Cmd+Shift+F), Changes (Cmd+Shift+D) and Worktrees (Cmd+Shift+G) on macOS and their Linux chords.
- AC5. Split, Files shown, click on the file preview text (not a focusable control), Cmd+W: the pane hides, the session stays open, typing goes to the harness input.
- AC6. Same as AC5 for a click on the Changes diff and on empty pane background.
- AC7. Split, pane shown, click in the harness, Cmd+W: the app leaves the session view (as today).
- AC8. Split, Files shown, click on the preview text, then Cmd+`: focus moves to the harness (not into the pane).
- AC9. With Terminal shown and region `harness`, Cmd+Shift+F switches the pane to Files and focuses it (unchanged).
- AC9a. Canvas, a project selected (no workspace selected), Cmd+Shift+T: the project's shell opens as from "Open shell"; Cmd+Shift+F: the project's Files open as from "Browse files".
- AC9b. Canvas, a workspace selected in the sidebar or on the canvas: the same chords open that workspace's shell / Files, not the project's.
- AC9c. In that project or workspace Terminal / Files view, Cmd+W returns to the canvas; the same chord again closes it; the other chord switches Terminal ⇄ Files.
- AC9d. Canvas, target without a directory: the chord opens nothing and a toast shows the same reason as the disabled menu item.
- AC9e. Project and workspace context menus show the Terminal and Files chords next to "Open shell" and "Browse files"; on macOS the app menu items Terminal / Files are enabled on the canvas with a selected project.
- AC10. A press on the session bar, sidebar or in a dialog does not change which region the next chord acts on.
- AC11. The focus region indicator changes when the region changes and shows no outline around the whole side pane; it appears on one region at a time (see the UX criteria).
- AC12. The same behaviour when the chord comes from the macOS menu as from the keyboard.
- AC13. Unit tests cover the decision for each chord (R6–R9, R11–R12, R14) from (layout, displayed mode, region), the canvas target scope (R10b) from the selection, the menu enabled state (R10f), and the region tracking from a focus or press event inside / outside the pane and harness.
- UX: In Split, the region indicator is a 2px `--color-accent` line on the top edge of the active region: for `pane` on the top edge of the side pane bar (`.side-pane__bar--tabs`, `src/renderer/shells/SidePane.tsx:86`), for `harness` on the top edge of `.open-view__session` (`src/renderer/styles/sessions.css:1236`, the harness area just below the session bar). Exactly one of the two shows it, and it moves when the region changes.
- UX: The indicator takes no space: showing, hiding or moving it changes no element's size or position (no border-width change, no reflow).
- UX: The signal does not rely on colour: the line is present on the active region and absent (not dimmer) on the other, so position and presence carry it; the harness area has no title, so no title weight changes.
- UX: The line has a contrast of at least 3:1 against the surface it sits on, in both themes: light `#1d5be3` on `--color-side-pane-bg` `#f0f0f0` / `--color-surface` `#ffffff` (about 5:1); dark `#6ba4ff` on `--color-surface` `#262626` / `--color-side-pane-bg` `#141414` (above 6:1).
- UX: The indicator changes without animation under `prefers-reduced-motion: reduce`; otherwise the change lasts at most 120 ms.
- UX: The indicator is not shown when the pane is hidden or in Replace (full view): there is only one region on screen.
- UX: The indicator is purely visual: it adds no focusable element, no tab stop and no extra screen-reader announcement; keyboard focus rings on controls are unchanged.
- UX: When a canvas chord hits a target without a directory, the toast text is `STRINGS.shell.noDirectory` for Terminal and `STRINGS.files.noDirectory` for Files (`src/renderer/projects/strings.ts:63`, `:256`), the same strings the disabled menu items use as `hint` (`src/renderer/projects/objectMenus.ts:17`, `:28`).
- UX: The "Open shell" and "Browse files" items (`shellItem` / `filesItem`, `src/renderer/projects/objectMenus.ts:8`, `:22`) set `MenuItem.shortcut` (`src/renderer/ui/Menu.tsx:20`), which renders in the muted `.menu__detail` slot at the end of the label line, with the platform's chord text as other items with a chord.
- UX: A chord that hides the pane (R7, R11) puts visible keyboard focus on the harness input; a chord that only moves focus into a shown pane (R8) puts it on the element that last had focus in the pane, else the default target of the kind, as in D7.

## Architectural decisions

- One region source. A small renderer state (`harness` | `pane`) is fed by `focusin` and `pointerdown` listeners (capture phase) on the harness area and the side pane, plus every app action that moves focus. Chords, Cmd+W and Cmd+` read it instead of `document.activeElement.closest('.side-pane')`. Why: `activeElement` misses presses on non-focusable pane content, which is the reported Cmd+W failure.
- Decisions stay pure. The chord outcome is a pure function of (layout, displayed mode, region), next to `togglePane` and `focusSwitch` in `src/renderer/shells/sessionLayout.ts`, so it is unit-testable without React; `togglePane`'s current contract for the full-body pane stays.
- A press in a non-focusable pane area sets the region only; it does not move DOM focus (no focus stealing, no scroll jumps). Keyboard input still goes to whatever has DOM focus; the region decides only what the chords do.
- The region is per open session view, not stored; it resets to `harness` on entering a session in Replace (as `enteredLayout` hides the pane) and follows R3.
- The menu path already calls the same action handler (`runAction`), so no main-process change is needed for the behaviour; only labels and the enabled rule (`menuItemEnabled` / `MenuStateDto` in `src/shared/shortcuts.ts`, a backward-compatible optional field) change.
- Canvas chords reuse the context menu's own actions (`onProjectMenu` / `onWorkspaceMenu` → `openShell`), so the chord and the menu item cannot drift. The target choice is a pure function of the selection, next to `currentWorkspaceId` in `src/renderer/projects/shortcutTargets.ts`; it does not use `currentWorkspaceId`'s "project's only workspace" fallback, because the user asked for the project when no workspace is selected.
- Chord bindings in `SHORTCUT_BINDINGS` stay the same.
- One task, not two: the canvas chords and the focus-aware session chords change the same handlers (`runAction`, `togglePaneKind`, `toggleSessionShell`) and the same menu-enabled rule; two tasks would conflict there.
- Q1: the focus region is the area of the last keyboard focus or last mouse press; presses on non-focusable pane content count as the pane (user: "Tak, przyjmij").
- Q2: canvas chord target is the selected workspace, else the selected project (see R10b).

## UX/UI decisions

- **Indicator form (D1).** A 2px line in `--color-accent` on the top edge of the active region, drawn as an absolutely positioned pseudo-element (or inset box-shadow) so it never changes size. Side pane: the single tab bar `.side-pane__bar.side-pane__bar--tabs` (`src/renderer/shells/SidePane.tsx:86`); a session always uses tabs, so the single-title bar (`SidePane.tsx:95`) never shows it in a session (a body-filling workspace or project pane has no second region and no indicator). Harness: the harness has no header of its own, since the session bar (`.open-view__bar`, `sessions.css:154`) spans both; the line goes on the top edge of `.open-view__session` (`sessions.css:1236`), level with the pane bar's top edge, so the two lines sit on one row and only one shows. Why: the user wants it noticeable but quiet; a line is the lightest signal and no ring goes around a region (R15).
- **No layout shift (D2).** The line is absolutely positioned or an inset box-shadow, never a border-width change. Why: R16.
- **Not colour alone (D3).** The signal is the line's presence on one region and absence on the other, a shape and position cue. Neutral state: no line. Active state: the line. No title weight change: the harness has no title and the tab labels keep their own selected style. Why: R16, without a second, redundant cue that the code does not support.
- **Where it shows (D4).** Only in Split with the pane shown. Hidden pane or Replace: one region, no indicator. Why: nothing to tell apart.
- **Motion (D5).** Change of at most 120 ms, none under `prefers-reduced-motion`. Why: a quiet cue, accessibility baseline.
- **Not a focus ring (D6).** The indicator reflects the region, not DOM focus; it is not focusable and not announced. Regions follow R2, so it can show `pane` while DOM focus is elsewhere. Real focus rings on controls stay unchanged. Why: avoid double announcements and confusion with the keyboard focus ring.
- **Focus after chords (D7).** Hiding the pane focuses the harness input (`terminalRef`). Moving into a shown pane restores the element that last had focus there (`lastPaneFocus`, `ProjectsView.tsx:778`), else the default target per kind (`focusPaneContent`, `ProjectsView.tsx:760`):

  | Kind | Default target |
  |------|----------------|
  | Terminal | `.side-pane .xterm-helper-textarea` (the terminal input) |
  | Files | the tab-stop tree item `.files-tree [role="treeitem"][tabindex="0"]` |
  | Changes | `.changes-item__head[tabindex="0"]`, else `.changes-panel__state`, else the first button in `.changes-panel` |
  | Worktrees | the first non-missing `.worktrees-list .record__main` |

  Why: R7, R8, same as Cmd+`.
- **Canvas chord errors (D8).** A target with no directory gives a toast with `STRINGS.shell.noDirectory` (Terminal) or `STRINGS.files.noDirectory` (Files), `src/renderer/projects/strings.ts:63`, `:256`; no new copy. The strings are the menu items' `hint` (`objectMenus.ts:17`, `:28`). Why: one wording for one condition (R10c).
- **Menu chord labels (D9).** Set `shortcut` on the items made by `shellItem` / `filesItem` (`src/renderer/projects/objectMenus.ts`), rendered by `src/renderer/ui/Menu.tsx:151` in `.menu__detail`; no new component. Why: consistency (R10e).
- **Components and tokens (D10).** Reuse `--color-accent`, `.side-pane__bar--tabs`, `.open-view__session`; no new colour token. Why: keeps the design system unchanged.
