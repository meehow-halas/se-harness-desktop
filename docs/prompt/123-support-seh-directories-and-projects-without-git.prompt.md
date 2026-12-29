# Implementation prompt

## Goal

seh directories work by the rules of seh 5.1.0: with and without git in the root, and with and without git in each project. Nothing changes for those with git. The user learns before starting a task what working without git means. Files and the Terminal get only what keeps them correct; their choices are task 124.

## Order

1. The registry reader and the locator: root without git, projects without git, the refusals that remain. Contract tests against the installed scripts.
2. Everything that asks git for a project: tasks and dependencies, Changes, Worktrees, counts, marks, file watching.
3. The task actions: the direct-edit line, the shared-checkout warning with seh, `agents.baseBranch` without a repository, the message that every project is affected.
4. The views: no-git state, message texts, project selects, the Terminal's inert entry.
5. The mirrored version, new config keys and `## Gates` in tests, user guide.

## New dependencies

None.

## Existing code to reuse

- `.seh/scripts/workspace.cjs` — `projects`, `plainProject`, `artifactsSetting`: the rules to mirror; `.seh/scripts/config.cjs` — `locate`
- `src/main/seh/sehRegistry.ts` — `parse`, `artifactsSetting`, `entryGit`, `locatePlace`, `confinedTo`. `SehProject.common` is a string today; the cache in `entryGit` goes by the `.git` of the directory, so it misses a repository made between the root and the project. `gitPath` drops why git failed: a missing program and git's own reason are needed
- `src/main/seh/sehView.ts` — `worktreesOf`, `mergeMayBeMissing`: the latter runs `git for-each-ref` in the project's directory, which in a project without git lists the branches of the root's repository
- `src/main/seh/sehWatch.ts` — `directoryTargets`: its signature holds `entries` and `entryProblems`, so a `git init` in a project without git would not change it. The marks must cover every project's git state, not only the chosen one's
- `src/main/worktrees/viewProject.ts`, `viewRoot.ts`, `gitWorktrees.ts`, `src/main/changes/ipc.ts` — `problem` and the states `project-missing` / `project-not-repo`
- `src/renderer/shells/TerminalWorktrees.tsx` — `reasonOf` and the inert options, which add "unavailable"
- `src/renderer/tasks/sharedCheckout.ts` — `collision`; `src/main/seh/ipc.ts` — `sehContext` sends `checkout`, `rank` and `own` only for plain prompts; `TaskActions.tsx` — `warns` is limited to them too
- `src/renderer/tasks/taskRules.ts` — `taskActions`: `REASON_ORDER`, the order of the reasons. `.seh/scripts/lib.sh` — `git_gate`, `require_git`: why a set `agents.baseBranch` without a repository is `BLOCKED:`
- `src/main/seh/sehView.ts` — `sentence`: it already cuts the file name from a registry reason and capitalises it
- `src/renderer/tasks/TaskActions.tsx` — `actionPlace`: any directory problem turns the actions off; `src/renderer/projects/strings.ts` — `sehDirectoryError`, `sehDirectoryProblem`
- `src/main/seh/sehVersion.ts` — `MIRRORED_SEH_VERSION`
- `tests/main/sehRegistry.test.ts`, `sehComposed.test.ts`, `sehOpenChange.test.ts`, `sehGit.test.ts`, `sehView.test.ts`, `viewProject.test.ts`, `tests/main/sehFixtures.ts` — existing setups. Before this task four tests fail with the installed seh 5.1.0: three refusals in `sehRegistry.test.ts` (commit not a boolean, push without commit, root that is no repository) and the version in `sehOpenChange.test.ts`
- `src/renderer/styles/sessions.css` — `.select__detail` is cut at half the width; `src/renderer/seh/sehPick.tsx` — `ProjectSelect` has no `wrapOptions`; `src/main/seh/sehProject.ts` — `setupCommand` may be null
- UI parts to reuse: `Select` with `detail`, `spoken`, `closed` (`src/renderer/ui/Forms.tsx:202`), `src/renderer/worktrees/WorktreeSelect.tsx`, `src/renderer/ui/Banner.tsx`, the muted state lines of the views, `STRINGS`; rules in `docs/designs/ux-conventions.md`

## What not to change

- `.seh/` and the generated skills, agents and rules
- What Plan it needs: `.seh/scripts/next-task` works without a repository
- What counts as a seh directory (`src/main/seh/sehDirectory.ts`): that rule is the same in seh 5.1.0
- The git of the seh directory: the app shows, commits and pushes nothing there
- Ordinary projects outside a seh directory, with and without git
- Tracker reading and its consent
- The plain prompts for projects without seh
- Where Files starts, and which places the Terminal can start a shell in: task 124
