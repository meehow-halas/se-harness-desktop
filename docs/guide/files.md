# Files

The **Files** panel shows the folder tree of a session, a workspace or a project. It only reads: it never creates, renames or deletes anything.

## Open the panel

- In a session, switch the side pane to **Files** with its Files shortcut (the pane's hint shows it).
- In a workspace or project, open **Files** from its menu. The tree starts at that scope's folder.

## Browse

- Expand a folder with the chevron or a double-click; Arrow keys move through the rows, Left collapses or moves to the parent.
- Select a row with a click; Shift and Cmd/Ctrl extend the selection.
- Selecting a file shows it in the previewer. Selecting a folder leaves the previewer as it is.
- Expanded folders refresh when their contents change on disk.

## Item menu

Right-click a row, or press **Shift+F10** (or the ContextMenu key) with a row focused, to open its menu. The menu works in every Files panel.

- **Open in terminal** is always the first item. It shows the Terminal of the same scope in the row's folder: the folder itself for a folder row, the folder that contains the file for a file row. See [Terminal](terminal.md#open-in-terminal).
- **Insert path into session** appears only in a session's Files panel, after **Open in terminal**. It puts the row's absolute path into the session input. Enter does the same for the focused row, and dragging a row onto the session input does too.

The menu closes with Esc or a click outside it, and focus returns to the row.

## Limits

- The menu acts on the row you right-clicked or focused, not on the whole selection.
- Empty space in the tree and the loading, error and empty rows have no item menu.
