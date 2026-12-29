# Implementation prompt

## Goal

The directory of a project without git can be used in Files and the Terminal like the main worktree of a project with git, and every open view follows a repository that comes or goes.

## Order

1. The main process: the project's directory as a place for Files and for a shell, with its checks.
2. Files: the starting place and how it is kept, the two-entry select and its label, files opened from elsewhere.
3. The Terminal: the selectable entry, the bar, the announcements.
4. Live changes in all four views: reading again on the signal, lost choices, focus, announcements.
5. User guide.

## New dependencies

None.

## Existing code to reuse

- What task 123 leaves in `src/main/seh/sehRegistry.ts`: per project, whether it has a repository of its own
- `src/main/worktrees/viewProject.ts` (`filesOwn`, `start`), `src/main/worktrees/viewRoot.ts` (`resolveView`): where a view starts and which requested paths are accepted
- `src/main/shells/shellService.ts` — `worktreeCwd`, `shellTmuxName`: the name of a shell comes from the requested path, so a changed place must not orphan a running shell
- `src/renderer/worktrees/WorktreeSelect.tsx` — `sessionOption`, `startPath`, `ForeignWorktreeBar`; its list is read only when the scope or the value changes
- `src/renderer/shells/TerminalWorktrees.tsx` — its list is read when the value changes and when the select opens; `currentId` takes the first project in registry order
- `src/renderer/projects/ProjectsView.tsx` — `viewWorktrees` (shared by Files, Changes and Worktrees; null means the starting place), `viewVanished` (cleared by a choice or a project switch only); `viewScopeKey`: the panel, its search and its document are keyed by it, so a changed key loses them
- `src/renderer/files/FilesPanel.tsx`; `src/renderer/projects/ProjectsView.tsx` — `filesProjectScope`, `filesScopeOf`, `revealInFiles`: which directory a file opened from elsewhere is shown in
- `src/renderer/tasks/useSehTasks.ts` (`onChanged`), `src/renderer/seh/sehPick.tsx` (`useSehPick`, focus kept through a project switch), `src/main/seh/sehWatch.ts`
- `src/renderer/changes/ChangesPanel.tsx` already reads again by polling
- `docs/designs/ux-conventions.md`

## What not to change

- `.seh/` and the generated skills, agents and rules
- Where Files and the Terminal start for projects with git, and in views outside a seh directory
- The registry rules, Tasks and the message texts of task 123
