---
id: 078-feature-export-artifacts-as-md-or-zip
title: Export artifacts as .md or .zip
status: todo
type: feature
depends: [074-feature-artifacts-scoped-markdown-store-and-sehd-artifact-commands, 075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle]
relates: [076-feature-artifacts-as-agent-context-start-instruction-and-injection, 077-feature-review-notes-on-artifact-previews]
tracker:
ui: true
---

# Export artifacts as .md or .zip

## Abstract

Artifacts live only in the app database and agent deletes are final, so the user needs a way to take them out at any time: from a live session, workspace or project, and from archived ones without restoring them. This task adds a user-only export: one file as `.md`, several files or a folder as one `.zip` that keeps the folder structure.

## Requirements

- Export is a user action only; the agent has no export command.
- From the Artifacts tab (075) context menu: export a file, export a folder with its content, and "Export all visible" (the set the current view sees).
- From the Archive view: "Export artifacts" on an archived session, workspace or project, exporting that owner's artifacts without restoring it.
- One file is saved as `.md` with its content unchanged. Several files, or at least one folder, are saved as one `.zip` that holds the folder structure and the `.md` files.
- A native save dialog chooses the name and location; cancelling writes nothing.
- Scope and the `context` flag are not exported. There is no import.
- An empty selection (for example an archived owner without artifacts) does not offer export, or explains there is nothing to export.

## Acceptance criteria

- Exporting one file writes a `.md` byte-identical to the stored content.
- Exporting a folder or several nodes writes a `.zip` whose extracted tree and file contents match the artifact tree.
- "Export all visible" exports exactly the nodes the current view shows.
- Export from the Archive view works for an archived session, workspace and project, and the owner stays archived.
- Cancelling the save dialog creates no file.
- The agent has no `sehd` command that exports.
- UX: the Artifacts-tab context menu of a file has "Export as .md…", of a folder "Export folder as .zip…", and on a multi-selection "Export N items as .zip…"; "Export all visible…" is available from the Artifacts tab toolbar and from the menu on empty space; "Copy reference" stays.
- UX: the menu entries are keyboard-reachable (context-menu key, Shift+F10) and none of them is a create, rename, move, rescope or delete action.
- UX: the save dialog proposes a name (`<file>.md`, `<folder>.zip`, `artifacts-<owner name>.zip`); cancelling shows no message and no error.
- UX: when the set contains no file, "Export all visible…", "Export folder as .zip…" and "Export N items as .zip…" are aria-disabled (still focusable, not hidden) and the visible helper text "Nothing to export" is linked by aria-describedby; an empty folder is not exportable (no empty .zip is written).
- UX: each archived project row in the Archive view (ArchivedProjectsView) has a normal-variant text button "Export artifacts…" (aria-label "Export artifacts of <name>") between "Restore" and "Delete permanently…".
- UX: in the Archive tab of ProjectDetailsView, an archived workspace group header has an icon button (aria-label "Export artifacts of workspace <name>", title "Export artifacts") before Delete, and an archived session row has an icon button in the Actions column (aria-label "Export artifacts of session <name>") before Delete, also when "Restore session" is hidden because the workspace is archived.
- UX: an Archive export button of an owner with no artifacts is aria-disabled and focusable, with the reason "No artifacts to export" in its title/tooltip and in visually-hidden text linked by aria-describedby; the owner's artifact count is known before the click.
- UX: exporting from the Archive view does not change the row: the owner stays in the list and no Restore happens.
- UX: the zip of an archived project, workspace or session, once extracted, reproduces the Artifacts-tab tree paths of the exported nodes (each artifact at its tree path with its ancestor folders, no extra owner folders); a workspace zip holds its own and its sessions' artifacts, a session zip only that session's, a project zip all of the project's, workspaces' and sessions' artifacts.
- UX: after a successful export a toast "Exported to <file name>" (role=status) is shown and auto-dismisses after 5 s.
- UX: a failed export from a menu shows a toast "Export failed: <reason>" (role=alert) with "Try again" that persists until closed or retried; "Try again" repeats the same export of the same target and reopens the native save dialog.
- UX: a failed export from the Archive view shows a Banner on the project row or workspace group header, or role="alert" text in the session row's Actions cell, with "Try again" that retries the same owner and reopens the save dialog.
- UX: while an export runs the menu has already closed; the toolbar "Export all visible…" button (also for a context-menu export) and each Archive export button show aria-busy with the label "Exporting…"; only one export runs at a time app-wide.
- UX: after the save dialog closes (cancel, success or failure) focus returns to the element that started the export.
- UX: Export strings are in `strings.ts`, English; existing icons and tokens only.

