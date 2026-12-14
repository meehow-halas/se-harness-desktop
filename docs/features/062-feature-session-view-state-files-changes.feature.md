---
id: 062-feature-session-view-state-files-changes
title: Remember Files and Changes view state per session
status: todo
type: feature
depends: []
relates: [060-feature-session-review-notes-gaps, 061-feature-worktree-view-files-changes]
tracker:
ui: true
---

# Remember Files and Changes view state per session

## Abstract

Leaving the Changes or Files pane and coming back loses the user's place. In Changes every file is collapsed again after a tab switch. In Files the previewed file is gone after a tab switch, and after a switch to another session the tree shows the previous session's folders. This task keeps, per session, which Changes files are expanded, which Files folders are expanded and which file is open in the Files preview, and restores them on return. For the user who moves between panes and sessions while reviewing.

## Requirements

- **Why it is lost (verified in code; items 2 and 3 also reproduced in a DOM test on the real `FilesPanel`).**
  1. Changes: `expanded` is plain `useState` (`src/renderer/changes/ChangesPanel.tsx:202`), no store. `ProjectsView` renders one pane kind at a time (~2597-2630), so unmounting drops it.
  2. Files, tab switch (unmount, then mount again with the same session): folders are restored from the module map `expandedByScope` (`src/renderer/files/FilesPanel.tsx:26,66,96,122`). This works; the reported "tree not expanded" is not explained by this path.
  3. Files, session switch without remount (defect): `ProjectsView` renders `FilesPanel` without a `key` per session (the `TerminalView` key at `ProjectsView.tsx:2554` does not cover it), so one instance gets a new scope. `useState` (`FilesPanel.tsx:66`) initialises only on mount, so session B inherits A's expanded set; the save effect (`:96`) writes A's set under B's key and the restore effect (`:122`) reads it back. B's own remembered state is overwritten. Reproduced in the component; the path in `ProjectsView` is inferred from code, not reproduced in the app. Likely the reported symptom.
  4. Files preview: `previewEntry` is component state (`:71`), reset on key change (`:191-194`), and `readPreview` is not called again after a remount. Confirmed.
  5. Files, transient read error on restore: a failed list of a remembered folder removes it from the set permanently (error branch, `:125-130`). Confirmed.
- **Per session.** State is kept per session id (scope `session:<id>`), not shared. It is kept while the app runs; not across a restart. A session switch must load the new session's own state; it never carries the previous session's state over, and never writes it under the new key (fix of item 3, by remounting per key or by deriving state from the key; the Implementer picks and records why).
- **Changes.** Restore which files are expanded (diffs load again as on a normal expand). A path no longer in the change list is dropped silently, as the refresh does today (`ChangesPanel.tsx:270`).
- **Files, folders.** Restore expanded folders per session (existing, 031 D9, made correct on session switch). A folder confirmed missing is dropped silently. A failed read of a remembered folder for any other reason (transient error) keeps it remembered and shows it with the existing error state; it is not removed from the stored set.
- **Files, preview.** Restore the open preview file for the session, through the same store as the folders (the preview is read again on restore). A file that no longer exists shows the previewer's existing "missing file" state or closes the preview; never a blank or stuck loading area. A reveal request (054) overrides the restored preview.
- **Missing vs transient (open point).** `files.list` throws `FolderNotFoundError` (`src/main/files/fileTree.ts:26,118,120,184,186`) for a missing or non-directory folder; other failures (for example `readdir` errors) surface with their own message. Over IPC only the message survives and the renderer's `DirState` error holds just `reason` (`filesModel.ts:9`), so today the renderer can tell them apart only by the message prefix `Folder not found:`. Recommendation: match that prefix through one shared constant, no IPC change. If the Implementer finds that unreliable, record it as a `Q<n>` instead of guessing.
- **Where it lives.** One per-session store above the panes' lifetime (a module-level map as `expandedByScope`, or state in `ProjectsView` next to `reviewNotes`; the Implementer picks and records why). It holds plain data only (paths); no file content or diffs.
- **Focus, scroll, selection, search and message drafts** are not required to be restored; they may reset.
- **Cleanup (optional, nice-to-have, not an acceptance criterion).** Entries of a deleted or archived session may be removed (`src/renderer/sessions/SessionDialogs.tsx:182` archive, `:138` delete permanently). Growth is small and session ids are not reused. Do it only if a clean hook exists; must not break anything and must not invent a new event path.

## Acceptance criteria

