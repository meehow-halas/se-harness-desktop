# Implementation prompt

## Goal

The Tasks tree starts with a Backlog group of the parked files, each can be read and commented, and the group headings are capitalised.

## Order

1. Read items: ordinary project, seh directory with and without `artifacts`, the project root when only items exist, reading a document, watching apart from the task folders.
2. The tree: the group, order, search, headings, selection, the item's document, a shared item across projects, notes and the states without tasks.
3. Guide, then a click-through in the dev build for an ordinary project, a project without a config and a seh directory.

## New dependencies

None.

## Existing code to reuse

- `src/main/seh/sehProject.ts` — `locateSeh`, `frontmatter`, `frontmatterList` (tags), folder errors, `DOC_PATH`. Read items outside `readTasks`, which also runs for other projects and for submitted prompts
- `src/main/seh/sehView.ts`, `src/main/seh/sehRegistry.ts` — the chosen project, its `dir` and `taskDir`
- `src/main/seh/sehWatch.ts` — `Watch` and the units, the case without a config. Do not add the backlog to `DOC_DIRS`, which also covers every task worktree, or to the `dir:` unit, whose change drops the counts of all projects
- `src/main/seh/ipc.ts` — the tab's presence and the document check
- `src/renderer/tasks/tasksModel.ts`, `TasksPanel.tsx` (`viewKeyOf`, `KEPT_FOCUS`), `viewState.ts` — groups, tree, the selection kept per project, focus when a control goes away
- `src/renderer/notes/useReviewNotes.ts`, `noteInProject` in `src/shared/reviewNotes.ts` — a note without a project is shown with every project
- `tests/main/sehFixtures.ts`, `tests/renderer/tasksPane.dom.test.ts`, `tests/renderer/tasksSehDirectory.dom.test.ts` — fixtures and DOM tests
- `src/renderer/files/FilePreviewer.tsx`, the `.chip` styles; new strings in `STRINGS.tasks`

## What not to change

- The status strings in snapshots, commands, prompts and the palette
- The project root of a project that has a config or a spec
- Which documents may be read, beyond the backlog folders
- `.seh/`, the skills and `harness.config.json`
