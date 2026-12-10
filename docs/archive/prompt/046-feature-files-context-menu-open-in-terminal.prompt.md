# Implementation prompt

## Goal

Files panel (session, workspace, project) has a right-click and keyboard context menu on every row. First item "Open in terminal": the Terminal of the same scope is shown and focused in the target directory (a file's parent directory). Spec: `docs/features/046-feature-files-context-menu-open-in-terminal.feature.md`.

## Order

1. Main and API: optional `cwd` on `shell.open` (`src/shared/api.ts`, `src/main/shells/ipc.ts`, `src/main/shells/shellService.ts`), validated as an existing directory; no `cwd` = current behaviour. Tests on the service/ipc.
2. Renderer: a helper that picks the target directory (dir or file parent) and quotes a path for `cd -- '<path>'`; `FilesPanel` menu in both modes with `onOpenInTerminal`, "Open in terminal" first, label in `STRINGS`.
3. `ProjectsView`: implement the callback. Show the Terminal pane for the scope (reuse `openShell` / `togglePaneKind` logic and `focusPaneContent('shell')`). Shell state absent or exited: open with `cwd`. Running: `shell.input` with the `cd` line. Missing directory: toast with the existing error.
4. Tests (behaviour: argv/input sent, cwd passed, file vs directory target, quoting with space and apostrophe, scope-mode menu), user guide in `docs/guide/`, `CHANGELOG.md`. Version bump is proposed by the caller, not decided here.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/files/FilesPanel.tsx` — `useMenu`, `Menu`, `menuItems`, `onContextMenu`, keyboard menu opening (currently gated by `session`)
- `src/renderer/projects/ProjectsView.tsx` — `openShell`, `focusPaneContent`, `focusShellTerminal`, `shellView`, `shellOk`
- `src/main/shells/shellService.ts` — `cwdFor`, `isExistingDirectory`, start/reuse logic
- `src/shared/api.ts` — `ShellScopeDto`, shell API, `FileEntryDto.absolutePath`
- `src/renderer/ui/Menu.tsx` — shared `Menu` / `useMenu` (`openAtElement`); no new menu component or style (UX/UI decisions in the spec)
- `src/renderer/projects/strings.ts` — `STRINGS.files` (add the "Open in terminal" key; label `STRINGS.files.region(name)`)

## What not to change

- "Insert path into session" behaviour, drag and drop, the previewer (`FilePreviewer`), watchers (`src/main/files/watchers.ts`)
- `docs/backlog/files-context-menu-open-in-terminal.md`
- Config files and the version in `package.json` / `package-lock.json` (until the version level is approved)
