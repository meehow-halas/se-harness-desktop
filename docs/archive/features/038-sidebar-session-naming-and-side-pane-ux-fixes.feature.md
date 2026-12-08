---
id: 038-sidebar-session-naming-and-side-pane-ux-fixes
title: Sidebar, session naming and side-pane UX fixes
status: done
type: bug
depends: []
relates: []
tracker:
ui: true
---

# Sidebar, session naming and side-pane UX fixes

## Abstract

A batch of defects found across the app: Claude Code session names show raw wrapper tags, sidebar clicks on a workspace or project do not return from the session screen to the canvas, menu items show a non-pointer cursor, the side pane (Terminal/Files) has no default-mode setting, its mode button has a fixed tooltip and no shortcut, and several controls with a shortcut do not show it. For every user of the desktop app; each item is a separate, testable fix.

## Requirements

Environment for all items: the desktop app on macOS; Linux chords are given but Linux checks are deferred. App and harness versions: unknown.

### R1. Session name from a tag-wrapped first prompt

- Steps: start a Claude Code session with a default name; the first prompt arrives wrapped in a tag, e.g. `<agent-message from="a84162f337...">text</agent-message>`.
- Expected: the session is named from the text inside the tag (`text`, with the existing 40-character rules).
- Actual: the name is the raw opening tag (`<agent-message from="a84162f337...`).
- Wrapper tags (one or more nested, an opening `<name attr…>` at the start and its matching closing tag) are removed before the name is taken; tags inside the user's own text stay.
- After unwrapping, the existing rules still apply: a slash command, a `[sehd]` wake message or empty text does not name the session.
- Same rule for every harness that reports a prompt; omp names do not change.
- Names already set are not changed (Q6).

### R2. Workspace click in the sidebar

- Steps: open a session; click a workspace in the sidebar tree.
- Expected: the session view closes and the canvas shows; the workspace is selected and its frame focused. Frame fully in view: the canvas does not move. Not fully in view: the canvas pans so that the frame is fully visible (Q1).
- Actual: the session view stays open; only the selection changes.
- The same visibility rule applies when the canvas is already shown (no session open): a fully visible frame no longer re-centres (Q1).
- Clicking a session row still opens that session (unchanged).
- Project details and the archive view also close on this click (Q5).

### R3. Project click in the sidebar

- Steps: open a session; click a project in the sidebar tree.
- Expected: the session view (and project details / archive view) closes and that project's canvas shows.
- Actual: the session stays open; only the selection and the tree expansion change.
- The existing expand/collapse behaviour of the click stays.

### R4. Pointer cursor

- Steps: open the `…` menu of a tree row; hover its items.
- Expected: `pointer` over the whole item.
- Actual: `default` or `text`, depending on the element under the cursor.
- Rule for the whole app: every enabled clickable element (buttons, menu items, links, tabs, clickable rows) shows `pointer` over its whole area, children included. Disabled items keep their current cursor; resize, drag and text-input cursors are unchanged.

### R5. Default side-pane mode setting

- Settings gets an option for the default mode of the side pane: full view (the pane replaces the harness) or split view. Default: split view (Q9).
- The option sits in a new settings card "Side pane" (Q9).
- A session uses this default until the user changes the mode in that session; from then on that session keeps its own mode (existing per-session memory).
- Showing or hiding the pane, or switching Terminal/Files, is not a mode change.
- Changing the setting applies to every session that has no mode of its own, the next time its pane is shown.
- Sessions whose stored layout already exists before this change keep their stored mode (Q4).

### R6. Mode button tooltip

- Steps: show the side pane in split view; hover the mode button.
- Expected: the tooltip and the accessible name name the action for the current mode: "Switch to full view" in split view, "Switch to split view" in full view, each with its chord (R8) (Q3).
- Actual: always "Split view".

### R7. Mode shortcut

