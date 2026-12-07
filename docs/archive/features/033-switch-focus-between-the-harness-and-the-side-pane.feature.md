---
id: 033-switch-focus-between-the-harness-and-the-side-pane
title: Switch focus between the harness and the side pane
status: done
type: feature
depends: []
relates: [031-browse-project-workspace-and-session-files-in-the-side-pane, 032-preview-files-in-the-side-pane]
tracker:
ui: true
---

# Switch focus between the harness and the side pane

## Abstract

In the open session view the engineer works in two places: the harness terminal and the side pane (Terminal or Files). The existing Terminal and Files chords show, hide or switch the pane, so in Split they cannot move focus to a visible pane and back without hiding it. This task adds one keyboard chord, Cmd+` on macOS and Ctrl+` on Linux (the "focus chord"), that moves focus between the harness and the side pane whichever kind the pane shows. It leaves the pane open.

## Requirements

### Chord

- New app action "Switch focus between session and side pane", bound to Cmd+` on macOS (`event.code` `Backquote`, Meta held, no Shift, no Alt, no Ctrl) and to Ctrl+` on Linux (`Backquote`, Control held, no Shift, no Alt, no Meta) (Q1; the macOS key was changed from Ctrl+` to Cmd+` by the user on 2026-12-07).
- The chord works from anywhere in the open session view: the harness terminal, the shell terminal, the Files tree, the file previewer. It is taken before a terminal sees it: no bytes reach the harness or shell PTY.
- On the canvas and in the full-body workspace or project pane (no harness) the chord does nothing.
- With a modal dialog or the palette open the chord follows the existing rule for app chords (it waits).

### Behaviour in the session view

- Split, pane shown: focus inside the pane → focus goes to the harness terminal. Focus anywhere else (the harness terminal, the session bar, nothing focused) → focus goes into the pane. The pane stays shown and its kind, width and mode do not change.
- Replace, pane shown: the body switches to the harness and focus goes to the harness terminal (the pane is hidden, as the existing hide does) (Q2).
- Pane hidden (Replace or Split): the pane is shown with its last kind (the stored layout `kind`, Terminal by default) and focus goes into it (Q3).
- Focus into the pane goes to the element in the pane that last had focus, when it is still in the pane. Otherwise it goes to the pane's default target: the shell terminal for Terminal, the tree's focusable row for Files.
- The existing Terminal and Files chords (Cmd+J, Cmd+Shift+T, Cmd+Shift+F, Ctrl+Shift+T, Ctrl+Shift+E) and Cmd/Ctrl+W keep their current behaviour.

### Discoverability

- The action appears wherever the chord table is shown: the shortcut list (Terminal group), Settings > Keyboard, and the macOS Session menu with Cmd+` as its accelerator. The menu item is enabled only when a session view is open, like the Terminal and Files items.
- A screen-reader announcement names where focus went (harness or the pane kind), as the existing pane toggles announce.

### Pane kind switch (user request, 2026-12-07)

- The Terminal | Files switch in the side-pane bar (031 D3) is shown as a compact segmented control: both kinds sit on one recessed track, the selected kind is a raised chip, the other kind is muted text. Its behaviour, labels, markup and `aria-pressed` state do not change.

## Acceptance criteria

- macOS and Linux, Split, Terminal shown, focus in the harness: the focus chord focuses the shell terminal; the focus chord again focuses the harness terminal; the pane stays shown throughout.
- Split, Files shown, focus in the harness: the focus chord focuses the Files tree; after moving to the previewer, the focus chord to the harness and the focus chord back, focus returns to the previewer.
- Split: the pane kind, width and mode stored for the session are the same before and after any number of focus chord presses with the pane shown.
- Replace, pane shown: the focus chord shows the harness in the body with focus in its terminal; the focus chord again shows the pane with the same kind and focuses it.
- Pane hidden, last kind Files: the focus chord shows Files and focuses the tree; with no stored layout the pane opens as Terminal.
- The focus chord pressed in the harness or the shell terminal sends no bytes to either PTY.
- On macOS, Ctrl+`, Cmd+Shift+` and Cmd+Alt+` do not run the action. On Linux, Cmd+` does not run it. On both, Ctrl+Shift+` and Ctrl+Alt+` do not run it.
- On the canvas and in a workspace or project full-body pane the focus chord does nothing; the macOS menu item is disabled there.
- Cmd+J, Cmd+Shift+T, Cmd+Shift+F (Linux Ctrl+Shift+T, Ctrl+Shift+E) and Cmd/Ctrl+W behave as before (031, 032).
- The shortcut list and Settings > Keyboard show ⌘` on macOS and Ctrl+` on Linux for the new row; the macOS Session menu shows the item with the Cmd+` accelerator.
- A focus into the pane asked in one session (pane hidden or Replace, waiting for the pane to mount) never lands in another session: switching sessions before the pane mounts drops it. A remembered pane element is reused only in the session where it had focus.
- The Terminal | Files switch shows both kinds on one recessed track with the selected kind raised, in the light and the dark theme. Clicking it, its labels and its `aria-pressed` state behave as before (031).
- UX: After the focus chord the destination element shows the standard focus ring, and no other element in the session view has it.
- UX: Entering the Files pane with nothing remembered focuses the selected tree row. With no selection it focuses the first row. The tree has exactly one Tab stop.
- UX: Entering the pane from the harness focuses the element that last had focus in the pane, and falls back to the default target when that element is gone.
- UX: Entering the harness always focuses the harness terminal input.
- UX: With a hidden pane or in Replace, focus lands in the pane only after it is rendered and visible. Focus is never on a hidden element.
- UX: Each focus chord press that moves focus makes one polite announcement naming the destination (harness, Terminal or Files), in the UI language. A press that does nothing announces nothing.
- UX: The row "Switch focus between session and side pane" is in the Terminal group of the shortcut list and in Settings > Keyboard. It is localised in every shipped language and uses the same key formatter as the other rows.
- UX: The macOS Session menu item sits next to Terminal and Files. It is disabled without an open session view and is enabled with one.
- UX: Pressing Tab or Shift+Tab after the focus chord moves focus within the destination. Nothing is trapped.

