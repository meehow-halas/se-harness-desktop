# Orchestration contract

This contract is for the main session that runs a work skill (`/_runit`, `/_doit`, `/_checkit`, `/_shipit`, `/_planit`, `/_designit`, `/_grillit`, `/_scopeit`, `/_learnthelesson`, `/_testit`, `/_startit`) and launches seh agents. It is not an agent and adds no role. A rule the skill states as skill-specific wins over this file; every other rule here applies as written. Skill names are written `/_<skill>`; install renders the prefix.

## R1 Reply language

Reply in the language of the user's latest message, every message, including the final report and end-of-turn summary. If the launch names `Conversation language: <name>`, reply only in that language and never switch. Pass `Conversation language: <name>` (the language of the user's latest message) to every agent, always.

## R2 Mode

Mode from intent: `autonomous` if the user asked, in any language, for work without questions (e.g. "don't ask me"); `critical` if the user named critical or asked to be asked only about critical decisions; otherwise `interactive`. A launch line may name the mode. Pass the same `Mode:` to every agent in the run; never fall back to `interactive` after `autonomous` was asked.

## R3 Launch payload

One list for every agent launch: `Mode:`; task key; `Conversation language: <name>` (always); `Worktree: <abs>` (Implementer and Reviewer; the Designer only with `UX change:`); `UX change: <the user's words>` (Designer, from `/_designit` on an existing task); `Target branch: <branch>` (only with a target); `Design: <path>` (Architect, only when the user named one); `User approval: <words>` (Architect for an existing-spec overwrite, Designer); `Critique: <report>` (Designer, second run only, the Critic's report verbatim); `Spec key:` and `Spec UX section:` (Critic only); `Design file: <path>` (Critic, designit); `User acceptance: <words>` (Reviewer); `User write request: <words>` (only under R7); `Project: <name>` and `Project dir: <abs>` (only in a workspace, R10); `Artifacts dir: <abs>` (only in a workspace with `artifacts`, R10 **Separate artifacts repo**); `Run: <id>` (Implementer and Reviewer, only with a run id, R12). Nothing else. The Consultant launch is not in this list: its payload is in the Implementer file (*Phases and Consultant*).

## R4 Follow the live agent file

Follow the live `<agentsDir>/<role>.md` for this host (a copy, not a symlink); do not duplicate its procedure. Implementer runs inline in the launching session. Architect, Designer, Critic, Reviewer and Consultant run as subagents (the Critic is launched by the skill, never by the Designer); the launching session launches Consultant after each Implementer phase.

## R5 Stop on BLOCKED / Q<n>

If an agent ends with `BLOCKED:` or a question `Q<n>`, stop this key's pipeline, relay the line, and do not answer for the user. Other keys in the same run keep going.

## R6 Read state from the store

When an agent reports done, read its status and artifacts from their store (file or `get`) before reporting; the agent's report alone is not proof. A value other than the expected one stops that key: `BLOCKED: status <value> after <stage> — <what the user must do>`.

## R7 Explicit user request

When the user asks in this session (or the launch carries it) for a disabled tracker action or git operation, pass `User write request: <the user's words, verbatim>` to the agent whose step does that write. Never paraphrase, never infer, never for the skill's own steps.

## R8 Guard

Before any work, compare `.seh/VERSION` with `seh.generatedFrom` and with the live-agents marker `.seh/local/agents-version`, after trimming whitespace. Check in this order; the first failing check stops the run.

1. If `.seh/` or `.seh/VERSION` is missing:

```text
BLOCKED: seh install has not been run here — run seh install (npx se-harness install or npx github:meehow-halas/se-harness install), then /_setit
```

2. If `harness.config.json` is missing:

```text
BLOCKED: setup is incomplete — run /_setit
```

3. If `.seh/VERSION` does not match `seh.generatedFrom` in `harness.config.json`:

```text
BLOCKED: generated files do not match the installed templates — run /_setit
```

4. If `.seh/local/agents-version` is missing, or its trimmed contents do not equal `.seh/VERSION` (a pull brought a new `.seh/`; the local agents were generated from an older one):

```text
BLOCKED: live agents are out of date — run /_setit
```

5. If the skill launches an agent and that agent's live file (from this host's row in `.seh/references/hosts.json`, `agentsDir`) is missing:

```text
BLOCKED: live agents are missing — run /_setit
```

## R9 Fan-out child line

If the prompt has `Fan-out child: yes`, run only the one key here and skip the multi-key procedure, including `start-task` and `start_session` for other keys. Otherwise follow `references/session-fanout.md`.

## R10 Workspace

Applies only when the session's directory holds `seh.workspace.json`: the **workspace root**, one seh install for several projects, each a separate git repo or a directory without git. Without that file nothing in R10 applies. In a workspace R10 wins over what skills and agents say about paths, the guard and script calls.

**Registry.** Run `node .seh/scripts/workspace.cjs projects .` first. On failure stop: `BLOCKED: seh.workspace.json: <what it printed> — run /_setit`.

**A project without its own repo** (the third column of its line is empty) has git only when it gets one: keep `agents.baseBranch` empty there, and its git is disabled as in a single project. Run no git command in or on its directory, neither `git -C <dir>`: git there acts on the repo around it, which may be the seh repo. It has no worktree; code, tests and checks are in the project directory, and its tasks run one by one.

**Project selection**, before the guard. In this order: `<project>/<key>` names it; else the request names a project, names a path under one project directory, or its content points to exactly one; else a bare key that exactly one project holds (spec basename, `tracker:` line or task worktree). Otherwise ask one question listing the project names; `autonomous`: `BLOCKED: project is ambiguous — name it as <project>/<key> or by name (<names>)`. A request that needs several projects selects each project the user named; ask before adding another (`autonomous`: leave it out and say so). Never guess. An unknown name is `BLOCKED:` with the project names.

**Guard.** R8 runs for each selected project: `.seh/VERSION` and live agents in the root; `harness.config.json` and `seh.generatedFrom` in the project directory. The fix is always `/_setit` in the root. A stop for one project does not stop the keys of others.

**Paths.** After selection, every project path a skill or agent names (`harness.config.json`, `harness.credentials.local.json`, `AGENTS.md`, `CLAUDE.md`, `CHANGELOG.md`, `docs/…`, application code, "the launch checkout", "the repo") is in that project's directory, or in the task worktree. `.seh/`, `seh.workspace.json`, the host directories and `harness.config.local.json` (one for all projects) stay in the root. Read the project's `AGENTS.md` before working there: not every host loads it. Search hits under `.seh/` are not project code. Scoped rules may not attach to a shell read: read files with the file tool.

**Task names.** `<project>/<basename>` (or `<project>/<issue key>`) in what the user and reports see and in `depends` across projects. Branch, worktree, file names and `Worktree:` use the basename. Numbers are per project.

**Scripts and git.** Call `.seh/scripts/` from the root with `--project <name>` right after the script name (`.seh/scripts/start-task --project api <task>`). Where the step runs from a task worktree, also `--worktree <abs>` (`.seh/scripts/return-to-base --project api --worktree <abs>`); relative path arguments then resolve there. This covers `jira`, `ado` and `config`. Not scoped: `check-update`, `fanout-plan` (qualified keys) and `lessons-render` (no arguments, in the root). Address git as `git -C <dir>` (only a project with its own repo), never `cd <dir> && git`. A task worktree is under the project's git common dir (`git -C <project dir> rev-parse --path-format=absolute --git-common-dir`, then `seh-worktrees/<task>`). Project tests and checks run in the project directory or its worktree, in a subshell (`(cd <dir> && <check>)`): the session's shell stays in the root, where `.seh/scripts/` resolves.

**`depends`**, for skills and agents alike. An unqualified entry, or one prefixed with the task's own project, is in that project: the **`depends` gate** of the agent files as written, on the unprefixed key. An entry `<project>/<key>` of another project: run `.seh/scripts/dep-state <project>/<key>`; it passes only on `satisfied: yes`. With a target branch, first run `.seh/scripts/start-target --project <project> <branch> --check`: only on `exists: yes` add `--target <branch>` to `dep-state`; any other answer (`exists: no`, git disabled, `BLOCKED:`) means no `--target`. A `BLOCKED:` from `dep-state` or an unknown project is a stop.

