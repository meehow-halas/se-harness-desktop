# Implementation prompt

## Goal

Add a read-only Files kind to the 029 side pane for sessions, workspaces and projects, with the fixed Terminal/Files/search shortcuts, git-ignore dimming, a hidden-path glob setting, and path insertion into the session harness by drag (Split) and by "Insert path into session". Leave a seam for a later file preview; do not build it. Spec: `docs/features/031-browse-project-workspace-and-session-files-in-the-side-pane.feature.md`.

## Order

1. Main process: scoped directory listing IPC (root from the shell directory rule, path-escape refusal, entry contract, symlinks not followed), git check-ignore batching, hidden-path glob setting with default `[".git"]`, watch/unwatch of expanded directories. Tests at the IPC/service boundary with temp directories and a temp git repo.
2. Shortcuts: new Files action (mac Cmd+Shift+F, Linux Ctrl+Shift+E), `search` on mac Cmd+F only, shortcut list, app menu, menu enablement. Tests on `matchShortcut` / `chordsFor` / `electronAccelerator` for both platforms.
3. Side pane kinds: `SidePaneKind` gains `files`; stored layout gains optional `kind` (old values read as `shell`); one toggle rule for both chords in Replace and Split; focus rules; Cmd/Ctrl+W hides the pane of either kind. Workspace and project full-body Files.
4. Files tree UI: lazy expand, ordering, dimmed ignored entries, error states, Refresh, expanded state per scope for the app run, keyboard navigation, General settings editor for the glob list.
5. Path insertion: quoting/format helper (unit-tested), "Insert path into session" (menu + Enter), drag from session Files onto the harness terminal in Split via an app-specific drag type, inserted through the terminal paste path.

## New dependencies

None. Use Node built-ins (`fs`, `child_process` for `git check-ignore`, built-in glob matching or a small local matcher). If a package seems unavoidable, stop and report it instead of adding it.

## Existing code to reuse

- `src/renderer/shells/SidePane.tsx` — the generic pane slot (029 D15); add the kind here.
- `src/renderer/shells/sessionLayout.ts` — layout parsing and storage; extend with `kind`, keep field names.
- `src/renderer/shells/shellDirectory.ts` and `src/main/shells/shellService.ts` (`cwdFor`) — the one directory rule for the Files root.
- `src/main/shells/ipc.ts` — scope parsing (`parseShellScope`) and IPC registration pattern.
- `src/shared/shortcuts.ts` — single binding table, shortcut list, accelerators, menu enablement.
- `src/main/appMenu.ts` — app menu items.
- `src/renderer/projects/ProjectsView.tsx` — `runAction`, `toggleSessionShell`, full-body `shellView`, pane rendering.
- `src/renderer/terminal/TerminalView.tsx` — harness terminal and its bracketed paste path.
- `src/main/db/keyValueStore.ts` and `src/renderer/settings/GeneralView.tsx` — app settings store and General settings page.
- `src/renderer/projects/strings.ts`, `src/renderer/ui/strings.ts` — UI text.
- `src/renderer/ui/Menu.tsx`, `src/renderer/ui/RowMenu.tsx`, `src/renderer/ui/Banner.tsx` — item menu and error states.
- `src/renderer/projects/objectMenus.ts` (`shellItem`) — model for the "Browse files" menu item and its disabled reason; `SkeletonRows` (used in `GeneralView.tsx`) for the loading state; the cards in `GeneralView.tsx` and `NumberField` (hint/error with `aria-describedby`) for the hidden-path settings card.

## What not to change

- Shell lifecycle, tmux naming and shell IPC from 029 (`src/main/shells/shellService.ts` behaviour, `seh-shell-*` sessions).
- Session data model, `src/main/db/migrations.ts` (no migration), harness profiles, sehd protocol.
- Existing chords other than `search` on macOS losing its Shift variant.
- The stored layout's existing field names (`mode`, `shellWidthPct`, `shellShown`).
- No file write, rename, delete or content read anywhere in this task.