- New shortcut that toggles the open session's side pane between full view and split view: ⌘D on macOS, Ctrl+Shift+D on Linux (Q2).
- It changes the session's mode like the button (R5). With the pane hidden, it changes the mode only; the pane stays hidden.
- No open session: it does nothing and reaches no harness.
- Listed in the shortcut list and the keyboard settings, like the other chords.

### R8. Shortcut shown on every control

- Every control whose action has an app shortcut shows the chord for the current platform, in its tooltip ("Label (chord)") or next to its label (menus).
- Known gaps: the Terminal and Files switch in the side pane (⌘J / ⌘⇧F on macOS), the Open/Hide shell button in the session bar, the mode button (R6).
- Chords come from the shared shortcut table, never hardcoded text.

### R9. omp branch line aligned (found in testing)

- The live git branch line under the omp status bar starts in the same column as the status bar row above it. omp trims plain spaces from status text, so the indent is one U+2800 (braille blank).

### R10. Side-pane tone and splitters (found in testing)

- Every draggable splitter (session | pane, both Files splitters) uses the sidebar border colour (`--color-border`).
- The side pane's background equals the sidebar tone in both themes (`--color-side-pane-bg`), and the terminal inside the pane uses it too. A shell's tmux window drops the server-wide `window-style` (`window-style default` on that window), so tmux does not paint the theme's terminal colour over it.

### R11. Workspace / project pane on the whole area (found in testing)

- "Browse files" (and the shell) of a workspace or project, opened from the sidebar menu, fills the whole view area, not a strip at the top.
- On that pane the session chords work: ⌘J / ⌘⇧F switch or close it, ⌘W and Back to canvas close it, also from the macOS menu (menu state `paneOpen`).

### R12. Terminal vertical scrollbar (found in testing)

- Session and shell terminals show a vertical scrollbar that can be grabbed. The history lives in tmux, so it is tmux's pane scrollbar (`pane-scrollbars on`, tmux 3.6 or later); older tmux starts sessions as before, without one.
- It is set at a session start and, at app start, on a tmux server left running by an earlier run.
- xterm keeps no scrollback of its own (`scrollback: 0`), so no width is reserved for an xterm scrollbar.
- The scrollbar sits at the right edge: no right padding, the width left over after whole columns goes to the left; left padding is 6 px.
- Light theme: track `#e3e3e3` (a little darker than the terminal and the side pane), slider `#bdbdbd`. Dark theme: tmux's own colours. The colours follow the app theme on a running server.

## Acceptance criteria