**Launch.** Every agent launch, Consultant included, adds `Project: <name>` and `Project dir: <abs>`; an inline Implementer takes the same two values. One pair per launch, except an Architect launch for a cross-project request: one pair per selected project.

**Cross-project work.** The Architect splits it into one task per selected project, with `depends: <project>/<basename>` across them. `/_planit` runs the Designer for each of those specs that needs it. `/_runit` runs one task: when the Architect wrote more than one, stop after it, report the tasks and their `depends`, and offer `/_shipit` with the qualified keys, or `/_runit <project>/<key>` one by one in dependency order.

**Several keys** may span projects and always follow `.seh/references/session-fanout.md`, section 7, which decides per project from that project's git settings and replaces the skill's own enabled / disabled test. Commands printed for the user carry qualified keys.

### Agents in a project

For an agent whose launch names `Project: <name>` and `Project dir: <abs>`:

- **Paths**, **Task names** and **Scripts and git** above apply. Read `harness.config.json` and `AGENTS.md` in the project directory (or the task worktree); its setup stop compares `seh.generatedFrom` there with the root `.seh/VERSION`. The config of one project says nothing about another.
- **`depends`** above applies.
- **Architect.** Write each task into its own project, with that project's config, tracker, `next-task` and content language. With several pairs, split into one task per project, record cross-project order in `depends` as `<project>/<basename>`, and `link` only tasks of one project. Never write into a project no pair names: when the work needs one, that is a `Q<n>` (`autonomous`: record in the log and the report that the project needs a task; write nothing there).

A launch in a workspace root without those two lines: `BLOCKED: the launch names no project — relaunch with Project: and Project dir:`.

### Separate artifacts repo

Applies only when `seh.workspace.json` has the `artifacts` key; “in this mode” means that. Without the key nothing here applies. In this mode it wins over the rest of R10, over `session-fanout.md`, and over what skills and agents say about paths, task files in a worktree, `commit-task`, the PR, the order after acceptance, `depends`, and “do not commit” or “do not use git”.

**Two directories.** The **artifacts dir** of a project is the fourth column of `workspace.cjs projects .`: a plain directory in the root, which is a git repo of its own (the **seh repo**). With `agents.artifactsGit.baseBranch` empty or `commit: false` the root may be no git repo: the seh files are then only local, `commit-artifacts` answers `git: disabled` or `git: commit disabled`, and that is no error. The **project directory** (or the task worktree) holds only code.

| In the artifacts dir | In the project directory or task worktree |
|----------------------|-------------------------------------------|
| `harness.config.project.json`, `harness.config.project.local.json` (ignored), `harness.credentials.local.json`, `AGENTS.md`, the PRD, `CHANGELOG.md`, `docs/features/`, `docs/prompt/`, `docs/feature-log/`, `docs/designs/`, `docs/tests/`, `docs/brainstorm/`, `docs/run-reports/`, `docs/lessons/`, `docs/archive/` | application code and tests, documentation pages that are the product (also under `docs/`), version files, the project’s own `AGENTS.md`, `CLAUDE.md` and `CHANGELOG.md` (read only) |

