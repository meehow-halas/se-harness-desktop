---
id: 075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle
title: "Artifacts tab: tree, preview, drag to harness, context toggle"
status: in progress
type: feature
depends: [074-feature-artifacts-scoped-markdown-store-and-sehd-artifact-commands]
relates: [076-feature-artifacts-as-agent-context-start-instruction-and-injection, 077-feature-review-notes-on-artifact-previews, 078-feature-export-artifacts-as-md-or-zip, 031-browse-project-workspace-and-session-files-in-the-side-pane, 058-feature-session-review-notes-changes, 059-feature-session-review-notes-files]
tracker:
ui: true
---

# Artifacts tab: tree, preview, drag to harness, context toggle

## Abstract

The user needs to see the artifacts agents keep (074) and point an agent at them without typing. This task adds an Artifacts tab to the side pane next to Terminal, Files, Changes and Worktrees: a read-only tree with a markdown preview, drag to the harness and "Copy reference" that insert `artifact:` references, and a toggle for the `context` flag. The user never edits artifacts here; the agent does that on request.

## Requirements

- New side-pane kind "Artifacts", after Worktrees, for a session, a workspace and a project, with the visibility of 074 (session: project + its workspace + itself; workspace: project + workspace; project: project).
- Tree like Files (031): folders first, then files, each alphabetically; keyboard tree navigation as in Files; updates live from the 074 "tree changed" event, no manual refresh needed.
- Each node shows its scope (project / workspace / session) with the owner's name available (for example in a tooltip).
- Selecting a file shows a read-only markdown preview.
- Dragging a file, a folder or several selected nodes onto the harness inserts their references separated by spaces, without Enter: `artifact:/<path>`, a folder ending in `/`, a reference with a space quoted the way Files quotes paths.
- "Copy reference" in the node's context menu puts the same text on the clipboard.
- A `context` toggle on each node turns the flag on or off through the 074 operation with the node's version; a stale version shows an error and reloads the tree.
- No create, edit, rename, move, rescope or delete action anywhere in the tab.
- In a session whose harness has no artifact support (074: not Claude Code or omp), the tab still browses; drag and "Copy reference" are disabled with the reason shown.
- A keyboard shortcut and an app-menu entry, following the toggle rules of the Terminal and Files chords (031).
- Empty tree and load error states.

## Acceptance criteria

- The tab exists for session, workspace and project, and shows exactly the 074 visible set for that view.
- A change made by an agent appears in an open tab without user action.
- Dragging a file, a folder and two nodes inserts the expected references with no Enter; the same text is copied by "Copy reference".
- The `context` toggle changes the flag; with a stale version an error is shown and the tree reloads.
- The tab offers no editing action.
- In a Cursor Agent or custom-profile session, drag and "Copy reference" are disabled with a reason; browsing and preview work.
- The shortcut and menu entry show and hide the tab like the Files chord does.
- UX: the tab opens with the shortcut Cmd+Shift+A (macOS) / Ctrl+Shift+A (Linux) and the app-menu entry "Browse Artifacts" (next to "Browse Worktrees"), and the same chord/entry hides it, as the Files chord does.
- UX: every node, file and folder, shows a text badge for its own scope, and a child's badge is the same or narrower than its folder's. The tree has one root per project with no scope or owner grouping, and a project folder stays visible when its narrower children are hidden.
- UX: the `context` switch is keyboard-operable, labelled "Include in agent context: <name>", and in 075 the node's context menu contains only "Copy reference" (078 adds read-only export entries).
- UX: Shift/Cmd-click multi-select works as in Files; dragging a selection inserts the space-separated references without Enter.
- UX: loading shows a skeleton and aria-busy. A first-load error shows the "Retry" banner instead of the tree. A later error shows the banner above the kept tree. The empty state ("No artifacts yet. Ask the agent to keep a note, plan or report here.", no create button) and the no-selection placeholder are each visible and distinct.
- UX: after a live update the selection, expanded folders and scroll position are unchanged; when the selected file is removed the preview shows "This artifact was removed." (role=status).
- UX: after "Artifact changed. Reloaded." (role=alert) the tree reloads, the switch shows the reloaded flag value, is re-enabled, and keeps focus; while the call runs the switch is disabled with aria-busy.
- UX: in an unsupported session (Cursor Agent or custom profile) the banner "References need Claude Code or omp. Browsing and preview still work." is shown, the "Copy reference" item is aria-disabled and focusable with aria-describedby to the banner, nodes are not draggable, and the `context` switch stays enabled.
- UX: no create, rename, move, rescope or delete control exists anywhere in the tab, including menus and keyboard shortcuts.
- UX: "Copy reference" shows the toast "Reference copied" (role=status); a reference with a space is quoted as in Files.
- UX: the node context menu opens with right-click, the ContextMenu key or Shift+F10, and "Copy reference" is reachable by keyboard alone.
- UX: a clipboard failure shows "Could not copy reference" (role=alert).

