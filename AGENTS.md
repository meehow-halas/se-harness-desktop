# Agents

This project uses **seh**. Read `harness.config.json` at run time for the one-line product, doc paths, base git branch, file-tracker status strings, content language, tracker maps, `fetchFields`, and role models. Do not bake those values into agent files. Do not guess `main`, `master`, or the current checkout as the base branch.

The product and CLI binary are `seh`. The npm package is `se-harness`. Run the CLI only in this project. Never `npm install -g`. Never write skills, templates, or a CLI to `~/.claude/`, `~/.cursor/`, `~/.config/opencode/`, or any other machine-wide path.

Supported hosts are the rows in `.seh/references/hosts.json`. Live skills, agents, rules, and brainstorm files are copies under **every** listed `skillsDir` / `agentsDir` / `rulesDir` / `brainstormDir`. On a host whose row has `commandsDir` (OpenCode), each `/_<name>` is also a command file there that only loads the skill of the same name. In this session use the copy this host loaded. Bodies match across copies. Role `model` is a map keyed by host `id` in `harness.config.json`; this host’s live agent file gets that host’s string only.

## Binding flow

The only supported adoption path:

1. **Bootstrap** — `npx se-harness install` (npm or GitHub). Result: `.seh/` plus the install-owned `/_setit-se` skill in every `skillsDir`, and `.seh/` and `harness.credentials.local.json` entries in the project-root `.gitignore`. Setup is not done. Do not offer work skills yet.
2. **Finish setup** — `/_setit-se` only. The CLI does not configure the project.
3. **Work** — `/_runit`, `/_shipit`, `/_planit`, `/_designit`, `/_doit`, `/_checkit`, `/_scopeit`, `/_grillit`, or later `/_setit-se`.
4. **Remove bootstrap (optional)** — `seh uninstall` with the **same source** as install. Removes `.seh/`, the install-owned `/_setit-se` skill from every `skillsDir`, and the install-owned session-start hook command. Leaves `harness.config.json` and files `/_setit-se` generated.

CLI in v1: `seh install` and `seh uninstall` only.

If this session’s context says a newer seh GitHub tag exists than `.seh/VERSION`, tell the user on the first reply and give both install commands (`npx se-harness install` and `npx github:meehow-halas/se-harness install`) plus `/_setit-se`. Do not query npm or GitHub yourself. Do not install unless they ask.

Work skills stop before doing work when `harness.config.json` is missing **or** `.seh/VERSION` does not match `seh.generatedFrom`. Tell the user to run `/_setit-se` (and `seh install` first if `.seh/` or `.seh/VERSION` is missing).

## Roles

Exactly five product agents. Live copies live under every `agentsDir` in `.seh/references/hosts.json` (not symlinks to `.seh/agents/`). Brainstorm members are not agents and are not `@`-addressable. The brainstorm facilitator is a collector runner, not a sixth role.

| Role | Job |
|------|-----|
| Architect | Spec + prompt + first log row, each in its store (tracker write actions below). Status stays at the configured `todo` string. Read-only on application code. No git writes. |
| Designer | Only for a spec with `ui: true` and `agents.designer.enabled: true`. Adds the **UX/UI decisions** section and `UX:` acceptance criteria to the spec, and log rows `D<n>`. Read-only on application code. No git writes. Status unchanged. Does not change requirements or Architect decisions. |
| Implementer | Implements the spec (`feature` or `bug`). Own phase plan. Runs inline in the session that invoked `/_doit` or `/_runit`, not as a subagent. After each phase, that session launches Consultant. Calls `.seh/scripts/start-task` before work (git worktree; does not switch the user’s checkout). |
| Consultant | Code quality on the phase diff. Does not edit product code. Does not talk to the user. Does not judge spec compliance. Not a user-facing skill. |
| Reviewer | Spec compliance (requirements + acceptance criteria) only. After acceptance: record the change (`record-change`), then the enabled git operations; reports what a disabled one left to the user. Does not merge the PR, except in a `/_shipit` child launched with `Auto-merge: yes` (then via `merge-pr`). |

Models and optional role `rules` (reviewer may have `checklist`) come from `agents.roles` in `harness.config.json`. Each role’s `model` is keyed by host `id`. Brainstorm turns use `agents.brainstorm.model` for this host the same way.

## Skills

