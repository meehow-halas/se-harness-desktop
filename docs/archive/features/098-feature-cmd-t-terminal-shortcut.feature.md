---
id: 098-feature-cmd-t-terminal-shortcut
title: Cmd+T opens the terminal on macOS
status: done
type: feature
depends: []
relates: [018-keyboard-shortcuts, 029-open-a-shell-from-a-session-workspace-or-project, 031-browse-project-workspace-and-session-files-in-the-side-pane, 032-preview-files-in-the-side-pane, 079-feature-focus-aware-side-pane-shortcuts]
tracker:
ui: true
---

# Cmd+T opens the terminal on macOS

## Abstract

On macOS the Terminal pane opens with Cmd+J or Cmd+Shift+T, but users used to iTerm press Cmd+T. This task makes Cmd+T do the same as Cmd+Shift+T, for software engineers who use the terminal from the app.

## Requirements

- On macOS, Cmd+T runs the existing Terminal chord everywhere Cmd+Shift+T does (session view, project or workspace pane, canvas with a selection), with the same show, focus and hide behaviour (079). It opens no new terminal or tab.
- Cmd+J and Cmd+Shift+T keep working. Cmd+J stays the chord shown in the macOS menu, tooltips and context menus.
- The keyboard shortcuts list shows Cmd+T with the other chords of this action.
- Linux does not change: Ctrl+Shift+T only; Ctrl+T keeps reaching the harness and the shell.
- The keyboard shortcuts guide page (`docs/guide/keyboard-shortcuts.md`) lists the Terminal chords, including Cmd+T.

## Acceptance criteria

- macOS, session view, Terminal hidden, focus in the harness: Cmd+T shows the Terminal and focuses it, and no "t" reaches the harness.
- macOS, focus in the Terminal: Cmd+T hides the pane and focus returns to the harness.
- macOS, split view, Terminal shown, focus in the harness: Cmd+T moves focus to the Terminal and leaves it shown.
- macOS, canvas with a project or workspace selected: Cmd+T opens its shell, as Cmd+Shift+T does.
- Cmd+J and Cmd+Shift+T behave as before; the menu accelerator stays Cmd+J.
- Linux: Ctrl+T is not an app chord; the Terminal chords are unchanged.
- The shortcut list shows Cmd+J, Cmd+T and Cmd+Shift+T on macOS, and only Ctrl+Shift+T on Linux.
- UX: on macOS the Keyboard shortcuts dialog shows one row "Switch between session and shell" with ⌘J, ⌘T, ⇧⌘T in that order, separated by "or"; on Linux it shows only Ctrl+Shift+T.
- UX: Terminal tooltips and context menus still show ⌘J, and the macOS menu has no added item.
- UX: with a dialog, the command palette or a menu open, Cmd+T has the same effect as Cmd+Shift+T.
- UX: Cmd+T adds no new visible element (toast, hint or tab).
- UX: the guide's "Switch between session and shell" row lists Cmd+J, Cmd+T and Cmd+Shift+T, and states that Linux has Ctrl+Shift+T only.

## Architectural decisions

- One more macOS-only row for the existing Terminal action in the shared shortcut table, with no new action. Why: matching and the shortcut list already read that table.
- macOS only. Why: on Linux Ctrl+T belongs to the harness (omp shows thinking) and the shell.
- No existing behaviour, config key or public contract is removed or changed incompatibly.

## UX/UI decisions

- Shortcut list: the existing row "Switch between session and shell" shows ⌘J or ⌘T or ⇧⌘T, with the dialog's current rendering; no new row and no label change. Why: one action, one row, plain Cmd chords first.
- Hints stay ⌘J: tooltips, context menus and the macOS menu; no second menu item. Why: one shown chord per action.
- No new feedback or state: Cmd+T only shows, focuses or hides the Terminal as Cmd+Shift+T does, also with a dialog, the palette or a menu open. Why: an alias must not behave differently.
- Guide: one table row "Switch between session and shell" with "Cmd+J, Cmd+T or Cmd+Shift+T (Linux: Ctrl+Shift+T only)". Why: the label matches the in-app list, and the page's "use Ctrl in place of Cmd" note would otherwise suggest Ctrl+J and Ctrl+T on Linux.