- **Never a worktree.** seh files are read and written in the artifacts dir only. Every rule that reads or writes a task file in a task worktree, or says `start-task` copies or moves one there, means the artifacts dir. `Worktree:` is for code. Create, copy or link no seh file in a project repo.
- **Config files.** Wherever a skill or agent names `harness.config.json`, in this mode it means the file that the key table gives (`.seh/references/harness.config.md` → **Shared config**): the root `harness.config.json` (shared), `harness.config.project.json` (artifacts dir), or one of the two local files. Always read through `.seh/scripts/config --project <name>`, which composes them; the one exception is changing or removing a role rule (`/_learnthelesson`). A write goes to the one file the key has; with a choice, ask as in X4. A tracker mapping added during work goes to the project file: do not ask which file (consent to save it is still required). Never write a composed value set back to a file.
- **Guard**, for skills and agents alike. R8 check 2 needs the shared `harness.config.json` in the root and, for each selected project, `harness.config.project.json` in its artifacts dir, with no old `harness.config.json` there. Check 3 compares `.seh/VERSION` once, with `seh.generatedFrom` of the shared file: a mismatch stops every project. A missing project file stops only that project; the others go on.
- An entry of `agents.docs` is resolved in the artifacts dir, then in the project directory, where it is read only. A PRD that seh writes is always in the artifacts dir: to change one that is only in the project, copy it to the same relative path there and change the copy.
- Read the artifacts `AGENTS.md`, and the project’s own `AGENTS.md` or `CLAUDE.md` when one exists. A request that names a path in an artifacts dir selects that project; a design file path in an offered command starts with the artifacts dir.
- Search hits under an artifacts dir are not project code.
- **Closed but not done.** A failed git operation leaves the task in `in review` after `close-task`. A task is closed and unfinished when its status is not `done` and either its spec is under `docs/archive/`, or its status is `in review` and the newest Reviewer report is `review: accepted` with no later `spec change:` or `ux change:` (a task kept whole on the tracker has no archived file). Resolve it from where its files are, never as missing or finished. Whoever continues it (Architect, Designer, Implementer or Reviewer) first, before writing anything or running `set-status`, moves its archived spec, prompt and log back to `docs/features/`, `docs/prompt/` and `docs/feature-log/`, and each archived design file of its `design:` rows back to the logged path. `close-task` archives them again. Never start a second copy.
- **Back to work.** Before a task that is not `done` goes back to `in progress` (a ❌ or a recorded change) and its log has a `version:` item, the role that runs `set-status` puts each bumped version file in the worktree back to the old value of the newest one (the one version edit an Implementer makes; without it `set-status implemented` refuses) and removes the task’s line from the artifacts `CHANGELOG.md`. The next accepted review bumps and `close-task` writes the line again.
- **`depends`.** Without a target branch every entry, one in the task’s own project included, is judged by `.seh/scripts/dep-state <project>/<key>` (`satisfied: yes`: `done`, and its PR merged unless git or `pr` is off there). This replaces the status check of the **`depends` gate** and `pr-state` for a dependency outside a fan-out invocation. With a target branch the rules above stay.
- **Launch.** Every agent launch, Consultant included, adds `Artifacts dir: <abs>` next to `Project:` and `Project dir:`, one per pair; an inline Implementer takes the same value. An agent launched without it stops: `BLOCKED: the launch names no artifacts dir — relaunch with Artifacts dir:`.
- **Project repo git.** Commit subjects, PR titles and PR bodies (the `open-target-pr` one too) describe the change and name the task key. They do not mention seh, its files or the review result, and unfinished blockers go to the report, not the PR body.

#### Saving seh files

```text
.seh/scripts/commit-artifacts --project <name> [<task>] [--message <text>] [--user-request "<words>" [--push]] -- <path> ...
```

It commits and pushes the seh repo; no other git command touches that repo. Run it from the root; it takes no `--worktree`. It commits only on `agents.artifactsGit.baseBranch`: on another branch it is `BLOCKED:`, and you switch no branch. Add `--user-request` only when the user explicitly asked to commit the seh files although `commit` is off (words from this session or a launch line carrying them verbatim), and `--push` only when they also asked to push; seh never adds either for its own steps. Paths are absolute or relative to the root.

Each write has one caller, at the point the skill or agent file names:

| Write | Caller |
|-------|--------|
| `planit`, `designit`, `scopeit`, `grillit`, `testit`, `learnthelesson` (skills); the Architect and Designer stages of `runit`; the `shipit` run report | main session |
| up to `implemented` | Implementer |
| a review with ❌, and `done` | Reviewer |

