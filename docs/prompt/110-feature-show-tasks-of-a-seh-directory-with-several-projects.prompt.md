# Implementation prompt

## Goal

The app recognises a seh directory by the rule in the spec's Terms, its projects and the values it needs from each project's composed config, takes the base branch from there, and leaves the directory's own git repository alone, saying so in Changes and Worktrees. Spec: `docs/features/110-feature-show-tasks-of-a-seh-directory-with-several-projects.feature.md`.

## Order

1. The locator: the rule for a seh directory, registry reading, both variants, the contract test against `.seh/scripts/workspace.cjs`, and the three cases tested apart.
2. The values of the composed config per project, the errors the spec names, and the contract test against `.seh/scripts/config.cjs`; the reason with another seh version.
3. Excluding the seh directory's repository; base branch through the locator.
4. The state in Changes and Worktrees.
5. The guide.

Build it after `109-feature-task-actions-without-seh-skills` and `108-feature-extract-task-running-and-session-takeover-from-projectsview`. Task 111 follows it. 110, 111, 112 and 113 are released together.

## New dependencies

None.

## Existing code to reuse

- `src/main/seh/sehProject.ts` (`locateSeh`, `readSehRepo`, `readSehConfig`, `readBaseBranch`).
- "seh is present" and the default statuses of `109-feature-task-actions-without-seh-skills`; the declared seh version of `107-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change`.
- `src/main/changes/git.ts` (`repoRoot`) — the one place most git callers go through. `gitIgnoredNames` in `src/main/files/fileTree.ts` and `readSehRepo` do not.
- The empty and "not a repository" states of `src/renderer/changes/ChangesPanel.tsx` and `src/renderer/worktrees/WorktreesPanel.tsx`; `STRINGS`.
- Layout rules: `.seh/references/orchestration.md` R10; `.seh/scripts/workspace.cjs`; `.seh/scripts/config.cjs` (`locate`, `loadApart`, `compose`, `ontoShared`, `PLACES`; exported: `compose`, `load`, `home`, `merge`, `placeOf`); `.seh/references/harness.config.md`, "Shared config"; `.seh/skills/moveit/SKILL.md` for the states of a move.
- Tests: `tests/main/{sehTasks,sehBaseBranch,gitChanges,fileTree,viewRoot}.test.ts`.

Watch for:

- `locateSeh` takes the first `harness.config.json` upwards. In a seh directory with `artifacts` that is the shared file, so the registry has to be looked for first.
- `compose` works on data alone; `load` needs real directories and git repositories in the test. Compare only the values the app reads, not the whole config, and do not port seh's other checks.
- `locate` is not exported; test the rule for a seh directory by the cases of the spec.
- The project-only keys (`agents.baseBranch`) and the shared-only ones (`seh.generatedPrefix`) come from different files.
- A project directory has its own `.git`, so today's search stops there and never reaches the seh directory above it. A task worktree lies under the project's git common directory.
- `config.cjs` refuses a missing shared file; the app reports an unfinished setup instead. Keep that difference out of the contract sets and test it apart.
- `workspace.cjs` refuses the whole registry for one missing or non-repository directory and for an empty list. The app gives the readable projects as well as the reason, so these three cases are not in the contract test.
- The locator is asked by most git callers and per view. Keep the registry and the composed config in a cache checked by the time and size of their files (a missing file included), and read again only what changed.
- A git repository with a registry without `artifacts` is not a seh directory; the search goes on above it.

## What not to change

- Behaviour in ordinary projects.
- The Tasks tab, the palette and `readSehSnapshot` as they behave today, also in a seh directory: `111-feature-tasks-tab-for-the-projects-of-a-seh-directory` changes them.
- `.seh/` and its scripts.
- `src/main/db/migrations.ts`.
