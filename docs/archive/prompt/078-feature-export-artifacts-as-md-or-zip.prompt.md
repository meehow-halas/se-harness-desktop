# Implementation prompt

## Goal

User-only export of artifacts from the Artifacts tab and the Archive view: one file as `.md`, several files or a folder as `.zip` with the tree.

## Order

1. Export in the main process: collect nodes (live view or archived owner), write `.md` or build the `.zip`, native save dialog.
2. Context-menu entries in the Artifacts tab, including "Export all visible".
3. "Export artifacts" in the Archive view.

## New dependencies

- `fflate@0.8.4` (MIT, no dependencies) — zip writing. The user consented to adding it in this task.

## Existing code to reuse

- The 074 store and the 075 tab context menu.
- `src/renderer/projects/ArchivedProjectsView.tsx` — Archive view actions.
- `src/main/projects/directoryPicker.ts` — native dialog usage.

## What not to change

- Archive and restore logic.
- No export command in `sehd`.
