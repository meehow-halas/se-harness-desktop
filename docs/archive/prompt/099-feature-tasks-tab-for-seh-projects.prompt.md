# Implementation prompt

## Goal

A read-only "Tasks" side pane tab for seh projects: list, documents, insert prompt, keyboard chord. Follow the spec of the same basename.

## Order

1. Reading seh data in the main process: finding the config (directory, then up to the git root), config (with local override), task files, archive, seh worktrees, change watching (also for a config created later).
2. Pane kind, chord, palette action and list.
3. Task details, preview, review notes.
4. Insert prompt, tracker key and link, states, guide page.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/shells/SidePane.tsx`, `src/renderer/shells/sessionLayout.ts` — pane kinds and chord behaviour
- `src/shared/shortcuts.ts`, `src/main/appMenu.ts` — chord table and menu
- `src/renderer/files/FilePreviewer.tsx` — preview and review notes
- `src/renderer/files/filesModel.ts` (`insertText`) and `pasteIntoHarness` in `src/renderer/projects/ProjectsView.tsx` — path insertion
- `src/main/files/watchers.ts`, `src/main/files/ipc.ts` — watching and checked paths
- `src/main/worktrees/` — worktree discovery
- `src/renderer/projects/ProjectsView.tsx` (`buildPaletteItems`, `paletteScopeTarget`, `runPaletteItem`; the `forSession` flag; no `ACTION_CHORD_IDS` entry) — palette action
- `src/renderer/shells/paneFocus.ts` (`focusPaneWhenReady`) — focus after the palette closes
- `src/renderer/files/FilesSplit.tsx` — document / list split
- `src/renderer/ui/` (`Tabs`, `Forms` `SearchField`, `Banner`, `Toasts`, `Menu`), `.chip` in `src/renderer/styles/base.css`, `src/renderer/projects/strings.ts` — UI parts and text

## What not to change

- Behaviour of Files, Changes, Worktrees and Artifacts tabs, and existing chords
- `.seh/`, seh skills and `harness.config.json`
- `src/main/sessions/sessionName.ts` (session naming belongs to a later task)