## Architectural decisions

- One more action in the shared chord table (`src/shared/shortcuts.ts`, 018): matching, the shortcut list, Settings > Keyboard, the macOS menu and enablement all come from it. No separate key listener.
- Renderer-only focus management in the session view. No Electron `globalShortcut`: the app has one window and the chord is meant only while it is focused.
- Cmd+` on macOS and Ctrl+` on Linux. Originally Ctrl+` on both, because macOS uses Cmd+` to cycle an app's windows; the user chose Cmd+` on macOS on 2026-12-07. Unverified: whether the app's menu accelerator takes precedence over the system window cycling. The code `Backquote` is free in the chord table and in `src/renderer/terminal/chords.ts` (checked 2026-12-07). Cost: Ctrl+` (NUL) no longer reaches the PTY on either platform. Claude Code does not use it; other harnesses not verified.
- The terminal key handler already withholds every chord-table match from the PTY (`src/renderer/terminal/TerminalView.tsx:241-245`), so no terminal-specific change is needed.
- Replace and hidden-pane cases reuse the existing layout update and focus helpers of the pane toggles (029, 031). They add no new layout state. The stored session layout format does not change. Remembering the last-focused element in the pane is in-memory, per open view, not persisted.
- Do not change the meaning of the existing Terminal and Files chords, `togglePane` semantics, the stored layout format, the database schema, sehd's protocol, or the harness profiles.
- What a press does is decided by a pure function `focusSwitch(layout, split, inPane)` in `src/renderer/shells/sessionLayout.ts`, next to `togglePane`. It returns `to-harness`, `to-pane`, `hide-pane` or `show-pane`; the session view only applies that plan (focus, layout update, announcement). Reason: the case table is unit-tested without a DOM (Consultant pass 1, 2026-12-07).
- The remembered pane element and the pending pane focus belong to the open session: the memory is keyed by session id, and a session change drops a pending focus. Neither is persisted.
- Announcement texts live in `src/renderer/projects/strings.ts` (`switchFocus`). The project has no i18n library and ships English only (`src/renderer/projects/strings.ts:1`), so that file is the one place for every shipped language.
- The kind switch restyle is CSS only (`.side-pane__kinds` in `src/renderer/styles/sessions.css`), from existing tokens (`--color-track`, `--shadow-pressed`, `--gradient-selected`, `--selection-tab`, `--control-h-sm`, `--radius-control`), matching the project tabs. `src/renderer/shells/SidePane.tsx` does not change. It is outside the focus chord itself and was added on the user's request (2026-12-07).

## UX/UI decisions
- D1: Focus ring and no visual change. The chord changes focus only, with no new chrome, overlay or toast. The focused element shows the existing `:focus-visible` ring. Reason: the pane's layout stays untouched (Split keeps width and mode).
- D2: Focus target on entering the pane, in order. (1) The element that last had focus in the pane, if it is still mounted and focusable. (2) For Terminal, the shell terminal. (3) For Files, the tree's focusable row, which is the selected row if there is one, otherwise the first row. Reason: roving tabindex gives a single tab stop, and returning to the previewer after a round trip matches the requirement.
- D3: Focus target on entering the harness. It is always the harness terminal's input, with no remembered element. Reason: the harness has one interaction point.
- D4: Hidden pane or Replace. The pane appears with the existing show animation or transition of the Terminal and Files chords. Focus moves only after the pane is mounted, so it does not land on an element that is not there yet. Reason: avoids a focus loss on mount.
- D5: Screen-reader announcement. It goes through the existing polite live region used by the pane toggles. The text names the destination: "Focus: harness", "Focus: Terminal", "Focus: Files". It goes through the project's i18n (new keys in every locale). It is sent once per press, and nothing is announced when the chord does nothing (canvas or workspace). Reason: consistent with the existing toggles.
- D6: Discoverability copy. The action label is "Switch focus between session and side pane", through i18n. The shortcut list puts it in the Terminal group. Settings > Keyboard shows it as a row like the others. The key is shown as ⌘` on macOS and as Ctrl+` on Linux, using the same formatter as the other rows. Reason: reuses the chord table's formatter.
- D7: Accessibility. The chord is a non-text shortcut (WCAG 2.1.4). It needs only the Cmd (macOS) or Control (Linux) modifier and is app-scoped, and it is listed in Settings > Keyboard. Focus never lands on a hidden or `inert` element. A keyboard user is never trapped, because the chord is a toggle and Tab works as before. Reason: WCAG 2.2 AA baseline.
- D8: The macOS Session menu item sits next to the Terminal and Files items, with the Cmd+` accelerator. It is disabled without an open session view, like those items. Reason: consistent with the menu.
- D9: Reuse. The shortcut row, menu item and enablement come from the chord table. The pane focus and show helpers come from 029 and 031. The live region and i18n are the existing ones. No new component or token.