- A first prompt `<agent-message from="x">Fix the login bug</agent-message>` names the session "Fix the login bug"; a prompt `Use <div> here` keeps its name "Use <div> here"; a wrapped `/clear` does not name the session.
- An omp session is named as before for the same plain prompts.
- With a session open, clicking a workspace row closes the session view and shows the canvas with that frame selected and focused.
- A fully visible frame keeps the canvas position (zoom and offset unchanged), both from the session screen and from the canvas; a frame that is off-screen or partly visible ends fully visible.
- With a session open, clicking a project row closes the session view and shows that project's canvas.
- Hovering any enabled `…` menu item, including over its text, shows `cursor: pointer`; disabled items do not.
- With the setting at split view, a session with no mode of its own opens its first Terminal/Files in split view; at full view, in full view.
- After a session's mode is changed by the button or chord, a later change of the setting does not change that session's mode.
- The mode button's tooltip and accessible name read "Switch to full view (⌘D)" in split view and "Switch to split view (⌘D)" in full view on macOS (Ctrl+Shift+D on Linux).
- ⌘D (macOS) / Ctrl+Shift+D (Linux) toggles the mode of the open session's pane, and the shortcut list shows it.
- The Terminal and Files switch buttons and the shell button show their chord in the tooltip.
- UX: Hovering the text, the icon or the padding of an enabled `…` menu item, button, tab or clickable row shows `cursor: pointer`. Disabled items, resize handles and text inputs keep their cursor.
- UX: Settings > General has a "Side pane" card, placed after the Terminal card, with a two-option control, "Full view" and "Split view". Until the setting is read, the card is not shown (the "Loading settings" skeleton is). Split view is selected on a fresh install, and the card text reads "Used by sessions that have not changed their own mode."
- UX: Changing the default saves at once. A failed save reverts the control and shows "Could not save this setting. Try again."
- UX: The mode button's tooltip and accessible name are identical: "Switch to full view (⌘D)" in split view and "Switch to split view (⌘D)" in full view. They have no `aria-pressed`, and they change when the mode changes.
- UX: "Toggle side-pane mode" with its chord appears in the shortcut list and in the keyboard settings.
- UX: With the pane hidden, pressing the mode chord leaves the pane hidden. The next show uses the new mode.
- UX: The Terminal and Files switch buttons and the shell button each show their chord in the tooltip as "Label (chord)", and their accessible names contain no chord. The shell button reads "Open shell (⌘J)" or "Hide shell (⌘J)" on macOS.
- UX: The zoom menu items ("Zoom in", "Zoom out", "Reset zoom to 100%") and each session menu item with a chord show the chord at the end of the row; menu items with no chord show none.
- UX: Every chord text in the changed controls comes from the shared shortcut table. No shortcut literal appears in the component strings.
- Tests: unit tests for naming (R1), layout default (R5), the chord table (R7) and the tooltip text (R6, R8) fail if the behaviour breaks; existing tests keep passing.
- The omp branch status line starts with U+2800, so it lines up with the status bar row (R9).
- In both themes the pane terminal's `--term-bg` equals `--color-side-pane-bg`, other terminals keep theirs; a new or reused shell window gets `window-style default` (R10).
- A workspace or project pane has height 100%; with it open, ⌘J, ⌘⇧F, ⌘W and Back to canvas are enabled in the menu and act on it (R11).
- On tmux 3.6+, `pane-scrollbars` is `on` after a session start and after app start on a running server; the light theme sets `pane-scrollbars-style` `bg=#e3e3e3,fg=#bdbdbd,width=1,pad=0`, the dark theme tmux's colours (R12).
- The terminal view has no right padding, 6 px left padding, and xterm scrollback 0 (R12).

## Architectural decisions

- Q1: one visibility rule for a sidebar workspace click, from the session screen and from the canvas: pan only when the frame is not fully visible (user: "Tak, jedna reguła").
- Q2: mode chord ⌘D (macOS), Ctrl+Shift+D (Linux): left hand only and free; Linux needs Shift because Ctrl+D is EOF for the harness (user: "Tak, rekomendacja").
- Q3: the mode button names the action ("Switch to …") instead of a fixed toggle name; `aria-pressed` is dropped because the name now changes with the mode.
- Q4: stored layouts from before this change cannot tell an explicit mode from an implicit one, so they keep their stored mode.
- Q5: a sidebar workspace or project click closes the session view, project details and the archive view, the same as the palette's workspace path.
- Q6: tag unwrapping lives in the shared, harness-independent name rule; names already set are not repaired (the user can rename).
- Q7: the default-mode setting is stored in the app settings key-value store like the other renderer settings; no new IPC channel and no schema change.
- Q8: the visible-frame check reuses the existing "pan only when not fully visible" logic used on return from a session; no new centring rule.
- Q9: the default side-pane mode is split view, set in a new settings card "Side pane" (user: "w Ustawienie trybu domyślnego: nowa karta 'Side pane' tryb domyslny to split view", confirmed "Tak, split view").
- Do not change the Terminal/Files chords, the focus chord or the Replace/Split layout geometry rules (width limits, 320 px minimum).
- Do not change omp hook behaviour or the hook payloads.
- Q10 (testing): R9–R12 came from the user's live check after acceptance and belong to this change (PR #25), not a new task. The omp hook gets only the indent of its own status text (R9); its payloads are unchanged.
- Q11 (testing): newer tmux options are version-gated (`tmux -V`, read once per process), because tmux refuses an unknown option and would stop the whole start chain.

## UX/UI decisions

