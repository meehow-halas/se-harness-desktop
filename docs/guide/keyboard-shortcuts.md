# Keyboard shortcuts

Open the list with **Cmd+/** (Linux: **Ctrl+Shift+/**), or **Help > Keyboard Shortcuts** on macOS. The list shows the chords for your platform.

## Shortcuts (macOS)

| Action | Shortcut |
|---|---|
| Command palette | Cmd+K |
| Keyboard shortcuts | Cmd+/ |
| Settings | Cmd+, |
| Close dialog or menu | Esc |
| New session | Cmd+N |
| Back to canvas | Cmd+W (Linux: Ctrl+W) |
| Archive session | Cmd+Shift+W (Linux: Ctrl+Shift+W) |
| Next session | Ctrl+Tab, or Cmd+] |
| Previous session | Ctrl+Shift+Tab, or Cmd+[ |
| Next session needing input | Cmd+Shift+J |
| Search in terminal | Cmd+F |
| Focus session bar | Cmd+Shift+B |
| Switch focus between session and side pane | Cmd+` (macOS) / Ctrl+` (Linux) |
| Zoom in / Zoom out / Reset zoom to 100% | Cmd+= / Cmd+- / Cmd+0 |
| Copy / Paste (terminal) | Cmd+C / Cmd+V |

On Linux, use Ctrl in place of Cmd, and Ctrl+Shift where the table shows Shift. The app's list is authoritative.

## Sidebar tree

- Tab moves through every visible row (project, workspace, session) in order; the chevrons and "..." are not Tab stops. Up/Down move across rows; Shift+F10, the Menu key or a right click opens a row's menu.
- Right expands a collapsed workspace; Left collapses an expanded one. On a session row, Left moves focus to its workspace.
- Enter on a session opens it; Enter on a workspace selects it and centres its frame.

## Command palette and global search

- **Cmd+K** opens the palette. Type to search or run an action ("Search or run...").
- With an empty field the palette lists **Needs input**, **This session** (actions for the open session), **Recent sessions** and **Actions**. Without an open session there is no **This session** group. Workspaces and projects appear once you type.
- Typed results are grouped: **Needs input**, **Sessions**, **Worktrees**, **Workspaces**, **Projects**, **Actions**, and **Archived sessions** (always last). The group with the best match comes first.
- Search matches names, context and status words.
- Only actions that can run now are listed. **Archive session** appears only when you type. **Quit SE Harness** is not listed on macOS; use the menu bar there.
- Next / previous session, next session needing input, zoom and Back to canvas are not in the palette: use their shortcuts.
- **Worktrees**: in an open session whose repository has two or more worktrees, type a branch or folder name and press Enter. Files, Changes and the side-pane Terminal then show that worktree; the session and its running shell stay as they are. **shown** marks the worktree Files and Changes show, **current** the session's own one. From a hidden pane, Worktrees or Artifacts, the pane opens on Changes.
- The **Search** button in the sidebar's **Projects** header is the palette's entry point. Unverified: that it always opens the palette.
- **Search history** (Cmd+F) is different: it searches the full text of the open session's terminal history, case-insensitive. It works only when a session view is open. On the canvas, Cmd+F does nothing.

Back to the [guide index](index.md).

## Sources

- src/shared/shortcuts.ts
- src/main/appMenu.ts
- src/renderer/settings/KeyboardSetting.tsx
- src/renderer/projects/ShortcutListDialog.tsx
- src/renderer/projects/CommandPalette.tsx
- src/renderer/projects/shortcutTargets.ts
- src/renderer/projects/SidebarSearchButton.tsx
- src/renderer/projects/ProjectsView.tsx
- src/renderer/sessions/HistorySearchPanel.tsx
- src/main/sessions/historySearch.ts
- src/renderer/terminal/chords.ts