## Architectural decisions

- Read-only UI (Q5): all changes go through the agent and the 074 rules; the toggle changes a flag, not content.
- References instead of content or disk paths (Q6): work in both harnesses, scope-checked on read, no context cost until read.
- Tab always visible, drag disabled where unsupported (Q7): project and workspace artifacts are useful in any session.
- Label "Artifacts" in English like the rest of the UI (Q12); the exact shortcut key is a Designer decision, checked against existing shortcuts.
- Do not change the behaviour of the Terminal, Files, Changes and Worktrees panes.
- Version bump: minor proposed at implementation time for user approval; one bump and CHANGELOG entry for the unreleased set (074–078).

## UX/UI decisions

- D1: tab placed after Worktrees; shortcut Cmd+Shift+A (macOS) / Ctrl+Shift+A (Linux); menu entry "Browse Artifacts" next to "Browse Worktrees" — the same toggle handler as the Files chord (the Implementer cites it); chord checked against existing shortcuts (Q13).
- D2: tree and layout reuse FilesPanel (`FilesPanel.tsx:44`), FilePreviewer (`FilePreviewer.tsx:59`) and markdownPreview (`FilePreviewer.tsx:19`): same look, folders first then files alphabetically, same keyboard tree behaviour. There is one tree per project. The root nodes are the project's top-level artifact folders and files, with no grouping by scope or owner. Every node, file and folder, has its own scope and shows its own badge. A child's scope is the same as or narrower than its folder's. Session and workspace nodes sit where their path puts them, with no owner nesting. A view shows only the nodes visible to it (session: project + workspace + session; workspace: project + workspace; project: project). A project-scope folder stays visible, even empty, when its narrower children are hidden.
- D3: every node, file and folder, shows a text badge Project / Workspace / Session for its own scope (not colour only). The owner's name is in a tooltip.
- D4: the context flag is a switch "Include in agent context: <name>", keyboard-operable; in 075 the context menu holds only "Copy reference"; 078 adds read-only export entries. It opens by right-click, the ContextMenu key or Shift+F10 on the focused node (`menuKeys.ts:23`). This is the keyboard alternative to drag — keeps the tab read-only.
- D5: multi-select as in Files (`FilesPanel.tsx:317,326`), drag as in `FilesPanel.tsx:418` but with a new artifact drag type, so the two drops stay distinguishable; dragging a selection inserts space-separated references without Enter. Keyboard path: select nodes, open the menu, "Copy reference".
- D6: states. Loading: a skeleton with `role=status` and an aria-label, and `aria-busy` on the tree (`FilesPanel.tsx:663,598`). Empty: "No artifacts yet. Ask the agent to keep a note, plan or report here.", no create button. Error with data already loaded: a banner (role=alert) with "Retry" above the tree, last good data kept. Error on the first load: the banner replaces the tree area, with "Retry" and no tree. No selection: a preview placeholder.
- D7: live updates keep selection, expansion and scroll; a removed selected file shows "This artifact was removed." (role=status) — no jarring reset.
- D8: stale `context` toggle shows inline "Artifact changed. Reloaded." (role=alert) and reloads; the switch is disabled with aria-busy while running — prevents double writes. After the message the switch shows the reloaded value of the flag and is not reapplied. It is re-enabled and keeps focus.
- D9: unsupported harness: banner "References need Claude Code or omp. Browsing and preview still work."; the `context` switch stays enabled (it changes only a flag). The disabled drag and "Copy reference" keep their reason in the banner. The "Copy reference" menu item is aria-disabled, stays focusable, and has `aria-describedby` pointing at the banner text. Drag is simply not offered (`draggable=false`), and the banner is the reason.
- D10: read-only: no create, rename, move, rescope or delete anywhere (Q5).
- D11: "Reference copied" toast (role=status); quoting per `filesModel.ts` — same text as drag. If the clipboard write fails, the toast "Could not copy reference" (role=alert) is shown.
- D12: strings in `strings.ts`, English; existing tokens only. Tab icon: reuse an existing side-pane tab icon from the set used by Files / Changes / Worktrees (the Implementer names it). Badges are text, with no icon.