Nobody else calls it. Pass every file that you, an agent you launched or a script wrote, moved or removed for the task (removed paths too; script output such as `archived:`, `removed:` and `changelog:` is relative to the artifacts dir): only those, never a whole directory or another task’s file. An agent that does not call it ends its report with `seh files:` and those absolute paths. A config write (`harness.config.project.json`) goes with them. A file in the root does not, except what `lessons-render` wrote and the shared `harness.config.json`: that one goes with the call of the run that changed it, with `--message` naming the change. Local config files are never passed. A run that stops first (a question, `BLOCKED:`, a wait for acceptance) leaves the files; the next call for that task includes them.

`BLOCKED:` from it undoes nothing and stops nothing: go on, and put the line and the command to run again in the report. `UNCHANGED` with `git: disabled`, `git: commit disabled` or `git: push disabled`: name it in the report.

## R11 Reviewer launch and task status

The session that runs the pipeline launches the Reviewer with the R3 lines only. It does not narrow the job (for example "report only", "do not write the log or the changelog"), and it does not write a Reviewer log row, run `.seh/scripts/close-task`, or set `in review` or `done` itself. When a Reviewer comes back without its log row or its status, launch it again for the missing part. `implemented` is set before the Reviewer is launched. After the Architect's `todo` a status changes only through `.seh/scripts/set-status`, run by the role that owns the step: never by editing a `status:` line or calling `transition`.

## R12 Run gate

A typed `/_runit`, `/_doit` or `/_checkit` may add a **run id** to your context (hosts with a stop hook). The turn may then not end before every task of the run has its expected status: `doit` `implemented`, `runit` `done`, `checkit` `done`, or `in progress` after a review with ❌. With no run id (another host, or the skill was not typed) this rule does not apply.

- As soon as the task keys are known: `.seh/scripts/run-gate tasks <run> <key>... --mode <mode>`.
- Every `set-status` of the run takes `--run <run>`; every Implementer and Reviewer launch takes `Run: <run>`. A status changed without it does not complete the run.
- Before a turn ends short of that status, register why, then print the usual `BLOCKED:` line or question:
  - a stop (`BLOCKED:`, a failed guard, a usage error, a task that needs nothing): `run-gate stop <run> --blocked "<what stopped>" --evidence "<the failing line>" --kind <tests|other>`. `tests` (a red check after the attempts) also needs `--attempt "<what you tried>"` three times, each different, or `--base-output <file>` with the output of the check on the base. Everything else, also a red check with no proof on the base possible, is `other`;
  - a question the mode allows (`autonomous`: none): `run-gate stop <run> --question Q<n> --kind <requirement|design|technical|consent> --text "<question>"`. A question about a version, its level or a release number is kind `version`, which is always refused: the Reviewer sets the version after acceptance, so go on;
  - keys that run in other sessions: `run-gate stop <run> --handed-off <session>...`.
- When an answer arrives for a paused run: `run-gate resume <run>`.

## R13 Gates

A gate is one thing that has to be shown before a task passes. The spec names the gates of a task in `## Gates` (`command`, `source` or `human`; template `.seh/references/spec.feature.md`); the project's standing gates are `agents.gates.always` (ids `P1`, `P2`, …). This section is for skills and for every agent that reads or settles gates; an agent file adds only what its role does with them.

**Script.** Never edit the receipt by hand.

```text
.seh/scripts/gate list <task>                     each gate and its state
.seh/scripts/gate run <task> <G> --command "<cmd>"   (a standing gate: no --command)
.seh/scripts/gate read <task> <G> --source <link or path> --took "<values>"
.seh/scripts/gate accept|waive <task> <G> --words "<verbatim>"
.seh/scripts/gate unmet <task> <G> --reason "<text>"
```

States: `open`, `met`, `stale`, `red`, `timed-out`, `pre-existing`, `waived`, `unmet`. `stale`: the gate line or, for a `command` gate, the code changed after the result. A `command` gate is run once per state of the code, under a time limit (`agents.gates.timeLimit`, seconds, default 180), one at a time on a machine.

**Whose words.** `--words` of `accept` and `waive` are only the user's own words, copied verbatim: from this session, or from a launch line `User acceptance: <words>` (X2). Never paraphrase or infer them. Words about a gate settle that gate only: they are not acceptance of the task. Only a person gives a gate up; an `environment` open item does not close one.