- D1: Pointer cursor is one global rule in `src/renderer/styles/base.css` (next to the existing `button` rule, :86-:119). It covers `button`, `[role=menuitem]`, `a[href]`, `[role=tab]` and clickable rows, and it excludes disabled elements with `:not(:disabled):not([aria-disabled="true"])`. Children inherit it (`cursor: inherit` on text and icon children), and `pointer-events` is not disabled on them. Resize and drag handles and text inputs keep their cursor. Reason: one rule on the item, so a click on text or an icon inside it behaves the same. R4 asks for the whole area, children included.
- D2: The default side-pane mode is a new "Side pane" card in Settings > General, placed right after the Terminal card (`src/renderer/settings/GeneralView.tsx:183-193`) and before the hidden-paths setting (:194). It is an h3 card like the others, with a `SegmentedControl` labelled "Default side-pane mode" and two options, "Full view" and "Split view". Until the stored value is read, the card shows nothing of its own: it is inside the same `load.state === 'ready'` branch, so the existing "Loading settings" skeleton (:143) covers it, and the control never shows a wrong value first. The default value is Split view (R5, Q9). Reason: two mutually exclusive values fit the existing segmented control better than a checkbox. The card pattern matches the other settings groups.
- D3: A short description sits under the control: "Used by sessions that have not changed their own mode." (exactly this string, also in the UX criterion). Reason: it makes the per-session override (R5, Q4) discoverable. It is plain text, linked to the control with `aria-describedby`.
- D4: The setting saves immediately on change, like Keep awake. On a failed save the control reverts and shows the existing "Could not save this setting. Try again." banner. Reason: this is the established pattern in GeneralView, and it keeps the loading and error states the same.
- D5: Mode button name and tooltip are the same string, built with `withChord(label, chord)`. Split view shows "Switch to full view (⌘D)". Full view shows "Switch to split view (⌘D)". On Linux the chord is Ctrl+Shift+D. The strings go in `strings.ts`, and the chord comes from the shared shortcut table. Only the mode button loses `aria-pressed` (Q3, `src/renderer/shells/SidePane.tsx:67`); the Terminal and Files switch buttons keep theirs (:39). The button keeps its place and icon, and no extra live announcement is needed. Reason: the accessible name and the tooltip never disagree, nothing is hardcoded (R8), and the name already states the resulting action. (D6 was merged into this decision; the id stays unused.)
- D7: The mode chord appears in the shortcut list and the keyboard settings with the label "Toggle side-pane mode", in the "Terminal" group of `shortcutGroups` (`src/shared/shortcuts.ts:195-205`), next to "Switch between session and shell" and "Switch between session and files". Reason: R7 says "like the other chords", and that group already holds the side-pane chords, so the list stays one place.
- D8: With the pane hidden, the chord changes the mode silently and does not show the pane. The next time the pane is shown it uses the new mode, with no toast. Reason: R7 says the pane stays hidden, and a toast would be noise for a state the user will see next.
- D9: The Terminal and Files switch buttons show "Terminal (⌘J)" and "Files (⌘⇧F)" in their tooltips (macOS chords; Linux chords come from the table). The accessible name stays the plain label, so screen readers do not read the chord twice. The shell button shows "Open shell (⌘J)" or "Hide shell (⌘J)" on macOS (Linux: the `toggleShell` chord from the table, `src/shared/shortcuts.ts:56`), following its current state. Reason: this follows the existing 020 D4 pattern, "Label (chord)". A control whose action has no chord keeps its plain label.
- D10: Menu items whose action has a chord show it next to the label, muted and aligned at the end of the row (the existing `shortcut` field of `MenuItem`, `src/renderer/ui/Menu.tsx:18,147`). The complete list today: the zoom menu items "Zoom in", "Zoom out" and "Reset zoom to 100%" (`src/renderer/projects/ZoomControl.tsx:41-43`), and the session menu items that get a chord through the `chords` argument of `sessionMenuItems` (`src/renderer/sessions/sessionMenu.ts:48`; today the open view's "Search history"). A menu item with no chord shows none. Reason: R8 requires it, and it matches the existing menu style.
