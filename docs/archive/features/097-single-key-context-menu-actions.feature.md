---
id: 097-single-key-context-menu-actions
title: Single-key actions in context menus
status: done
type: feature
depends: []
relates: [017-visual-redesign-and-theme-switch, 018-keyboard-shortcuts, 043-feature-sidebar-session-menu-parity, 048-feature-archive-session-restore-and-permanent-delete, 061-feature-worktree-view-files-changes, 083-feature-browse-artifacts-from-project-and-workspace-menus-and-palette]
tracker:
ui: true
---

# Single-key actions in context menus

## Abstract

With a context menu open, a letter key only moves focus to an item starting with that letter, and cycles when several do. This task gives the frequent and important actions of each menu a fixed single key that runs the action at once, so that for example right-click then R renames a session. It is for software engineers who use these menus many times a day.

## Requirements

**Behaviour**

- While a menu is open, pressing an item's key runs that item exactly as choosing it with the mouse or Enter does: same focus handling, same dialogs and confirmations.
- The keys work however the menu was opened (right-click, "..." button, ContextMenu key, Shift+F10).
- A key with Cmd, Ctrl or Alt held is not a menu key. Existing global shortcuts behave as before.
- The key of a disabled item does nothing and the menu stays open.
- The key press that runs an action is not passed on: it types nothing into a dialog, field or terminal that the action opens. Holding the key runs the action once.
- Each item with a key shows that key in the menu. Global shortcuts already shown in menus stay.
- In a menu that has item keys, a letter that belongs to no item does nothing (no type-to-focus). Arrows, Home, End, Enter and Esc work as before. Menus without item keys behave as before.

**Keys**

| Menu | Item key | No key |
|---|---|---|
| Session (tile, tree row, open session view) | R Rename, F Search history, S Open shell, A Archive session | Open, Send now, Restart harness, Resume, End session |
| Project (tree, project details) | N New workspace, E Edit, S Open shell, F Browse files | Project details, Browse artifacts, Archive project, Delete project |
| Workspace (tree, canvas frame) | N New session, E Edit, S Open shell, F Browse files | Browse artifacts, Position and size, Collapse / Expand workspace, Delete workspace |
| File tree | T Open in terminal, I Insert path into session | |
| Changes options | C Commit, P Push | Commit + Push, Expand all, Collapse all |
| Worktree row | F Files, C Changes, T Open in terminal | |
| Artifacts tree | C Copy reference, E Export (file, folder or several items) | Export all visible |
| Review note chip | E Edit | Delete |
| Harness profile | E Edit | Set as default, Delete |
| Price row | E Edit | Remove |

- A menu where an item is not offered in the current state simply lacks its key; keys never move to another item.
- No item keys: zoom menu, harness page menu, needs-input list, jump-to-reference lists.
- The keyboard shortcuts guide page (`docs/guide/keyboard-shortcuts.md`) describes the menu keys.

## Acceptance criteria

- In the session menu, pressing R opens the rename of that session (not of the open one, when they differ), and the rename field does not contain the typed "r".
- Every key in the table runs its item in every menu listed for it; no other item has a key.
- Two items of one menu never share a key.
- In the session menu, pressing T (no item key) leaves the menu open and focus where it was.
- With Open shell or Browse files disabled, pressing S or F does nothing and the menu stays open.
- Cmd/Ctrl/Alt combined with an item key does not run the item.
- Destructive or confirmed actions reached by a key (Archive session) still show their confirmation; the key press does not confirm it.
- Delete, Delete project, Delete workspace, End session and Remove cannot be run by a single key.
- A letter typed with Shift or Caps Lock works the same as without.
- Menus without item keys keep type-to-focus.
- UX: every item with a menu key shows its uppercase letter in a bordered box at the right edge; items without a key show none.
- UX: in the open session view, Search history shows the muted unboxed Cmd+F chord followed by the boxed F, and the two do not touch.
- UX: in a menu with keys, the boxes form one column and chords end at the same position, also on items without a key; menus without keys look as before.
- UX: an enabled item has a foreground-colour label and keycap; a disabled item has label, chord and keycap muted.
- UX: a soft-disabled item (Artifacts Copy reference without artifact support, Export with nothing to export) has label and keycap muted like a disabled item, also when focused.
- UX: keycap letters render in the mono font and all keycaps have the same width.
- UX: a missing Worktree row shows its reason under the label and the keycap at the right, with no overlap or clipped label.
- UX: the accessible name of an item does not include the menu key letter, and the item exposes it in `aria-keyshortcuts`.
- UX: the keycap uses theme tokens and its letter has at least 4.5:1 contrast in light and dark, also on the hovered or focused background.

## Architectural decisions

- One mechanism in the shared menu component, with the key declared on each menu item, separate from the display-only global shortcut text. Why: every menu uses that component, and the two have different meanings.
- Keys are fixed per item in code, not derived from labels and not user-configurable. Why: derived letters collide and change with menu state (Q1).
- Keys are matched by physical key, as the app shortcut table does (018). Why: one convention for keyboard handling.
- Only frequent and important actions get a key, with an obvious letter; rare and destructive-without-confirmation actions get none (Q1, Q2). The table is the current recommendation and the user reviews it after planning.
- Design point for the Designer: an item can carry both a global chord and a menu key (for example Search history: Cmd+F and F). The two must be told apart at a glance, and an enabled item must not look disabled (a greyed chord must not read as a disabled item).

## UX/UI decisions

- **Keycap.** A menu key is the uppercase letter in a small bordered box: mono caption text, chip radius, 1px strong border, no fill, foreground colour. A global chord stays muted plain text. Why: the box marks "press this now" and cannot be read as a chord or as a disabled item.
- **Keycap font.** The mono family must actually apply: set it after the `font` shorthand (as `.kbd-setting kbd` does), and give the box a minimum width so all boxes are equally wide. Why: a shorthand set later restores the UI font and boxes of unequal width break the column.
- **Columns.** In a menu with keys, the keycap column is at the right edge and every item reserves it; a chord sits to its left. Label and any reason line stay left, stacked. Menus without keys keep the current layout. Why: keys can be scanned in one column.
- **Disabled.** Label, chord and keycap are all muted and the keycap border is the weak border colour. Its key changes nothing: menu open, focus unchanged. "Disabled" includes soft-disabled items (focusable, `aria-disabled`: Artifacts Copy reference and Export), which get the same muted look. Why: an item whose key does nothing must not look enabled.
- **Feedback.** A key press adds no flash or delay; the menu closes and the action starts as on click.
- **Accessibility.** The keycap is hidden from the accessible name; the item carries `aria-keyshortcuts` with the letter. Single-letter keys act only while the menu has focus (WCAG 2.2 SC 2.1.4).
- **Reuse.** The shared menu and existing theme tokens in both themes; no new colours, no new UI strings.
- **State-dependent menus.** "Menu with keys" is judged by the items currently shown: the Artifacts empty-space menu (only "Export all visible") keeps type-to-focus.
