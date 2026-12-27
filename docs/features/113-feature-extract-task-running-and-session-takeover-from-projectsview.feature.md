---
id: 113-feature-extract-task-running-and-session-takeover-from-projectsview
title: Extract task running and session takeover from ProjectsView
status: todo
type: feature
depends: []
relates: [112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change, 107-feature-task-actions-without-seh-skills, 100-feature-run-seh-skills-from-the-tasks-tab, 108-feature-show-tasks-of-a-seh-directory-with-several-projects, 109-feature-run-tasks-from-a-seh-directory-with-several-projects, 110-feature-changes-files-and-worktrees-for-the-chosen-seh-project, 114-feature-tasks-tab-for-the-projects-of-a-seh-directory]
tracker:
ui: false
---

# Extract task running and session takeover from ProjectsView

## Abstract

`src/renderer/projects/ProjectsView.tsx` has about 3700 lines and holds the running of task actions and the rules for what a new session takes over from the open one, inside one component. Task 107 changes the first, and tasks 108 to 111 and 114 add a seh project to both. This task moves the two out into modules of their own first, with no change in behaviour, so that the later changes are small and can be tested alone. It is for the engineers who maintain the app.

## Requirements

- Running a task action is in its own module outside `ProjectsView.tsx`: building the command, inserting it into an open session, starting a session for a task, the record of tasks that are starting, and the messages for each outcome.
- What a new session takes over from the open session view is in its own module: reading the source, and applying the layout, the expansion and the focus state to the new session.
- `ProjectsView.tsx` calls the two and no longer holds their logic. It keeps the state other parts of the view need, and passes in what the modules use.
- Everything a user or another module can observe stays the same: texts, announcements, order of calls to the main process, focus, stored settings, and the protection against a second press while a session is starting.
- The takeover still reads the view that is open at the moment the new session starts, also when the start comes from a callback made by an earlier render.

### Out of scope

- Any seh project, new option or new text. Other parts of `ProjectsView.tsx`. Changes in the main process, the preload API or stored data.

## Acceptance criteria

1. The existing tests pass without a change in what they assert; an import path may change.
2. `ProjectsView.tsx` defines neither the running of task actions nor the takeover rules; each has one place of definition.
3. Tests that do not render `ProjectsView` cover task running: insertion into an open session, a new session, a refused insertion, a harness that did not become ready, a missing workspace, a session that cannot start, and a second press while the first is starting, which starts nothing. After a failed start the task can be started again.
4. Tests that do not render `ProjectsView` cover the takeover: no open session, the same and another directory (the expansion is copied only for the same one), and a layout that cannot be saved, which is reported while the session still opens.
5. A session started from a callback of an earlier render takes over from the view that is open now.
6. The preload API, the shared types and the stored settings are unchanged.

## Architectural decisions

- Before 107, because 107 changes how a task is run and is smaller in a module of its own; 108 to 111 and 114 change one of the two modules later. After 112, or in parallel with it as long as 112 leaves `ProjectsView.tsx` alone.
- Two modules, not one: task running depends on tasks and prompts, the takeover on the layout. They meet only where a session starts.
- No wider split of `ProjectsView.tsx`: it would conflict with other work and is not needed here.
- No new dependency. No behaviour, config or contract is removed or changed; nothing here is visible to the user.