## Architectural decisions

- Zip with `fflate` 0.8.4 (MIT, no dependencies): small and proven; preferred over `yazl` (one dependency). The Implementer adds `fflate@0.8.4` as a dependency within this task; the user consented to this one dependency.
- Plain `.md` without scope or flags: export is a backup and hand-off, not a round-trip format.
- Do not change the archive and restore logic.
- Version bump: minor proposed at implementation time for user approval; one bump and CHANGELOG entry for the unreleased set (074–078).

## UX/UI decisions

- D1: entries in the Artifacts-tab context menu: file "Export as .md…", folder "Export folder as .zip…", multi-selection "Export N items as .zip…", and "Export all visible…" (also in the empty-space menu) — the label states the format, so the user knows the result before the dialog.
- D1a: this widens 075 D4 and its criterion "context menu contains only Copy reference" with read-only export entries (export is not an edit); 075 is already amended for this (075 log Q15).
- D2: "Export all visible…" also sits in the Artifacts tab toolbar from 075 (no code yet), so it is discoverable without a right-click; it exports exactly the nodes currently shown (074 visibility).
- D3: the trailing "…" marks that a save dialog follows, per platform guidelines; no confirmation dialog of our own, the native dialog is the confirmation and cancel writes nothing.
- D4: cancel is silent (no toast, no error): the user's choice, not a failure.
- D5: feedback: success toast "Exported to <file name>" (role=status), auto-dismiss 5 s (as 075 D11 "Reference copied"); menu failure toast "Export failed: <reason>" (role=alert) with "Try again", persisting until closed or retried; "Try again" repeats the same export of the same target and reopens the save dialog. Archive failure: row/group Banner (session row: role="alert" in the cell) with "Try again", same retry.
- D5a: busy: the menu closes on selection, so the toolbar "Export all visible…" button and each Archive button show aria-busy with the label "Exporting…" (as "Restoring…" at ArchivedProjectsView.tsx:111); a context-menu export shows the same on the toolbar button; one export at a time app-wide.
- D5b: focus: after the save dialog closes (cancel, success, failure) focus returns to the element that started the export.
- D6: empty set: the entries "Export all visible…", "Export folder as .zip…", "Export N items as .zip…" are aria-disabled (focusable, not hidden) when the set holds no file; an empty folder is not exportable (no empty .zip); the reason "Nothing to export" is visible helper text linked by aria-describedby. An Archive button with no artifacts is aria-disabled and focusable, reason "No artifacts to export" in title/tooltip and aria-describedby (visually-hidden text); the owner's artifact count comes from a count query when the list loads, so it is known before the click.
- D7: Archive surfaces: ArchivedProjectsView.tsx:103-121 project row, text button "Export artifacts…" (aria-label "Export artifacts of <name>") between Restore and "Delete permanently…", normal variant; ProjectDetailsView.tsx:411-538 Archive tab: archived workspace group header icon button "Export artifacts of workspace <name>" (title "Export artifacts") before Delete (:411-438, shown when g.workspaceArchived), archived session row Actions column icon button "Export artifacts of session <name>" before Delete (:505-540, shown when s.archived, also when "Restore session" is hidden by an archived workspace). Not destructive: the action is read-only (ux-conventions: red only for destructive). Errors: session row role="alert" in the cell (:533-537); group Banner with "Try again" (:442-449).
- D8: the Archive export covers the archived owner plus everything it owns (full backup; scope not exported): project = its own, its workspaces' and sessions' artifacts; workspace = its own and its sessions'; session = its own. The zip reproduces the Artifacts-tab tree paths exactly (one tree per project, Q3 / 075 D2): each artifact at its tree path with its ancestor folders, no `<workspace>/` or `<session>/` owner folders, so the extracted zip looks like the tab. Names are unique per folder (074). Default name `artifacts-<owner name>.zip`. Confirmed by the user ("078 tak"; layout: "Tak, ścieżki drzewa").
- D9: format rule is automatic, never a user choice: one file → `.md`, otherwise `.zip` — fewer decisions; the menu label shows which.
- D10: keyboard: entries reachable by the context-menu key / Shift+F10; no new global shortcut (rare action, avoids chord clashes).
- D11: strings in `strings.ts`, English; existing tokens and icons only.
- D12: rejected critique — "Show in folder" after export — new action out of scope; the file name in the toast and the native save dialog suffice.