- Changes: expand two files, switch the side pane to another kind and back: the same two files are expanded, the others collapsed.
- Changes: switch to another session and back: its expansion is restored; the other session's is not applied to it.
- Files: expand nested folders and open a file, switch the side pane to another kind and back: folders expanded and the same file previewed.
- Files: switch from session A to session B (same mounted panel) and back: each session shows its own folders and file; B's remembered state is not overwritten by A's.
- Files: a remembered folder whose list fails with a non-"not found" error stays in the remembered set and shows the error state; after the error clears and the pane is shown again it is expanded. A folder confirmed missing is dropped without a toast.
- A file deleted while the pane was away: no error toast, no blank preview; the rest is restored.
- Closing the pane with "hide" and reopening it (same session, same run) restores the state.
- Review notes (058-060) and Reveal in Files (054) keep working: a reveal still opens its file and overrides the restored preview.
- UX: after returning to Changes, the restored expanded files show their diffs through the normal expand loading state, and collapsed files stay collapsed; no new control or text appears.
- UX: after returning to Files, the restored folders are expanded and the restored file is shown in the preview on the first render of the pane, without the empty-preview placeholder flashing before it.
- UX: switching sessions in a mounted Files or Changes pane shows the new session's own folders, file and expanded files at once; no folder or file of the previous session is visible.
- UX: a remembered folder whose read failed (not "not found") is shown with the existing folder error state and stays expandable again; it is not silently collapsed.
- UX: a remembered folder confirmed missing, or a Changes path no longer in the list, disappears without a toast or any message.
- UX: a remembered preview file that no longer exists shows the previewer's existing missing-file state (or the preview closes), never a blank or endlessly loading area, and no toast.
- UX: a restore adds no focus change: focus is not moved into the tree, the preview or a diff on return; scroll, search and selection may reset.
- UX: a reveal request (054) shows its file in the preview even when a different file was remembered for the session.

## Tests (each must fail on the current code where marked and pass after the fix)

- Preview restore (fails today): invariant "a remount of the same session shows the previously previewed file": mount `FilesPanel`, open a file, unmount, mount again; `readPreview` is called for that file.
- Session isolation without remount (fails today): invariant "a scope change on one instance never reuses or overwrites the other scope's set": expand folder X in A, rerender the same instance with scope B; B shows no X, then back to A shows X, and B's previously stored set is intact (use different sets per session so a hardcoded or leaked set fails).
- Transient error (fails today): invariant "a failed list does not forget a remembered folder": `list` rejects once for a remembered folder, then succeeds; after a remount it is expanded. And `list` rejecting with `Folder not found: ...` drops it.
- Changes: mount, expand, unmount, mount: restored; two sessions isolated; a path absent from the list is dropped.
- Vanished file shows the missing-file state; reveal overrides the restored preview.
- (Optional) cleanup test only if the optional cleanup is implemented.

## Architectural decisions

- Separate task, not part of 060 (review-notes gaps). `relates` 060 (same panel files, avoid conflicting edits) and 061 (keys Files and Changes caches by worktree root; this store must be keyed so 061 can add the root without rework, for example `{session, root}` with root `null` today).
- State is kept outside the panes' lifetime because the app mounts one pane at a time. Only paths are stored, so restore costs the same reads as a first expand.
- Type `feature`: Changes and preview restore are new behaviour; the session-switch leak is a defect fixed inside this task (no separate bug task).
- `ui: true` because the user sees different pane contents on return; no new control, string or layout is expected.

## UX/UI decisions

- **D1: Restore is invisible.** No new control, string, badge or "restored" hint; the user sees the pane as they left it. Reason: the spec adds no UI element; a hint would be noise.
- **D2: Restore on first render.** The restored folders, preview file and Changes expansion are applied when the pane mounts or the session changes, not after a visible empty state. Reason: no flash of collapsed tree or empty preview that then jumps.
- **D3: Restored expansion loads like a normal expand.** Changes diffs and Files folder lists use the existing loading and error presentation per row. Reason: reuse, consistent behaviour.
- **D4: Failed read of a remembered folder keeps the folder and shows the existing folder error state.** No toast, no new text. It stays in the stored set so it expands after the error clears. Reason: a transient failure must not erase the user's place.
- **D5: Missing things disappear silently.** A folder confirmed missing, a Changes path no longer listed: dropped without toast. A missing preview file shows the previewer's existing missing-file state or closes the preview, never blank or stuck loading. Reason: the same silent policy as today's refresh; matches the spec.
- **D6: Session switch shows the new session's own state immediately.** Nothing of the previous session is visible, not even for a frame. A session without stored state shows the default (collapsed, empty preview). Reason: avoids showing another session's paths, which is misleading.
- **D7: Focus, scroll, search and selection are not restored and focus is not moved on restore.** Restoring must not steal focus from the control that the user used to switch panes or sessions. Reason: keyboard users keep their place; spec allows reset.
- **D8: A reveal request (054) wins over the restored preview.** The restored preview applies only when no reveal is pending. Reason: an explicit user action beats remembered state.