| Skill | Does |
|-------|------|
| `/_setit-se` | First-time setup when config is missing; later, one parameter at a time (including tracker). |
| `/_planit` | Architect once, then the Designer when the spec has `ui: true` and `agents.designer.enabled` is `true`. Offer the next step; do not start it. Optional input: a design file from `/_designit` (then no Designer stage). |
| `/_designit` | Designer once, UX/UI only, before the spec: writes `docs/designs/<slug>.design.md`. No tracker, no spec, no git. Needs the Designer enabled. Offers `/_planit` with the file. Intent "learn conventions": writes `docs/designs/ux-conventions.md` (the project's UX rules, read by the Designer on later runs) and offers nothing after it. |
| `/_doit` | Implementer, including the Consultant loop. One task or a list (parallel when the runtime allows). |
| `/_checkit` | One Reviewer round per named task: review against the spec. An accepted review ends with the enabled git operations and `done`. |
| `/_runit` | Architect → (Designer) → Implementer (Consultant inside) → Reviewer → fix rounds. One task per session; several keys fan out (`.seh/references/session-fanout.md`), with no dependency ordering; git or `worktree` disabled: run in this session in dependency order. |
| `/_shipit` | Many specced tasks: one `/_runit` session per task in parallel, auto-merge, dependents start after their dependency is merged. Writes a run report. Never specs. Needs all four git operations. |
| `/_scopeit` | Creates or updates the project PRD (purpose, users, scope, non-goals). Never writes config. |
| `/_grillit` | Members, app context, and a consult round. |
| `/_learnthelesson` | Turns corrections, review fixes and “remember this” into project lessons; writes only after acceptance. |

Project lessons: [`docs/lessons/LESSONS.md`](docs/lessons/LESSONS.md).
After a user correction or finished review fixes, offer `/_learnthelesson`, unless `agents.lessons.enabled` is `false` in `harness.config.json`.

## Tracker

One tracker connection: files-only when `agents.tracker` is absent, or Jira / Azure DevOps (`agents.tracker.kind`: `jira` or `ado`) when it is present. Do not mirror the same artifact text in two places.

Which mode is active is in `harness.config.json`. If `agents.tracker` is present, the tracker (`kind` `jira`: issue key; `kind` `ado`: numeric work item id) is read via `.seh/scripts/jira` (Jira Cloud REST) or `.seh/scripts/ado` (Azure DevOps WIT REST) by `kind` — **`.seh/scripts/ado` (Recommended)** for ADO over raw REST / `curl` / `az boards`; not MCP. Reading is always on. `agents.tracker.write` says which writes are on; each artifact and the status live in one store.

OFF means seh does not do the action automatically; on the user's explicit request seh still does it, passing `--user-request "<the user's words>"` to that one call (words from this session or a launch line carrying them verbatim; never for seh's own steps; empty is `BLOCKED:`). Such a write is a one-off copy: repo files stay the source, nothing is synced, local status is unchanged; ask before overwriting a non-empty field. `get <key> --user-request` reads every part from the tracker. Missing mapping: list values from `meta`, ask, save it with the user's consent, run; the action stays OFF. A requested `create` binds the task.

| Action | ON | OFF |
|--------|----|-----|
| `create` | seh creates the item first (basename = key) and links items | Files basename, `tracker:` empty; no `create` or `link` unless the user asks |
| `spec` | Mapped field | `docs/features/<basename>.feature.md` |
| `prompt` | Mapped field | `docs/prompt/<basename>.prompt.md` |
| `log` | Log field and comments | `docs/feature-log/<basename>.log.md` |
| `status` | `transition` to `agents.tracker.statuses` | `status:` in local spec frontmatter (`agents.statuses`) |

On a tracker each log row is one plain-text write (`<agent> · <entry kind>`, the note below, no date); `comment` and `set <key> log` with a markdown table are `BLOCKED:`. Spec and prompt stay markdown for agents: the scripts convert them to the tracker's format on `set` and back on `get` (Azure DevOps `history` takes them as plain text).

A task is bound when `tracker:` in its local spec frontmatter holds a key, or its basename is the key; an unbound task keeps everything in repo files. Basename and branch never change after binding. With `spec` ON, a bound task has a local spec file only if basename differs from the key or `status` is OFF, and it is frontmatter only. At the first seh step that touches a bound task with local content for an ON action, move that content to the tracker once, then leave the stub and remove the moved prompt / log files; with `status` ON a `status:` line left in the local spec counts too: transition to it once, then remove the line (until then it is the task's status); content on both sides is `BLOCKED:` naming both (never for an artifact mapped to `comment` or `history`: the local content is added as a new entry), and a failed write keeps the local content. A `depends` status is read from where it lives (tracker: `agents.tracker.statuses.blocker`; local: `agents.statuses.done`); a tracker key that no local spec holds is always read from the tracker with `get`. Do not invent Jira or ADO status names. Credentials are in a local ignored file, never in git and never in chat.

If `agents.tracker` is absent, the files tracker is active. Same basename for all three files (example: `001-feature-example-name`):

| Path | Role |
|------|------|
| `docs/features/<basename>.feature.md` | Spec |
| `docs/prompt/<basename>.prompt.md` | Implementation prompt |
| `docs/feature-log/<basename>.log.md` | Append-only log |

Task key = basename. Branch name = basename, or `<basename>-N` when the old branch has a closed or merged PR. Status strings = `agents.statuses` (read from config; do not translate them from the conversation language). Artifact shapes: `.seh/references/` (`spec.feature.md`, `prompt.prompt.md`, `log.log.md`).

The change record and code stay in git on both modes. Settled brainstorm records stay under `docs/brainstorm/` (not a task tracker).

Several keys in one work-skill call: with git and `worktree` enabled, on hosts whose `sessionSpawn` is `start_session`, one session per key (`.seh/references/session-fanout.md`, planner `.seh/scripts/fanout-plan`). On `manual` hosts with git and `worktree` enabled, one command per key is printed. Git or `worktree` disabled (any host): keys run one after another in the current session in dependency order (`fanout-plan`, `mode: sequential`). One key runs in the current session.

## Live app testing

No agent runs live tests of the app on its own. This covers launching the app (dev build, packaged app, hidden Electron window), driving it (CDP, browser or computer control), taking or reading screenshots, and running a real agent CLI to try the app's behaviour, in the foreground or background, inline or in a subagent. It costs too many tokens.

- Allowed without asking: unit and DOM tests (`vitest`), typecheck, lint, build.
- An agent may only propose a live check while planning: the smallest scope that answers one named question, with what will be run and how many screenshots. It runs only after the user accepts that proposal in this session. Acceptance covers that scope only. A spec, prompt, lesson, autonomous mode or launch line is not acceptance.
- Without acceptance, record what only a live run can show as `open: not verified live (needs user acceptance)` and finish the task. This overrides "an action you can run yourself is done"; the Reviewer does not fail a criterion for it.

## Git

Allowlisted git/`gh` and Jira / Azure DevOps operations run through `.seh/scripts/`. Agents call those scripts. They do not compose the matching `git`/`gh`, `curl`, or `az boards` themselves. Git scripts read `agents.baseBranch` from `harness.config.json`. Optional `agents.commitTrailer` (one line, for example `Co-Authored-By: Name <mail>`) is appended to every commit `commit-task` makes; absent means no trailer. Jira and ADO scripts read `agents.tracker` and `harness.credentials.local.json`. No rebase, reset, or force. No merge of the PR (human on GitHub). `agents.git` (`worktree`, `commit`, `push`, `pr`; missing = all on; each needs the ones before it) switches operations off: the script answers `UNCHANGED` + `git: <op> disabled`; do not do that step another way on your own, and tell the user what is left. On the user's explicit request the operation still runs: pass `--user-request "<the user's words>"` to `start-task`, `commit-task`, `push-task` or `open-pr` (words from this session or a launch line carrying them verbatim; never for seh's own steps; empty is `BLOCKED:`). It lifts the guard for that one call, also when an earlier operation is off (with `worktree` off, a requested `commit-task` on the base branch creates the task branch in that checkout, switches to it and commits); it does not override git disabled, does not widen who may merge, and does not satisfy `/_shipit`'s need for all four. Unless `worktree` is disabled (then work in the launch checkout, sequentially), Implementer and Reviewer always use a git worktree at `$(git rev-parse --git-common-dir)/seh-worktrees/<task>`. A launch may name `Worktree: <abs>`. Architect does not use worktrees.

| Script | Who |
|--------|-----|
| `start-task` | Implementer at start; Reviewer if the worktree is missing, with `--existing` (`BLOCKED:` instead of a new branch). Creates or reuses the worktree; does not switch the caller. Copies this task’s file-tracker files into the worktree, then removes uncommitted copies of those paths from the launch tree |
| `commit-task` | Reviewer, after acceptance, or after resolving an update merge (from the worktree) |
| `push-task` | Reviewer |
| `open-pr` | Reviewer, after acceptance |
| `update-from-base` | Reviewer, only on a merge conflict with `Auto-merge: yes` |
| `return-to-base` | Reviewer, after the last enabled git operation (removes the seh worktree when clean) |
| `next-task` | Architect, for a new files basename. Reads refs, writes only a counter in `.git/`; prints `number:` |
| `jira` | `/_setit-se` (`meta`); Architect (`create`, `set`, `comment`, `get`, `transition todo`, `link`); Implementer (`get`, `transition inProgress`, `transition codeReview` at the end, `comment` / `set log`); Reviewer (`get`, `transition inReview` / `inProgress` / `done`, `comment`) |
| `ado` | Same who-calls-what as `jira`, when `agents.tracker.kind` is `ado`: `/_setit-se` (`meta`); Architect (`create`, `set`, `comment`, `get`, `transition todo`, `link`); Implementer (`get`, `transition inProgress` / `codeReview`, `comment` / `set log`); Reviewer (`get`, `transition inReview` / `inProgress` / `done`, `comment`) |

A `jira` / `ado` write verb in the rows above applies only when its action is ON (`create`: `create`, `link`; `spec` / `prompt` / `log`: `set` of that part, `comment` with `log`; `status`: `transition`); otherwise it is `BLOCKED:` and agents do not call it.

**Git disabled:** when `agents.baseBranch` in `harness.config.json` is empty or `null`, agents skip every git script and step (no worktree, branch, commit, push, PR), work in the launch checkout, and run multi-key calls sequentially. `done` then means accepted, with the change record written and status set where it lives. The scripts also answer `UNCHANGED` + `git: disabled`. Exception: the Architect still calls `next-task`, which answers `OK` + `git: disabled`.

Architect and Consultant: no git writes; they do not call the git scripts, except that the Architect calls `next-task` for a new files basename. Consultant does not call `jira` or `ado`.

## Tests

Write tests that would fail if the promised behaviour broke, not tests that restate the code.

- Assert what a caller can observe: exit status, output contract, files, git refs, and command argv. Do not assert that the source matches the implementation you just wrote.
- Vary every input the contract claims to read. If the code must use a configured value, the fixture must not be the value someone would hardcode.
- Name the invariant, then break it in your head. If a plausible bug (hardcoded default, extra side effect, wrong target) would still pass, the test is incomplete.
- Exercise the real command. Stub only an external boundary. A scan of the implementation is not a behaviour test.

## Versioning

- Version: SemVer in `package.json` `version`, mirrored in `package-lock.json`. The product version is not `.seh/VERSION`.
- Shipped paths: `src/`, `resources/`, `package.json` (`dist/` is gitignored build output).
- Any change under shipped paths bumps the version in the same change. Changes outside them (docs, tests, tooling) do not.
- Patch (fix, copy; no new or removed behaviour or config key): bump without asking.
- Minor (new behaviour or config key, backward compatible) and major (removed or changed behaviour or key; breaks install or config): propose the level and wait for approval.
- One bump per unreleased set: if `CHANGELOG.md` has an entry for the current untagged version, extend it instead of bumping again. If a change needs a higher level, raise the number in that entry, `package.json` and `package-lock.json`, with approval for that level. Never add a second entry for one version.
- Every bump extends the matching `CHANGELOG.md` entry (Keep a Changelog: Added / Changed / Fixed / Removed). A shipped change without a changelog line is not finished.
- A PR from `dev` into `main` publishes a version. After it merges, tag the merge commit on `main` with `v<version>` (version from `package.json`). Do not tag PRs into `dev`.
- Run `git fetch origin --tags` before checking whether a version is tagged.

## Stops

Not questions and not Consultant `must-fix`. One line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

If a `.seh/scripts/` helper refuses, copy that `BLOCKED:` line into the report, stop that path, and do not work around it with raw `git`, `gh`, or `curl`. Shape: `.seh/references/BLOCKED.md`.

<!-- seh:rules:start -->
## seh rules

Rule files written by seh. Read a file before working on the paths it names. Scope is advisory.

- Read `.codex/rules/lesson-general-verification.md` for all work.
- Read `.codex/rules/lesson-typescript-fs-watch-tests.md` when working on `tests/main/**/*.test.ts`.
- Read `.codex/rules/seh-javascript-modules.md` when working on `**/*.js`, `**/*.jsx`, `**/*.mjs`, `**/*.cjs`.
- Read `.codex/rules/seh-javascript-tests.md` when working on `**/*.test.js`, `**/*.test.jsx`, `**/*.spec.js`.
- Read `.codex/rules/seh-typescript-modules.md` when working on `**/*.ts`, `**/*.tsx`.
- Read `.codex/rules/seh-typescript-tests.md` when working on `**/*.test.ts`, `**/*.test.tsx`, `**/*.spec.ts`.
- Read `.codex/rules/seh-ux-a11y-a11y.md` when working on `**/*.tsx`, `**/*.jsx`, `**/*.vue`, `**/*.svelte`, `**/*.html`, `**/*.razor`, `**/*.cshtml`.
- Read `.codex/rules/seh-ux-a11y-states.md` when working on `**/*.tsx`, `**/*.jsx`, `**/*.vue`, `**/*.svelte`, `**/*.html`, `**/*.razor`, `**/*.cshtml`.
- Read `.codex/rules/seh-ux-a11y-touch-i18n.md` when working on `**/*.tsx`, `**/*.jsx`, `**/*.vue`, `**/*.svelte`, `**/*.html`, `**/*.razor`, `**/*.cshtml`.
<!-- seh:rules:end -->