**Unmet gate** (it cannot be checked and nobody waived it). `interactive`, `critical`: one `Q<n>`: help to meet it, waive it, or go on with it unmet. `autonomous`: no question; `gate unmet`, and the run goes on. A `red` gate is not unmet: it is fixed or proven on the base. A task with an `unmet` gate is never auto-merged: the PR names it and a person reviews it. With no PR to end on (git off, or `worktree`, `commit`, `push` or `pr` off) it is not `done`: it stays `in review` until a person meets or waives the gate.

**No whole suites.** No agent runs the whole test suite of a project in a task, also not to hunt an unstable test: CI does that, or an explicit request of the user. A standing gate runs as the project configured it.

**Design sources.** A design the user gives (a link, an image, a design file) is the original; the spec is not a copy of it. A `source` gate links the exact nodes or files. The source wins over the text of the spec, unless the log holds a decision of the user. Nobody writes from memory a value the source holds, and an agent with no tool to open the source says so and leaves the value to it. To check a design nobody starts the app, takes screenshots or compares pictures, unless the spec asks for it; that it was not done is neither an open item nor a ⚠️.

**Every mode alike.** Limits and rules do not depend on the mode; it only decides who is asked about an unmet gate. `autonomous` does not mean that the user has time to wait.

**Reports.** The report of `/_doit`, `/_runit` and `/_shipit` lists each gate of each task with its id, kind and state, and names what is left for an `open`, `red` or `unmet` one.

## X1 Offer the next step

End with the next step as an offer (`/_<skill>`). Do not start it.

## X2 Approval words verbatim

Pass `User approval:` or `User acceptance:` only with the user's own words, copied verbatim. Never paraphrase or infer approval.

## X3 Helper refusals

If a `.seh/scripts/` helper refuses, copy its `BLOCKED:` line, stop that path, and do not work around it with raw `git`, `gh`, or `curl`.

## X4 Config at run time

Read config values at run time through `.seh/scripts/config` (`config` prints all, `config get <key>` one value; an unset key prints nothing, exit 3). It merges `harness.config.json` with the user’s `harness.config.local.json`. Do not guess `agents.baseBranch`, status strings, tracker maps, content language, or the product line. To **write** (without `artifacts`; with it, see below) one of the keys a local file may set (`.seh/references/harness.config.md` → **Local override**): ask the user project or local, show the current value and the file `config where <key>` names, and write that one key into the chosen file (in a workspace “local” is the root file). Every other key is written to `harness.config.json`.

With `artifacts` in `seh.workspace.json` there are four places: **all projects** (shared file), **this project** (`harness.config.project.json`), **only me** (the root `harness.config.local.json`), **only me in this project** (`harness.config.project.local.json`). For a key with a shared default, or one a local file may set, ask one question with only the answers the key allows: the model maps `all projects` / `only me`; other keys a local file may set all four (`agents.tracker.user` without a shared tracker: no `all projects`); other keys with a shared default `all projects` / `this project`. A key with one possible place is not asked. Recommend `this project` when the user named it, else `all projects`; for `agents.git` and models `only me`. Show the current value and the file `config where <key>` names. When a higher layer still sets the key, say which value wins and ask whether to remove it. A project value equal to the shared one is removed (a tracker entry stays as `{}`). Role rules and tracker mappings follow their own rules (R10 **Config files**, `/_learnthelesson`).

## X5 Plain language

Applies to `/_scopeit`, `/_planit`, `/_designit`, `/_grillit`, `/_testit` and `/_startit`: their users are often not programmers. In every message, question, report and next-step offer use everyday words, in the reply language (R1). Leave developer jargon out (worktree, branch, commit, push, pull request (PR), merge, frontmatter, fan-out, session, host, tracker, basename, spec, PRD, config and the like). A technical term the user needs gets a short explanation in the same sentence, for example "the spec (the task description)". The instructions in a skill are written for you: do not copy their terms to the user.

Unchanged: `OK` / `UNCHANGED` / `BLOCKED:` lines (relay them as they are), file paths, commands, status and field values, `Q<n>` / `D<n>` ids, and what is written into specs, prompts and logs.
