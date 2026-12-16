---
id: 046-feature-files-context-menu-open-in-terminal
title: "Files: menu kontekstowe z „Otwórz w terminalu”"
status: done
type: feature
depends: []
relates: []
tracker:
ui: true
---

# Files: menu kontekstowe z „Otwórz w terminalu”

## Abstract

Every file and directory in the Files panel gets a right-click context menu. Its first item is "Open in terminal" (Polish: "Otwórz w terminalu"): focus moves to the Terminal set to the target directory, or, for a file, to the directory that contains it. It works in the session panel and in the workspace and project panels. Backlog source: `docs/backlog/files-context-menu-open-in-terminal.md`.

## Requirements

- Right-click on any row of the Files tree (file or directory) opens the item menu. "Open in terminal" is its first item. The menu is also opened by Shift+F10 and the ContextMenu key on the focused row.
- The target is the clicked row (or the focused row for a keyboard-opened menu). The existing right-click behaviour stays: the row becomes focused and, if it was not selected, the only selected row.
- Target directory: the directory's own absolute path; for a file, its parent directory.
- Both Files modes get the item. In `mode="scope"` (workspace, project) the menu holds only this item. "Insert path into session" stays session-only and keeps its position after "Open in terminal" in session mode.
- Choosing the item shows the Terminal pane of the same scope (session: the side pane, in Replace and Split; workspace and project: the full pane) and moves focus into the terminal.
- Terminal not running for that scope (absent or exited): a new shell starts in the target directory. This needs an optional `cwd` on `shell.open`; without it the cwd stays as today (`cwdFor(scope)`).
- Terminal already running: the app sends `cd -- '<path>'` plus Enter to it through `shell.input`. The path is quoted for POSIX shells, so spaces, apostrophes and other special characters are safe. Known limit, documented: best effort. If a foreground program runs in that terminal, the command goes to that program.
- Target directory missing: the same error as today for a shell whose folder is gone (`Can't start a shell: the folder <path> no longer exists.`), shown as a toast. A running shell is left untouched.
- The menu label comes from `STRINGS` (no hardcoded UI text). Update the user guide in `docs/guide/` where Files and the terminal are described.

## Acceptance criteria

- Right-click on a directory shows "Open in terminal" first; after choosing it, focus is in the Terminal and its working directory is that directory.
- Right-click on a file: Terminal in the directory containing the file.
- The same in workspace and project Files panels (menu with this single item).
- Session mode still offers "Insert path into session" and it behaves as before (Enter, menu, drag).
- Keyboard: Shift+F10 or the ContextMenu key on a focused row opens the menu with the item in both modes.
- A path with a space and an apostrophe lands in the right directory (the `cd` is correctly quoted).
- Terminal not running: a new shell starts directly in the target directory.
- Target directory missing: a toast with the existing error; running shell not changed.
- Tests fail if the target directory for a file is its parent, if quoting is dropped, or if the `cwd` on `shell.open` is ignored.
- UX: menu item has an accessible name and is reachable by keyboard; Esc closes the menu and returns focus to the row (existing Menu behaviour).
- UX: right-click on a file or directory row in the session, workspace and project Files panels opens a menu whose first item is "Open in terminal".
- UX: in workspace and project Files the menu has exactly one item; in session Files it has "Open in terminal" first and "Insert path into session" second.
- UX: Shift+F10 and the ContextMenu key on a focused row open the same menu anchored to that row, in both modes, with the first item focused.
- UX: choosing the item closes the menu, shows the Terminal pane of the scope and puts keyboard focus in the terminal.
- UX: Esc or an outside click closes the menu without action and returns focus to the row.
- UX: with a missing target directory the existing error toast is shown, no menu stays open and a running shell is unchanged.
- UX: the item label comes from `STRINGS` and its accessible name equals the label.
- UX: right-click on the empty tree area or on loading, error or empty rows does not open the item menu.

## Architectural decisions

- Running shell: `cd` through `shell.input` (Q1: A) rather than ending the shell and starting a new one. It keeps history and running processes, at the cost of the foreground-program limit above. The app cannot detect a foreground program.
- Shell not running: pass the directory as an optional `cwd` to `shell.open` (`src/shared/api.ts`, `src/main/shells/ipc.ts`, `src/main/shells/shellService.ts`) (Q2). The directory is validated with the existing `isExistingDirectory` check.
- Reuse the existing item menu (`useMenu`, `Menu`) in `FilesPanel`; add an `onOpenInTerminal(directoryAbsolutePath)` callback supplied by `ProjectsView` (it owns pane switching and focus: `openShell`, `focusPaneContent`). The scope-mode menu is created only for this item (Q3).
- Target is the clicked or focused row, not the whole selection (Q4).
- Do not change: Insert path, drag and drop, previewer, file watchers.
- Version: the change is under `src/`, so it needs a version bump (new behaviour, backward compatible: minor, approval required) and a `CHANGELOG.md` entry.

## UX/UI decisions

- Component: the shared `Menu` / `useMenu` from `src/renderer/ui/Menu.tsx`; no new component, no new style. Menu label: `STRINGS.files.region(name)`. Reason: consistent look, keyboard and focus behaviour for free.
- Items: "Open in terminal" first, no `separatorBefore`. Session mode: "Insert path into session" second. Scope mode: only the first item. The label is a new `STRINGS.files` key, English text "Open in terminal"; accessible name equals the label; no shortcut shown.
- Opening: right-click and Shift+F10 / ContextMenu in `FilesPanel` no longer require a session; both modes, every file and directory row. Right-click calls `preventDefault` and keeps today's focus and selection. The keyboard anchors the menu to the focused row with `openAtElement`. No menu on the empty area or on loading, error or empty rows.
- After choosing: the menu closes, the Terminal pane of the scope is shown, focus goes into the terminal input (`openShell` / `focusPaneContent`). Focus returns to the row only on Esc or an outside click.
- States: no success toast (the terminal showing is the feedback). A missing target directory shows the existing error toast ("Can't start a shell: the folder <path> no longer exists."), no menu stays open, a running shell is untouched. The item is never disabled and the directory is not pre-checked.
- A running terminal receives the `cd` as visible typed input; this is accepted as feedback. The foreground-program limit is explained in the user guide.
- Accessibility: keyboard reachable, first enabled item focused on open, no colour-only names, no icon-only item, the path is not announced. Reduced motion and contrast come from the shared `Menu`.
- Docs: the user guide describes right-click and keyboard opening and the foreground-program limit.
