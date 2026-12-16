# Implementation prompt

## Goal

Make the 058 review notes work in the session Files preview, with correct references per view type.

## Order

1. Files preview selection + Cmd+L + freeze / "Changed, refresh" on the 058 core.
2. Per-view reference resolvers: source/raw/plain, Markdown block range, pretty JSON, CSV row (several selected rows give `path rows N-M` plus all their content), image/no preview; tests. Paths relative to the session's folder (absolute when outside) via the 058 helper.
3. Jump to code from the list in Files ("File not found" for deleted / moved).
4. Markers per view using the 058 marker core: source lines, Markdown block, CSV first selected row with strip along the range; none in JSON / image / whole-file. The header count button always shows all notes of the file, in every view. Keep text and code when the preview view switches with the note field open (clear selection only).

## New dependencies

None.

## Existing code to reuse

- 058 notes core (state, list bar, insertion, stale matching)
- markdown-it block token line maps in the Markdown preview
- `src/renderer/projects/ProjectsView.tsx` — FilesPanel mounting
- 058 path helper over `window.seh.files.relativeTo(scope, absolutePath)` (`src/shared/api.ts:351`, async, `null` outside the session's root). The renderer has no ready session folder string (`SessionDto.directory` is nullable, falls back to workspace/project; root resolved in main by `rootOf`, `src/main/files/ipc.ts`). Files entries already carry `absolutePath` (`FileEntryDto`).
- `src/renderer/files/FilePreviewer.tsx` — view switches, gutter, preview region (UX: selection, markers, freeze, jump)

## What not to change

- The 058 core API beyond what the views need.
- Workspace / project Files.
