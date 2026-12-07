---
id: 031-browse-project-workspace-and-session-files-in-the-side-pane
title: Browse project, workspace and session files in the side pane
status: done
type: feature
depends: [029-open-a-shell-from-a-session-workspace-or-project]
relates: []
tracker:
ui: true
---

# Browse project, workspace and session files in the side pane

## Abstract

While an agent works in a session, the engineer wants to see the directory tree the agent works in and point the agent at a file or folder without typing its path. This task adds a second kind to the side pane from 029: next to Terminal (the shell) there is now Files, a read-only directory tree of the session's, workspace's or project's directory. From a session's Files the user drags items onto the harness or uses "Insert path into session" to put their paths into the agent's input. Viewing file contents comes in a later task; this task leaves a seam for it but does not build it.

## Requirements

### Files pane

- The side pane (029 D15) has two kinds: Terminal (the existing shell) and Files. Only one kind is shown at a time in the pane slot; both use the same layouts (Replace, Split), width, splitter, visibility and focus rules as 029.
- Files is available for a session, a workspace and a project. Its root is the same directory the shell would start in for that scope (029: session → its directory, else its workspace's, else its project's; workspace → its directory, else its project's; project → its directory).
- No directory for the scope: Files is not offered (or disabled with the reason), as for the shell. Root directory no longer exists: no tree, an error naming the path.
- A workspace's or project's Files opens full-body in the open-view layout, like its shell (029 D2).
- Files is read-only: no create, rename, move, delete, edit or open-in-external-app action. The app never writes to the browsed directory.

### Tree

- The tree shows the root's entries; a directory's entries are read only when it is expanded (lazy).
- Order inside a directory: directories first, then files, each alphabetically.
- Dotfiles are shown.
- Hidden paths: a list of glob patterns stored as an app setting (General settings), default `[".git"]`. The user can add and remove patterns (so `.git` can be shown). An entry that matches a pattern is not shown, and neither is anything inside it.
- Entries ignored by git (`.gitignore` and git's other ignore sources) stay visible and are shown dimmed. This is independent of the hidden-path list. Outside a git repository, or when git is not available, nothing is dimmed and the tree still works.
- Symbolic links are shown as entries and are never expanded.
- An expanded directory refreshes by itself when its entries change (only expanded directories are watched, not recursively). A "Refresh" action re-reads every expanded directory.
- An unreadable directory shows an error in place of its entries; the rest of the tree keeps working.
- The expanded state of each scope's tree is kept while the app runs (switching kind, hiding the pane or leaving the view keeps it); it is not kept across a relaunch.
- Keyboard: tree navigation with Up/Down; Right expands a directory (or moves to its first child), Left collapses it (or moves to its parent).

### Pointing the agent at files (session Files only)

- In Split, the user can drag one or more items from Files onto the session's harness terminal. A drop inserts their paths into the harness input.
- In session Files, in any layout, every item has an "Insert path into session" action (item menu, and Enter on the selected item). It inserts the item's path into the harness input, shows the harness (Replace: switches the body to the harness; Split: keeps the pane) and moves focus to the harness terminal.
- Inserted text: absolute paths, each shell-quoted when it contains a space or a shell special character, separated by single spaces, followed by one trailing space. No `@` prefix. Inserted as text only, never followed by Enter.
- Workspace and project Files have no drop target and no "Insert path into session" action.
- Dropping files from outside the app (Finder, file manager) onto the harness is out of scope.

### Keyboard shortcuts (fixed bindings)

| Action | macOS | Linux |
|---|---|---|
| Terminal (`toggleShell`) | Cmd+Shift+T (unchanged) | Ctrl+Shift+T (unchanged) |
| Files (new action) | Cmd+Shift+F | Ctrl+Shift+E |
| Search in terminal (`search`) | Cmd+F only (Cmd+Shift+F no longer searches) | Ctrl+Shift+F (unchanged) |
| Back to canvas / hide pane (`backToCanvas`) | Cmd+W (unchanged) | Ctrl+Shift+W (unchanged) |

- The Terminal and Files chords act in the open-session view, in both layouts, with the same rule:
  - pane hidden: shows the pane with that kind;
  - pane shows that kind: hides the pane (Replace: back to the harness);
  - pane shows the other kind: switches the pane to that kind.
- Showing the pane, or switching its kind, moves focus into the pane's content (the shell terminal, or the Files tree). Hiding it moves focus to the harness terminal.
- Cmd/Ctrl+W with focus in the shown pane hides the pane (either kind), focus to the harness; otherwise it leaves the session view (029 D4 generalised from the shell to the pane).
- The shortcut list, the macOS app menu and the menu enablement show the Files action; the existing "Hide shell (when the shell has focus)" row covers both kinds.

### Future content preview (seam only)

- This task does not show file contents and adds no IPC that reads file contents.
- The design must let a later task add a read-only preview of the selected file without changing the tree's data contract, the pane kinds or the stored layout format (see Architectural decisions).

## Acceptance criteria

- Session view, Replace: Cmd+Shift+T toggles harness ↔ Terminal; Cmd+Shift+F toggles harness ↔ Files; with Terminal shown Cmd+Shift+F shows Files, with Files shown Cmd+Shift+T shows Terminal. Linux: Ctrl+Shift+T and Ctrl+Shift+E do the same.
- Session view, Split: the same chords show, hide or switch the right pane; the harness stays visible throughout.
- After showing or switching, focus is in the pane content; after hiding, focus is in the harness terminal.
- On macOS Cmd+F opens search in the terminal and Cmd+Shift+F does not; on Linux Ctrl+Shift+F still opens search and Ctrl+Shift+E opens Files.
- Cmd/Ctrl+W with focus in a shown Files pane hides it and focuses the harness; with focus elsewhere it leaves the session view.
- Switching between Terminal and Files keeps the shell process and scrollback, and keeps the Files tree's expanded state.
- Files of a session, workspace and project show the entries of the same directory the shell starts in for that scope; a scope without a directory does not offer Files; a removed root shows an error naming the path and no tree.
- A directory with many entries is not read until expanded (no recursive read of the root on open).
- With the default setting `.git` is not shown; removing `.git` from the list shows it; adding a pattern (e.g. `node_modules`) hides matching entries and their contents; the setting survives a relaunch.
- In a git repository, a file listed in `.gitignore` is shown and dimmed; a dotfile such as `.github` is shown and not dimmed; in a directory that is not a repository nothing is dimmed.
- A symlink to a directory is shown and cannot be expanded.
- Creating or deleting a file in an expanded directory from outside the app appears in the tree without a manual refresh; "Refresh" re-reads all expanded directories.
- No tree action creates, renames, moves, deletes or writes any file; a request for a path outside the scope root is refused by the main process.
- In Split, dragging `a b.txt` and `src` from session Files onto the harness inserts `'/abs/a b.txt' /abs/src ` (absolute, quoted only where needed, trailing space) into the harness input and sends no Enter.
- "Insert path into session" (menu or Enter) in Replace inserts the path in the same format, switches the body to the harness and focuses it; in Split it inserts and focuses the harness.
- Workspace and project Files offer no "Insert path into session" and accept no drop.
- The stored session layout from 029 (no kind field) still loads and opens with Terminal as the pane kind.
- UX: a project and a workspace menu show "Browse files" directly after "Open shell"; for a scope without a directory it is disabled and shows "No directory set".
- UX: the command palette shows "Browse files" under the same condition as "Open shell"; the macOS app menu shows "Browse Files" and "Switch Between Session and Terminal"; the shortcut list has the Files row and the row "Hide side pane (when it has focus)".
- UX: the pane bar shows a "Terminal | Files" switch with `aria-pressed` on the shown kind, in the session pane and in the full-body pane.
- UX: tree rows list folders first, then files, case-insensitive alphabetical; a symlink has a link icon, no chevron, and an accessible name ending ", symbolic link".
- UX: an ignored entry is dimmed and its accessible name ends ", ignored by git"; a dotfile that is not ignored is not dimmed.
- UX: the tree has `role="tree"`, `treeitem` rows with `aria-expanded` (folders), `aria-level` and `aria-selected`, one tab stop, and Home/End moving to the first/last visible row.
- UX: an expanding folder shows a loading indicator; an empty folder shows "Empty folder"; an unreadable folder shows "Can't read this folder." with its reason and "Try again" while the rest of the tree works; a missing root shows "Folder not found: <path>" and no tree.
- UX: "Refresh" is a labelled icon button with a tooltip and is disabled and `aria-busy` while it runs.
- UX: Enter on a session Files item inserts its path; in workspace and project Files Enter inserts nothing and no item menu is offered.
- UX: in Split, a drag of an item from session Files shows a drag image with the name (or "N items"), and the harness shows a drop outline only for that app drag type, not for OS files.
- UX: Replace after "Insert path into session": the body shows the harness with focus in its terminal; after hiding the pane, focus is in the harness.
- UX: the workspace and project Files fill the body, show the scope name in the bar, a "Back" button and no Split toggle.
- UX: General settings has a "Files" card listing the hidden-path patterns (default `.git`); each row has a remove button named "Remove <pattern>"; Add rejects an empty or duplicate pattern with an error linked by `aria-describedby`; an empty list shows "No hidden patterns".
- UX: the expanded state of a scope's tree is the same after switching to Terminal and back, and a folder that no longer exists is collapsed without an error.

## Architectural decisions

- Files is a second `SidePaneKind` in the existing generic side pane (`src/renderer/shells/SidePane.tsx`, 029 D15), not a new panel: layout, width, splitter, visibility and focus rules stay owned by the pane.
- The stored session layout (`session.shellLayout.<id>`, `src/renderer/shells/sessionLayout.ts`) gains an optional `kind` field (`shell` | `files`); a missing or unknown value reads as `shell`. Existing field names stay, so stored values from 029 remain valid. No table or migration.
- Directory listing runs in the main process behind new IPC calls that take a scope (as `ShellScopeDto`) and a path relative to the scope root. The main process resolves the root with the shell's directory rule (one rule, shared with `ShellService.cwdFor` and `shellDirectoryOf`) and refuses any path that resolves outside the root. The renderer never gets general filesystem access.
- Each listed entry carries at least: name, path relative to the root, absolute path, kind (`file` | `directory` | `symlink`), and `ignored` (git). This entry type is the contract a later preview reads from; it is not tied to the tree component.
- Preview seam: the Files pane tracks the selected entry, and its content area is built so a later preview region can sit next to or below the tree, fed by the selected entry and a future read-only content IPC. Enter is bound to "Insert path into session" now; a future "open preview" gets its own action and must not take Enter. No preview IPC, component or placeholder UI ships in this task.
- Git-ignore state comes from `git check-ignore` run by the main process on the listed entries of one directory at a time (batched, stdin); any git failure means "not ignored". No git library is added.
- Hidden-path globs live in the existing app settings key-value store (`settings` table, `src/main/db/keyValueStore.ts`), not in `harness.config.json`. Matching uses no new package (Node's built-in glob matching in Electron 45's Node, or a small local matcher); a pattern without `/` matches an entry name at any depth, a pattern with `/` matches the path relative to the root.
- Watching uses non-recursive `fs.watch` on expanded directories only, released when the directory collapses, the pane hides or the view closes.
- Path insertion goes through the harness terminal's existing paste path (bracketed paste, as `term.paste` in `src/renderer/terminal/TerminalView.tsx`), so the harness treats it as pasted text. The in-app drag carries paths in an app-specific drag data type; drops of OS files are ignored.
- Do not change the session data model, the shell lifecycle from 029, harness profiles, sehd's protocol, or the database schema.

## UX/UI decisions

### Entry points and menu placement

- D1: Project and workspace menus (`src/renderer/projects/objectMenus.ts`) get "Browse files" directly after "Open shell"; disabled with the detail "No directory set" when the scope has no directory, as the shell item is (029 D5). Both items share the same directory rule.
- D2: The command palette gets "Browse files" next to "Open shell", shown only when `currentShellTarget()` is non-null (open session, else current workspace, else selected project). A session has no menu of its own: it uses the palette, the chord and the pane-bar kind switch (D3).
- D3: The pane bar's static title becomes a two-button kind switch "Terminal | Files" with `aria-pressed` on the shown kind, also in the full-body pane (which keeps "Back"). The chords are not discoverable; the switch makes the choice visible.
- D4: The macOS app menu gets "Browse Files" under "Switch Between Session and Shell"; that item is renamed "Switch Between Session and Terminal" so the two read as a pair. The shortcut list gets "Switch between session and files", and "Hide shell (when the shell has focus)" becomes "Hide side pane (when it has focus)" because it covers both kinds.

### Texts

- D5: New `files` block in `src/renderer/projects/strings.ts`: "Files" (title and switch), "Terminal" (switch), "Files: {name}" (region), "Hide files", "Refresh", "Loading…", "Empty folder", "Can't read this folder. {reason}", "Folder not found: {path}", "Insert path into session", "Try again" (unreadable folder and missing root). Short sentences, reason after the problem, as the existing strings.

### Tree appearance

- D6: One line per row: chevron (folders; same icon rotated when expanded), folder or file icon, name. Fixed indent step per level. Long names truncate with an ellipsis and show the full name in a tooltip, so a narrow Split pane stays scannable.
- D7: Ignored entries are dimmed by a muted text/icon token (contrast kept at AA, also when selected). Dimming is never the only signal: the accessible name ends ", ignored by git" (state must not rely on colour alone).
- D8: Order: directories first, then files, each case-insensitive alphabetical; dotfiles sort with the rest, not grouped first. A symlink sorts with files, has a link badge icon, no chevron, and its accessible name ends ", symbolic link".
- D9: First open: root entries listed, all directories collapsed, nothing selected, first row focusable. A restored tree re-expands the directories expanded earlier in this app run; one that no longer exists collapses silently.
- D10: `role="tree"` with `treeitem` rows, `aria-expanded` on folders, `aria-level`, `aria-selected`; roving tabindex; Up/Down, Right/Left as in the spec, Home/End to the first/last visible row; click selects. Enter on session Files runs "Insert path into session"; on workspace and project Files Enter does nothing (the spec reserves it for insert only in a session).
- D11: Loading: an expanding folder shows a spinner in place of its chevron and a "Loading…" child row; the root shows a skeleton of three rows. Empty: "Empty folder" as a dimmed non-focusable child row. Error: an unreadable folder shows its error as a child row with "Try again" and the rest keeps working; a missing root replaces the tree with an error banner and "Try again". Covers loading, empty and error states.
- D12: The Files bar has a "Refresh" icon button (tooltip and accessible name "Refresh") next to the Split toggle and before the hide button; while a refresh runs it is disabled with `aria-busy`, so no second refresh is in flight.

### Item menu (session Files)

- D13: The item menu opens on right-click, the context-menu key and Shift+F10 through `src/renderer/ui/Menu.tsx`, with one item, "Insert path into session". Workspace and project Files have no item menu: a read-only scope has nothing to offer and an empty menu is not shown.

### Pane layouts

- D14: Replace (session): the Files pane fills the body in place of the harness; the bar shows the "Terminal | Files" switch, the Split toggle, Refresh and "Hide files". Hiding returns to the harness with focus there. After "Insert path into session" the body returns to the harness with focus in its terminal.
- D15: Split (session): Files takes the right slot with the stored width and splitter; the harness stays visible. Switching kind keeps width and splitter. A drag shows a drag image with the item name ("N items" for several) and sets the app-specific drag type; the harness shows a dashed drop outline only while such a drag hovers it. A drag of OS files shows no outline and drops nothing.
- D16: Full-body (workspace, project): the tree fills the body like its shell. The bar shows the kind switch, the scope name, Refresh and "Back", and no Split toggle.
- D17: Multi-select by Shift/Cmd-click in session Files (needed to drag several items). A refresh drops selected items that no longer exist.

### Settings: hidden paths

- D18: General settings gets a "Files" card after "Terminal" (heading id `files-heading`): a list of patterns (pattern text and a remove icon button named "Remove {pattern}"), an input "Hidden path pattern" with an "Add" button (Enter also adds), and help text "Entries matching these patterns are hidden in the file tree, with their contents. A pattern without / matches a name at any depth; a pattern with / matches the path from the folder root. Git-ignored files stay visible, dimmed." Default list shows `.git`.
- D19: Validation next to the field, linked with `aria-describedby`: empty ("Enter a pattern"), duplicate ("Already in the list"). Removing needs no confirmation: it only changes what is displayed and is undone by adding it back. A save failure uses the existing settings error banner. The saved list applies to open trees on the next refresh or re-expand. An empty list is valid and shows "No hidden patterns".
