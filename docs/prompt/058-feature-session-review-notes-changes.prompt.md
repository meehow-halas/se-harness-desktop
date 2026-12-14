# Implementation prompt

## Goal

Per-session review notes: select code in Changes, Cmd+L, write a note, collect in a list, insert numbered text (path:lines, quote, note) into the harness input without Enter. Core shared with 059.

## Order

1. Phase 0 spike: live check of multi-line paste into Claude Code and omp (no submit, control characters). Record in the log. Go / no-go: stop and report if it fails.
2. Diff line numbers from `@@` headers (extend `DiffLineDto`, show in diff) and the text builder with tests.
3. Notes state (list, Restore copy, unfinished note text) above the side-pane panels, not inside `SessionChangesPane`, which unmounts on a side-pane kind change; `ui_state` persistence; list bar mounted in Changes only (shared component, 059 mounts it in Files) (edit, delete, multi-select, Restore, Clear, Insert selected). Bar rows `--control-h-sm`, at most five rows, path clipped at the start (rtl).
4. Cmd+L chord (`src/shared/shortcuts.ts`), note field, selection across files, Changes wiring, diff freeze and "Changed, refresh", Shift+Left/Right guard. Cmd+L also via a window-level listener when focus or selection is in the pane (once per press).
5. Markers (shared part: icon + strip, header count, grouping, keyboard, follow code) in the Changes diff; jump to Files for files no longer in Changes, "File not found", multi-file reference menu. Marker = note numbers in the sign cell of the first line, 2px absolutely placed range bar, hover highlight `--color-need-bg`, amber tokens `--color-need` / `--color-need-bg`. Design markers so 059 views can supply their own anchor.
6. Insertion with status gating (omp screen check or status fix), stale matching (also after each refresh of a shown file with notes). Known gaps, out of v1 (see Open items in the spec): omp input-line check (`ompInputEmpty` always false), stale check outside the session folder.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/ProjectsView.tsx:779` — `insertIntoHarness`
- `src/shared/shortcuts.ts` — chord map
- `src/shared/changes.ts` — `DiffLineDto`; `changePathAbsolute` (line 39) and `ChangesSnapshotDto.top` to turn a repo-relative entry path into an absolute one
- Path rule: inserted/popover paths are relative to the session's folder, absolute when outside (not repo-relative). The renderer has no ready session folder string: `SessionDto.directory` (`src/shared/api.ts:442`) is nullable (falls back to the workspace's, else the project's directory); the effective root is resolved in main (`rootOf`, `src/main/files/ipc.ts`). Use the existing `window.seh.files.relativeTo(scope, absolutePath)` (`src/shared/api.ts:351`; returns the path relative to the scope root, `null` outside it; async) and fall back to the absolute path on `null`. Share one helper with 059; do not hardcode repo-relative.
- `onReveal` / `revealInFiles` — existing reveal-in-Files route for jump
- `src/main/status/adapters.ts`, `resources/adapters/omp.json`, `src/main/orchestration/wake.ts` — omp status and `inputEmptyPattern`
- existing `ui_state` store
- Implemented so far: `src/shared/reviewNotes.ts`, `src/renderer/notes/`, tests `tests/main/reviewNotes.test.ts`, `tests/renderer/{changesNotes,noteComposer,reviewNotesBar}.dom.test.ts`
- UI: Button, Icon, Tooltip, Toasts, Banner from `src/renderer/ui`; `src/renderer/ui/shortcutHint.ts` for key hints; Restore-without-confirmation pattern in `ArchivedProjectsView.tsx`; UI strings in `src/renderer/projects/strings.ts`

## What not to change

- No schema change.
- Workspace / project Files and Changes.
- Files pane wiring: bar, markers and preview views are task 059 (058 is Changes only).
- Do not auto-send Enter.
- Update `docs/guide/keyboard-shortcuts.md` and version/CHANGELOG per project rules.
