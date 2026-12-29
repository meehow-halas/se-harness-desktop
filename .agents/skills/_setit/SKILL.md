---
name: _setit
description: First-time seh setup and later parameter changes. Use when the user wants the harness installed or set up, or a project setting changed (models, base branch, packs, AGENTS.md, Jira / Azure DevOps tracker), even without naming the skill; also when the user runs $_setit.
---

# $_setit

Finish first-time setup, or later change the same config. The CLI does not configure the project.

Generate from `.seh/` only. Do not invent CLI commands. Do not `npm install -g`. Do not write to `~/.claude/`, `~/.cursor/`, `~/.config/opencode/`, `~/.codex/`, or any other machine-wide path. Do not commit.

Read `.seh/references/hosts.json`. Install and this skill **always write every row**. This skill asks only which harnesses are selected (**Harness selection**, `agents.harnesses`); it asks model questions for selected rows only. If that file is missing, stop:

```text
BLOCKED: seh install has not been run here — run seh install (npx se-harness install or npx github:meehow-halas/se-harness install), then $_setit again
```

Ask **one question at a time**. Wait. Do not dump a questionnaire. Stops (not questions) are one line:

```text
BLOCKED: <what stopped> — <what the user or another skill must do>
```

---

## Entry

1. If `.seh/` is missing, or `$_setit` is absent from **every** `skillsDir` in `.seh/references/hosts.json` (present in **any** listed `skillsDir` is enough):

```text
BLOCKED: seh install has not been run here — run seh install (npx se-harness install or npx github:meehow-halas/se-harness install), then $_setit again
```

2. If `.seh/VERSION` is missing: same stop.

These are the only two reasons for that stop. Check each with its own plain command; never chain checks with `&&` / `||`, and never fold a git probe into them: a failing command is not “seh install has not been run”.

**Setup skill check.** The skill lives in the directory `_setit` (the skill name, not what the user types). Test the literal path in single quotes, for example `test -e '<skillsDir>$_setit/SKILL.md'`. Never write the typed invocation (`$`, `/` plus the name) inside a shell command: with the default prefix `_`, a shell reads `$_setit` as a shell variable named `_setit`, the path comes out wrong, and a good install looks missing.

Git is optional. A project that is not a git repository is normal (git disabled, `agents.baseBranch` empty), never a `BLOCKED`. When a later step needs to know, probe git alone with `git rev-parse --is-inside-work-tree 2>/dev/null || echo no-git` and treat `no-git` as “git not detected”.

**Started move (before step 3 and everything below).** A move of seh files is started, here in the root, when `.seh/local/move/<name>.json` exists, or when `<artifacts dir>/<name>/harness.config.json` (the artifacts dir is `artifacts.dir` of the registry, else the line in `.seh/local/move/artifacts-dir`, else `projects`) exists in a directory that is not a git repository of its own and either the registry has no `artifacts` key (or is missing) or it does not list `<name>`. Offer to finish it with `$_moveit <name>` (read `.seh/skills/moveit/SKILL.md` and follow it in this session) before any registry check and any question about that project. A yes is the consent to move. Then continue here. With a registry that has `artifacts`, a finished move of a project it does not list is not done: run the rest of **Add a project** for it, from the registry on, without asking whether to add it. In a workspace switch, finish it as **Switching to a separate seh repo** says. A `seh.workspace.json` without `artifacts` in a root that is a git repository is a stopped switch even with none of these files: finish it the same way. A name with `.seh/local/move/<name>.excluded` was left out on purpose: say so in one line and go on.

**Stopped move back.** A record with `"to": "project"` is a project on its way out of the seh repo. Offer `$_moveit <name>` in the same way, and ask nothing else about that project, its config included, even when it has no project file. Declined: say that `$_moveit <name>` finishes it, write nothing for that project and go on with the others. Finished with no `seh.workspace.json` left (it was the last project): stop.

**Returned projects (after the two checks above, before any other).** A move back leaves no record once the project has its local file. `git log --format= --name-only -- '*/harness.config.project.json'` in the root lists the project files the seh repo had; a **returned** name is one whose file is no longer on disk and which the registry does not list. None: skip this.

- The directory of a returned name (its `dir` in `git log -p -- seh.workspace.json`, else the name), named by a `/<dir>/` line of the root `.gitignore`, not in the registry, with a `harness.config.json` and no `.seh/`: its return stopped before `seh install`. Offer `$_moveit <name>`; declined: say that it finishes the return.
- No `seh.workspace.json`: this was a seh repo and every project has left it. After that offer, say so and stop: no first or later run here, no question, nothing generated. A directory under `projects/` that still holds files is what a clone has left of a return: name it and say that `$_moveit <name>` moves those files.

**Stopped first setup of a seh repo.** With no `seh.workspace.json` here, a `harness.config.json` that holds nothing but `agents.artifactsGit` is what **Set up** left when it stopped before the registry. It is neither a project config nor a replaced one: here in **Entry** treat it as missing. **Set up** writes it again.

**Projects with their own seh (before the workspace check).** When `seh.workspace.json` is missing, run `node .seh/scripts/workspace.cjs own-seh .`, also when `harness.config.json` is present here. It prints every subdirectory that is a git repository with its own `.seh/` and `harness.config.json`. Nothing printed: go on. Otherwise say that the settings of these projects do not apply here and that they can move into a separate seh repo with their settings kept, and ask one question before any other. **Move** (recommended): a `harness.config.json` here belongs to none of them; show it and, after a yes, move it to `.seh/local/replaced-config.json`; then **Workspace** → **Detection**. **Do not move**: only on that explicit answer go on with the workspace check and step 3. Never write a config here before the answer.

**Workspace check (before step 3).** One seh install can serve several projects. If `seh.workspace.json` exists here → **Workspace** → **Later run**. If it is missing, `harness.config.json` is missing, at least one first-level subdirectory is a git repository that is not a submodule of this one (**Detection** step 1), and this directory is either not in a git repository or the top level of its own one → **Workspace** → **Detection**. With the same two files missing, and the same condition on this directory, a user who asks for a workspace and names its project directories also goes there, whatever those directories are: deeper than the first level, or without a git repository of their own (**A project without its own repo**). Otherwise, and when the user declines the workspace, continue with step 3: nothing in **Workspace** applies.

3. If `harness.config.json` is **missing** → **First run**. If it is **present** → **Later run**.

Do not overwrite keys the user did not confirm. Do not regenerate generated files as a silent first-run repeat. A later-run template mismatch (`.seh/VERSION` ≠ `seh.generatedFrom`) is not a first-run repeat: finish incomplete role `model` maps first, then regenerate live agents, work skills, and rules, then continue the later-run path.

---

## Harness selection

`agents.harnesses`: array of host `id`s from `.seh/references/hosts.json` that this project uses. It holds exactly the selected ids.

**When asked.** First run: always, before any model question. Later run: not by itself. Asked only when the user asks to change the harnesses, or when the key is missing (config from before 2.11.0). A later run without that request leaves `agents.harnesses` unchanged and asks no harness question.

**Question.** One multiselect over every row in table order, each shown as label and `id`. Preselected (the default): rows whose `skillsDir`, `agentsDir` or `hooksFile` exists at project root, plus `claude-code`. Reply with the ids to keep, e.g. `claude-code, cursor`; a reply that accepts the preselection (`ok`, `skip`, empty / Enter) keeps it. Write the answer to `agents.harnesses`.

**Unselected rows.** No model question and no skip / yes question for them. Their role map comes from `modelSuggest` (**Role model maps**). Their files and map stay as they are; seh deletes no file of an unselected harness.

**Change of selection** (only on request). A newly selected row without a map entry gets **per-host confirm** (**Role model maps**). An unselected row keeps its map and files. Write `agents.harnesses` once the user has answered.

---

## Role model maps

`agents.roles.<role>.model` must be an object whose keys are every `id` in `.seh/references/hosts.json`. Each value is a non-empty string, except on a row with `agentFormat` `codex-toml`, where `""` is valid and means **no change**: the live agent has no `model` and Codex uses the session model. A JSON string is not a map. Do not copy another host’s model onto a live file.

Interview defaults come from that host row’s `modelSuggest` (`architect` / `designer` / `implementer` / `consultant` / `reviewer` / `critic`). If that field is missing, ask without a suggestion. Do not translate one host’s model id into another’s. Do not `if (id === "claude-code")` for suggestion text.

If generation needs a model and `agents.roles.<key>.model[<host.id>]` is missing (or empty on a row that is not `codex-toml`):

```text
BLOCKED: role model missing for host <id> — run $_setit
```

On a `codex-toml` row the helper text adds: a model name is passed through as given and its availability depends on the account; reply `none` (or `no change`) for a role to omit `model` and inherit the session model. Store `""` for it. Tell the user once that the suggested ids come from the docs and are unverified for their account.

**Per-host confirm (first run, legacy, missing host).** For each **selected** host (table order), prefill all six roles for that host’s `id`, show a table (architect / designer / implementer / consultant / reviewer / critic → model), then **one question per host**: whether to change any of those models. Skip / no = accept the table. Yes = the user may reply once with overrides (e.g. `architect: opus`); apply only named roles; leave the rest from prefill. If parsing is unclear, one follow-up question only. Do not stamp live `model:` until every host is confirmed.

**Show each table once.** The table and its question appear once, in the question itself. Do not repeat the same table or the same question in a message before it, after it, or in the closing summary. The same rule applies to every confirmation in this skill (project name, tracker, language, tracker offer): one message per question, no re-printed copies.

**Question wording.** Frame the question as **change**, not **keep**. Do not ask “Keep these models?”, the same question in the user's language, or similar — **yes** on a keep-framed question means accept, but this flow treats **yes** as “I want overrides”. After the table, use a **change** question plus helper text in this shape (replace `<host label>` with a readable name from the host row’s `id`, e.g. `claude-code` → Claude Code):

```text
Change any role models for <host label>? Reply skip or no to keep the table as shown. Reply yes and list overrides in one message (e.g. architect: opus).
```

**Reply mapping.** Accept the table: `skip`, `no`, empty / Enter, or clear “keep / ok / leave as shown” intent in the user's language. Apply overrides: `yes`, `change`, an affirmative in the user's language, or a `role: model` list without yes. If you asked a keep-framed question by mistake and the user answered as if keeping (e.g. an affirmative with no override list), accept the table; do not ask again for overrides.

**Missing role (config from before the Designer).** `agents.roles.designer` is absent while the other roles have complete maps. Treat it like a missing host key for that one role: for each **selected** host (table order; an unselected row takes `modelSuggest` silently, see **Harness selection**), prefill `designer` from that row’s `modelSuggest.designer` (when absent, from `modelSuggest.implementer`; when also absent, ask without a suggestion), show the table of that role, and ask one **change** question per host in the shape above. Skip / no = accept the table. Write the map when every host is confirmed. The same applies to `critic` when `agents.roles.critic` is absent (config from before 3.1.0), prefilled from `modelSuggest.critic` (when absent, from `modelSuggest.reviewer`).

**Legacy string.** If `model` is a string, the map is incomplete. Prefill every role on every host `id` with that string. Then use **per-host confirm** on each selected host (mention `modelSuggest` for that host in helper text when a role’s suggest differs from the prefill). Write the map when all hosts are confirmed.

**Missing host key.** Same **per-host confirm** when a **selected** host’s `id` is not in the map (for example a new row after upgrade). An unselected row missing from the map takes `modelSuggest` silently. Prefill that host’s six roles from that row’s `modelSuggest` when present; if `modelSuggest` is missing for a role, ask for that role in the follow-up for that host only.

---

## Setup permission questions

First run and later run use the same questions.

### Changelog question

`agents.reportChange` (boolean): whether agents write change entries to project-root `CHANGELOG.md`. One yes / no question. State the proposal and why: **yes** when project-root `CHANGELOG.md` exists, **no** when it does not. Check that file in this project; do not take it from another directory. The user answers; never write the proposal without an answer. Yes → `true`. No → `false`: agents write no change entries (the project may still keep a changelog by hand).

### Git operations question

`agents.git`: which git operations seh runs on its own. One question with this table, answered in one reply:

| Op | seh does automatically | Needs | When off |
|----|------------------------|-------|----------|
| `worktree` | creates the task branch and worktree | — | work happens in the launch checkout, sequentially |
| `commit` | commits accepted changes | `worktree` | changes stay uncommitted |
| `push` | pushes the task branch | `commit` | the commit stays local |
| `pr` | opens the pull request (and merges it where auto-merge applies) | `push` | the pushed branch has no PR |

Explain in the question:

- Chain: `pr` ⇒ `push` ⇒ `commit` ⇒ `worktree`. An operation runs only with every one before it.
- Off means **not automatically**: seh still runs that operation when the user explicitly asks for it.
- `$_shipit` needs all four on.
- Reply with the operations to turn on, for example `all`, `none`, or `worktree, commit`.

Nothing is preselected. An empty or unclear reply: ask once more for the unclear part only.

A reply that breaks the chain (for example `worktree, push`): in the same turn, state the corrected set with the missing earlier operations added (`worktree, commit, push`) and ask the user to confirm it or to reply with another set. Do not write a set that breaks the chain.

Write all four booleans: `agents.git` = `{ "worktree", "commit", "push", "pr" }`.

---

## Local overrides

`harness.config.local.json` holds the user’s own settings; the keys it may set, the merge and the workspace placement are in `.seh/references/harness.config.md` → **Local override**. Read effective values with `.seh/scripts/config get <key>` and their file with `config where <key>`.

- **First run:** never create or change a local file. Every answer goes into `harness.config.json`.
- **Later run** (a fresh clone with a committed config is one): every time you are about to write one of those keys (a change the user asked for, or a missing key you asked about), ask one question per key: **project** (`harness.config.json`, shared with the team) or **local** (only this user, not in git). Show the current effective value and its file. For `agents.roles.<role>.model`, `agents.brainstorm.model` and `agents.git` put **local (Recommended)** first. Format migrations and completing the project’s own role maps (**Role model maps**) are project writes and are not asked.
- **Local:** write only that key into `harness.config.local.json`, creating the file at that moment; keep its other keys; leave `harness.config.json` unchanged. First make sure the project `.gitignore` has the line `harness.config.local.json`.
- **Project,** while the local file also sets the key: say the local value still wins here and ask whether to remove it from the local file.
- Role maps are complete or missing on the **effective** value. Never copy local values into `harness.config.json`.

In a workspace with a separate seh repo, which file a value goes to is decided by **Workspace** → **Separate seh repo** → **Config files** and **Changing a value**, not by the project / local choice above.

### Agent files in git

The live agent files carry this user’s role models; `seh install` lists them in `.gitignore`. On every run in a git repository, after generation, check with `git ls-files -- <the six agent files of every row>`. When some are tracked, ask once whether to remove them from the index (`git rm --cached`; the files stay on disk, the user commits the removal; every developer then generates them with this skill). On no: say that a different local model will show in `git status`.

---

## First run

`harness.config.json` is missing.

### 1. Read the repo

Read the tree (README, manifests, existing docs, default-branch clues, `AGENTS.md` / `CLAUDE.md` / host dirs from `hosts.json`). State inferred choices so the user can object. Do not silently take `main`, `master`, or the current checkout as the base branch.

### 2. Project PRD

Detect only. Look for an existing product requirements document (typical `docs/prd.md`, or a path the repo already treats as the PRD).

- If one exists: **use it. Do not rewrite it.** Put that path in `agents.docs`.
- If none exists: ask nothing now. Plan `docs/prd.md` for step 7 (**Project PRD (create)**). The product questions and the `TBD` rules live in `$_scopeit` and `.seh/references/prd-template.md`.

Config stores a one-line `product` plus doc paths, **not** the PRD body.

### 3. Questions (one at a time)

Do not write `harness.config.json` or generate live files until these are confirmed.

**Harnesses (first question, before any model question).** Ask **Harness selection** (below); the answer is written to `agents.harnesses`. Only then:

**Roles.** Only architect, designer, critic, implementer, consultant, reviewer. No other roles. No brainstorm-facilitator model question. For each **selected** host (`agents.harnesses`, `.seh/references/hosts.json` table order), use **per-host confirm** from **Role model maps** (including **Question wording** and **Reply mapping**): prefill each role from that row’s `modelSuggest.<role>` when present; one question per selected host with the six-role table and optional overrides. An unselected row gets its map from `modelSuggest` with no question. Write `agents.roles.<role>.model` as a map keyed by host `id` for every row in `hosts.json`. Each value must be a non-empty string. Do not translate one host’s model id into another’s.

**`agents.contentLanguage`.** Language of files and tracker text. Ask once. Suggest the conversation language.

**`agents.baseBranch`.** The git branch `.seh/scripts/` cut task branches from, open PRs against, merge into a task branch on an auto-merge conflict, and return to after the PR is opened. Ask once. Suggested default is `dev`. If the repo already names a default branch, state that inference so the user can object. **Detect git first.** Git counts as connected only when both hold: `git rev-parse --is-inside-work-tree` succeeds and `git remote get-url origin` succeeds. Not connected: do not ask; leave `agents.baseBranch` empty, say what is missing (no repo, or no `origin`) and that adding it and running `$_setit` again enables git. Never accept a branch name the user types while git is not detected. Connected: ask as above; the user may answer “no git” (or decline to name a branch), which leaves it empty. Empty is the only switch for git-disabled mode (git disabled: no worktrees, branches, commits, PRs; tasks run sequentially); the scripts do not guess a base. Do not write this value into generated agent markdown.

**Git operations.** Right after the base branch, only when git is connected and `agents.baseBranch` is set: ask the **Git operations question**. Otherwise do not ask.

**Changelog.** Ask the **Changelog question** once.

**Project rule (optional).** One question, after models, content language, base branch, git operations, and changelog. Say what it is: a standing instruction for the agents on this project, beyond the generated framework packs — for example “never edit the legacy billing module”, “PRs always target `develop`”, “tests only through pytest”. Store it on the roles (`rules`; reviewer `checklist` when it is a review constraint). **Skip is the default:** empty is fine. Do not ask for a list or a second rule. If the user already stated such a rule earlier in this conversation, record it and do not ask again.

**Packs.** After detection (below), state which packs you will generate. Honour `packsIgnored` if the user names packs to skip.

Start the live config from `.seh/references/harness.config.json`. Fill answers, including `agents.reportChange` and, when asked, `agents.git`. When `agents.baseBranch` is empty, remove `agents.git` from the live config: it was not asked, and a later connect asks it. Remove the `agents.lessons` block from the live config and do not ask about lessons: a missing key means enabled, and only a later run changes it, when the user asks. Leave `agents.statuses` at the skeleton defaults unless the user confirmed other strings. Leave `jiraOffer` `null` until the tracker offer. Omit `agents.tracker`. Leave `agents.gates.always` empty and ask nothing about gates. Set `seh.generatedFrom` to the trimmed contents of `.seh/VERSION`. Do not put credentials in config.

### 4. Generate from `.seh/`

Then write `harness.config.json` and generate live files (see **Generation**).

### 5. `AGENTS.md` / `CLAUDE.md`

After writing config and generating files, **always** inspect project-root `AGENTS.md` and `CLAUDE.md`. Every combination is in scope: neither, only `AGENTS.md`, only `CLAUDE.md`, or both. Do not skip a file that exists.

The seh source is `.seh/references/AGENTS.md`.

Treat a symlink as the target’s body, read once. If `CLAUDE.md` already links to `AGENTS.md` (or the reverse), that is one existing document, not two. If a named path exists but the symlink is broken, treat that path as missing and use the other file if it exists.

Build the **proposed** `AGENTS.md` in this order; **do not write yet**. When a host row has `rulesIndex` `agents-md` and its `rulesDir` holds `seh-*`, `lesson-*` or `mirror-*` rule files, append the seh-managed rules section from **Rule packs** to the proposed body:

| What exists at project root | Merge input (then always merge with the seh template) |
|-----------------------------|--------------------------------------------------------|
| Neither | seh template only |
| Only `AGENTS.md` | that file, then the seh template |
| Only `CLAUDE.md` | that file, then the seh template |
| Both (two regular files) | merge `AGENTS.md` with `CLAUDE.md` first (keep project-specific instructions, drop duplicated paragraphs), then merge that with the seh template |
| Both, already the same via symlink | the single target body, then the seh template |

Do not replace an existing project file with a raw copy of the template. Show the user the **full** proposed markdown and wait for acceptance. Required on first run in every row, including “neither”. If they reject it, take their edits (one question) and show the body again until they accept.

After acceptance, the **result is always** a regular project-root `AGENTS.md` with the accepted body — even when the project originally had only `CLAUDE.md`.

Then `CLAUDE.md` when the project **originally** had a `.claude/` directory **and/or** a `CLAUDE.md`. If neither was there, do not create `CLAUDE.md`.

| Originally | After the write |
|------------|-----------------|
| No `.claude/`, no `CLAUDE.md` | `AGENTS.md` only |
| No `.claude/`, `CLAUDE.md` existed | `AGENTS.md` plus `CLAUDE.md` |
| `.claude/` present, no `CLAUDE.md` | `AGENTS.md` plus `CLAUDE.md` |
| `.claude/` present, `CLAUDE.md` existed | `AGENTS.md` plus `CLAUDE.md` |

When `CLAUDE.md` is required: prefer a relative file symlink `CLAUDE.md` → `AGENTS.md`. If it is already that symlink, leave it. If it was a regular file, replace it with the symlink (content is already in `AGENTS.md`). Detect the host OS and create the link the way that OS expects (Unix: `ln -s AGENTS.md CLAUDE.md`; Windows: a file symlink such as `mklink CLAUDE.md AGENTS.md` — not a directory junction). **Having `CLAUDE.md` when it is required matters more than the link.** If the symlink cannot be created for any reason, write `CLAUDE.md` as an **independent regular file** with the same accepted body as `AGENTS.md`. Tell the user they are two files because the link failed. Do not stop setup. Do not omit `CLAUDE.md` when `.claude/` was present or when `CLAUDE.md` already existed.

### 6. Tracker offer

After writing config and generating files (and after the agents-file step), offer an external tracker **once**. See **Tracker**. Decline → set `jiraOffer` to `declined`. Do not commit.

### 7. Project PRD (create)

Only when step 2 found no PRD. Read `.seh/skills/scopeit/SKILL.md` and run its **Create** mode in this session. Do not rely on the host seeing the new skill. The config is already written in step 4, so its guard passes. After it returns, change only `agents.docs` (add `docs/prd.md`) and `product` (one line from the accepted purpose; purpose `TBD` → leave `product` empty). `$_scopeit` always leaves the file, also with only `TBD` sections. It asks the one `$_planit` question itself; do not ask it again.

---

## Later run

`harness.config.json` is present.

**Empty `seh.generatedFrom`** (a project returned by `$_moveit`, or an interrupted setup), outside a workspace: after the `.seh/VERSION` check below, run **Generation** completely and set `seh.generatedFrom` and `seh.generatedPrefix`; no rename message. Run **First run** step 5 only when `AGENTS.md` is missing. With `agents.tracker`, run its `meta` once and check the mappings against it (`BLOCKED:` → show the line and go on). Then continue with the rest of this section. Ask nothing the config already answers; an absent optional key keeps its default.

If `.seh/VERSION` is missing:

```text
BLOCKED: seh install has not been run here — run seh install (npx se-harness install or npx github:meehow-halas/se-harness install), then $_setit again
```

If any role `model` is still a string, a map is missing a `hosts.json` `id`, or `agents.roles.designer` is missing, finish **Role model maps** first (a missing `designer` role uses **Missing role**). Do not regenerate live agents until every role has a complete map.

If `.seh/VERSION` (trimmed) does not equal a non-empty `seh.generatedFrom`: regenerate live agents, work skills, host commands, agent commands, and rule packs from `.seh/` (same copy rules as first run), set `seh.generatedFrom` to `.seh/VERSION`, and tell the user the installed package templates changed and that the diff of `.seh/` and the generated files goes into one PR. That message must name the work-skill renames: `/seh-feature` and `/seh-shipit` are now `$_runit`; `/seh-setup` and `/_setit-se` are `$_setit`, `/seh-planit` is `$_planit`, `/seh-doit` is `$_doit`, `/seh-checkit` is `$_checkit`, `/seh-brainstorm` is `$_grillit`; leftover live `seh-*` skill directories were removed from every `skillsDir`. Do not rewrite `AGENTS.md` or `CLAUDE.md`; mention they may still contain the old name. Then continue below.

**Missing generated files (repair).** VERSION and prefix may be equal while a host tree is still incomplete, for example after a package added a host row or `commandsDir` without a version change, or after someone deleted a file. Check every row in `.seh/references/hosts.json`:

- the six agents in its `agentsDir`, each in this host's format from **Live agents** (for example an OpenCode copy that still has `name:` or `tools:`, or lacks `mode: subagent`, counts as missing);
- `<skillsDir>/<prefix><name>/SKILL.md` for every work-skill template present in `.seh/skills/`, with `disable-model-invocation: true` where **Work skills** requires it for this host (never on `learnthelesson`);
- on a `codex-toml` row, the six `<role>.toml` files instead of `.md`, and `agents/openai.yaml` for every work skill except `learnthelesson` when `skillHide` is `openai-yaml`;
- on an `omp-md` row, the six `<role>.md` files in the `omp-md` shape from **Live agents** (a copy with a `tools:` line that is not OMP names counts as missing);
- on a row with `skillDedupe` `omp-settings`, the `.omp/settings.json` alias list from **Work skills** (a missing alias counts as missing);
- when `commandsDir` is set, `<commandsDir>/<prefix><name>.md` for those same skills, matching what the current `.seh/references/host-command.md` renders (a command without the `Host:` line counts as missing);
- on a row with `agentCommands` `true`, the six `<commandsDir>/<role>.md` files from **Agent commands** (an absent one counts as missing; a user's own file under that name does not).

If any of these is missing, regenerate live agents, work skills, host commands, and agent commands for **every** row, with the same copy rules as first run. Tell the user in one line which paths were missing. Do not show the rename message and do not regenerate rule packs for this reason. Then run **Lesson rules** (see **Generation**); when it changes the `agents-md` section, use the acceptance step of **Rule packs**. Then continue below.

**Local agents out of date (later run).** When `.seh/VERSION` equals `seh.generatedFrom` but `.seh/local/agents-version` is missing or differs from `.seh/VERSION` (a pull brought a newer `.seh/`), regenerate only the live agents (same copy rules as first run) and write the marker. This is the one exception to “do not regenerate generated files as a silent first-run repeat” above: it regenerates the live agents only, silently, and tells the user in one sentence that the local agents were refreshed. Change no committed file (`.seh/`, `harness.config.json`, work skills, rule packs, host commands, agent commands). Ask nothing.

**Status migration (once, on a later run).** If `agents.statuses` has the key `code review` and no `implemented` key, the flow changed. Rename it to `implemented` (key and value) in config and tell the user. Do not edit spec files. List every spec under `docs/features/` (or the mapped tracker) whose `status:` is `code review`, and tell the user to set it to `implemented`, or to `in review` if a review is running. `in review` stays valid.

**Tracker write migration (once, on a later run).** If `agents.tracker` exists and has no `write` key, the config predates 2.0. `readOnly: true` → all five actions (`create`, `spec`, `prompt`, `log`, `status`) `false`. `readOnly: false` or no `readOnly` → all five `true`. Write `agents.tracker.write`, delete `readOnly`, and show the user the resulting table. Do not ask which actions to enable here. An action turned on this way that still lacks a mapping asks for it as in **Tracker** → **Mappings**. A config that has a `write` key is already migrated: do not run this again; delete a leftover `readOnly` and keep `write`.

**Test command migration (once, on a later run).** A config with the key `agents.testCommand` predates task gates: each task now names its own checks, and scripts ignore the key. Remove it. `false`, empty or `null`: remove it without a question; when the key is missing, do nothing. A command: show it and ask one question: remove it (recommended), or keep it as a standing gate. Say that a standing gate runs in every task and is stopped at the time limit (`agents.gates.timeLimit`, default 180 s). Keep it → append `{ "kind": "command", "text": "<what the command checks>", "command": "<the old string>" }` to `agents.gates.always` of the same file, then remove the key. Write nothing before the answer. A single project: `harness.config.json`. A workspace: once per project, naming it, in that project's `harness.config.json`. A separate seh repo: once per project, in its `harness.config.project.json` (an **Old full config**: see there).

**Unanswered tracker actions (later run).** `agents.tracker.write` is `null`: an earlier **Add** stopped before the actions question. Do not migrate and do not fill it in. Finish the **Add**: **Token step** if `meta` is not `OK` yet, then the **Tracker actions question** and **Mappings**.

**Missing keys (once each, on a later run).**

- `agents.reportChange` missing → ask the **Changelog question** and write the answer. Until answered it counts as `true`.
- `agents.baseBranch` set, git connected (see **`agents.baseBranch`** under **First run**), and `agents.git` missing → ask the **Git operations question** and write the answer. Until answered all four count as `true`.
- `agents.lessons.enabled` missing → do not ask and do not write it. It means `true`.

Then **one change at a time**. Show current and new value, wait for confirmation, then write. Do not overwrite keys the user did not confirm.

| Change | Effect |
|--------|--------|
| Role `model` cell `(role, host)` | Ask project or local (**Local overrides**). Rewrite that live agent’s **frontmatter** `model:` only, with the effective value, in **that** host’s `agentsDir`. If the user names a role without a host, ask which host. Do not regenerate the body. Do not rewrite other hosts. |
| `packsIgnored` or detected frameworks | Regenerate rule packs. |
| `agents.baseBranch` | `harness.config.json` only. **Connect** (empty → branch): only when git is detected (repo + `origin`); otherwise refuse and say what is missing. **Disconnect** (branch → empty): always allowed, including when git is no longer detected; confirm that worktrees, commits and PRs stop and runs become sequential. If the value is set but git is no longer detected, say so and offer to disconnect. After a connect, if `agents.git` is missing, ask the **Git operations question** next. Disconnect keeps `agents.git`; it is ignored while git is disabled. When the value is empty and git is detected, offer to connect only if the user names git or the base branch; do not nag on other runs. Existing task branches and worktrees are left alone either way. |
| `agents.gates.always` | Show the current list. Add, change or remove one standing gate: `kind` (`command`, `source`, `human`), `text` (of a `source` gate it must link the source: a URL or a file path), the `command` of a `command` gate, `when` (`ui`, `bug`, or absent for every task); shape in `.seh/references/harness.config.md`. Say that a standing gate runs in every task it applies to and a command is stopped at the time limit. Team key, no local override. Config only. |
| `agents.gates.timeLimit` | Positive number of seconds; missing = 180. Ask project or local. Config only. |
| `agents.reportChange` | **Changelog question**, showing the current value. Config only. |
| `agents.git` | Only when git is connected and `agents.baseBranch` is set: **Git operations question**, showing the current effective set. Ask project or local. Config only. |
| Tracker write actions (`agents.tracker.write`) | See **Tracker** → **Change**. Config only. |
| `agents.lessons.enabled` | Only when the user asks to turn lessons on or off; never offer it. Show the current value (missing = `true`) and the new one, ask project or local, write after confirmation. Config only: regenerate nothing and leave lesson files in place. `false` stops proactive offers and recording; existing lessons stay loaded, listing and removal still work. |
| `agents.commitTrailer`, `agents.tracker.user` | Ask project or local. Config only. |
| Statuses, tracker maps, `fetchFields`, content language, product line | Config only. Do **not** regenerate agent bodies. |

- Do not touch `agents.brainstorm` (that is `$_grillit`).
- Do not create or rewrite the project PRD. `$_scopeit` changes it.
- Do not remake or re-merge `AGENTS.md`.
- Do not commit.

If `.claude/` is present and `CLAUDE.md` is still missing: create the symlink the same way as on first run; if the link fails, write `CLAUDE.md` as an independent file with the current `AGENTS.md` body. If `CLAUDE.md` already exists as a regular file on a later run, do not overwrite it and do not re-run the first-run merge.

If the user names another config key (model, base branch, …), do that key first, then the tracker offer only when there is still no tracker and the offer was not declined — unless they explicitly asked to add/change/remove the external tracker (Jira or Azure DevOps), in which case do the tracker path even after a decline.

---

## Tracker (Jira or Azure DevOps)

First-run offer and every later run. Exactly one external tracker per project: `agents.tracker.kind` is `jira` or `ado`, never both. Do not invent a `seh` CLI. Call `.seh/scripts/jira meta` or `.seh/scripts/ado meta` (REST; not MCP, not `az devops`/`az boards`, not raw `curl`) and write config. Switching does **not** migrate old tasks. Token never in chat or git.

**Offer / choice.** One question. List only modes in scope, in this order, recommended first:

1. **Azure DevOps (Recommended for Azure Boards teams)** — WIT REST via `.seh/scripts/ado`, PAT in `harness.credentials.local.json` (`adoPat`), task key = numeric work item id.
2. **Jira** — Jira Cloud REST via `.seh/scripts/jira`, `jiraToken`.
3. **Files** — no external tracker (default). Choosing files on the first run = decline.

Do not offer Jira and ADO together after one is chosen. If a tracker is already connected and the user asks for the other kind, treat it as **Remove** then **Add** (confirm; no migration).

Credentials live in the project-local ignored file `harness.credentials.local.json` (`seh install` already ignores that filename). Never paste a token or PAT in chat. Never write a real token into `harness.config.json`. Keys: Jira `{"jiraToken":"…"}`, ADO `{"adoPat":"…"}`. Only the active kind's key is required; on connect, create the file with the active kind's key set to `""` only when it is missing; if it exists, keep other keys of that kind and do not overwrite an existing token. When switching kind, drop the old kind's key from the file (and `agents.tracker`) as part of Remove.

**Jira `user`.** It is the person’s own login. On a later run, after asking it, ask project or local (**Local overrides**). Local: the other connection keys, `kind` included, still go into `harness.config.json`.

**Token step (Add and token rotation on Change).** After the connection keys are in `agents.tracker` (Jira: `url`, `user`, `projectKey`; ADO: `organizationUrl`, `project`; write to `harness.config.json` as needed so `meta` can run):

1. If `harness.credentials.local.json` is missing at the project root, create it with the empty key for the active kind (`{"jiraToken":""}` or `{"adoPat":""}`) only. If it exists, do not overwrite an existing token — show the path and ask the user to set or update the key locally.
2. Tell the user to paste the token / PAT in that file (never in chat). One question: confirm when it is in the file.
3. Run `.seh/scripts/jira meta` or `.seh/scripts/ado meta`. On `OK`, briefly confirm the connection and continue. On `BLOCKED:`, show the full `BLOCKED:` line, explain what to fix (token/PAT, URL, user, project, or access), and loop: user fixes token, `organizationUrl`, or `project` (or Jira url/user/key) → confirm again → `meta` until `OK` or they stop.
4. Then fetch mapping data from the successful `meta` output (states/statuses, types, fields). On **Add**, continue with the **Tracker actions question**, then **Mappings**.

**Tracker actions question (Add, right after `meta` `OK`).** One question with all five actions, answered in one reply. Show reading as always on.

| Action | ON: seh does it automatically | OFF: where it is kept |
|--------|-------------------------------|-----------------------|
| read (always on) | reads items | — |
| `create` | creates and links items | files basename; binding by hand is allowed |
| `spec` | writes the spec to the item | `docs/features/<basename>.feature.md` |
| `prompt` | writes the prompt to the item | `docs/prompt/<basename>.prompt.md` |
| `log` | writes the log and comments to the item | `docs/feature-log/<basename>.log.md` |
| `status` | moves the item's status | `status:` in local spec frontmatter |

Explain in the question: off means **not automatically** — seh still does it when the user explicitly asks for it. Reply with the actions to turn on, for example `all`, `none`, or `spec, status`.

Nothing is preselected: no recommendation, and an empty or unclear reply is not an answer (ask once more for the unclear part only). Write all five booleans to `agents.tracker.write`.

These switches are applied by seh, not by the token. Never tell the user to remove tracker permissions or use a different token.

**Mappings.** Only for enabled actions, one question per group, using the real lists from `meta`. Never one question per action or per status key.

1. `status` ON → one question: a numbered list of the tracker's statuses / states; the user maps all of `todo`, `inProgress`, `codeReview`, `inReview`, `done` in one reply (a number each, or skip = `null`). ADO: the `status.N` lines of `ado meta` are the union over all work item types, so warn that a state missing on a given type makes `ado transition` `BLOCKED:` for that type.
2. Any of `spec`, `prompt`, `log` ON → one question mapping `fields.<action>` for each enabled one. Jira: a custom field, `description`, or `comment`. ADO: a field `referenceName`, `description`, `comment`, or `history`.
3. `create` ON → one question: `feature` and `bug` types (`issueTypes` on Jira; `workItemTypes` on ADO, exact names from the `issueType.N` lines of `ado meta`, which does not need them set first).
4. On **Add** always → one question: `blocker` (a numbered list of statuses, or `null` = no tracker-key dependencies) and `fetchFields` (field names or refs; may be empty).

Maps of disabled actions stay at their skeleton values; seh does not use them. A reply that leaves part of a group unclear: one follow-up for that part only.

| Intent | What happens |
|--------|----------------|
| **Add — Jira** (no tracker yet, user chooses Jira) | Ask URL, user, project key (one question at a time). Start `agents.tracker` from `.seh/references/harness.tracker.json` (`kind: "jira"`) with those keys; its `write` stays `null` until the actions question is answered. Then **Token step** (`jiraToken`), **Tracker actions question**, **Mappings**. Agents must not pick a Jira status that is not in this map. Do not compose `curl`. |
| **Add — Azure DevOps** (no tracker yet, user chooses ADO) | Ask `organizationUrl` (e.g. `https://dev.azure.com/{org}`, no trailing slash), then `project` (name or GUID), one question at a time; no PAT in chat. Start `agents.tracker` from `.seh/references/harness.tracker.ado.json` (`kind: "ado"`) with those keys; its `write` stays `null` until the actions question is answered. Then **Token step** (`adoPat`, initially `""`), **Tracker actions question**, **Mappings**. Agents must not pick a state that is not in this map. Do not use `az devops`, `az boards`, MCP, or raw `curl`. |
| **Change** (tracker already there) | One question: change integration or remove it. Change = the **Mappings** questions for the fields they named, or **toggle actions**: show the five actions with their current ON / OFF and the off-means-not-automatically line, and take one reply (the set to turn on, or changes such as `+log -create`). Write `agents.tracker.write`. A newly enabled action asks only for its maps still at skeleton values (status `null`, type or field `""`), grouped as in **Mappings**; skip maps that already hold values. Ask `blocker` only if it is missing. Disabling an action leaves its maps in config. The toggle copies no files or tickets. If they rotate the token / PAT, change `organizationUrl` / `project` / Jira connection keys, or you need fresh metadata, run **Token step** and `meta` once for the active kind; do not re-run `meta` for every small mapping edit. |
| **Remove** | Confirm, drop `agents.tracker` from config, delete or clear the active kind's key (`jiraToken` or `adoPat`) in `harness.credentials.local.json`. Project is files-only again. `jiraOffer` does not block a later **Add**. |

`null` on a tracker status means that step does not transition. Never invent a status name.

After a tracker change, write the mapping into `harness.config.json`. Do not regenerate agent markdown for `fetchFields` or the task key pattern.

Decline on first run (files chosen): `jiraOffer: "declined"` — it means “declined an external tracker on first ask” (Jira or ADO). Do not ask again until a later run **Add** (explicit, or the later-run offer rule above).

---

## Generation

Sources are always `.seh/`. Live agent bodies must **not** interpolate `agents.baseBranch`, status strings, tracker maps, `fetchFields`, content language, or the product line. Those are read from `harness.config.json` at run time.

Loop **every** object in `.seh/references/hosts.json` `hosts`. Drive paths and formats from the row (`skillsDir`, `agentsDir`, `rulesDir`, `rulesExt`, `agentFormat`, `skillHide`, `rulesIndex`). Do not hardcode a single host directory. Do not skip a row.

### Live agents

Copy `.seh/agents/` files into **each** `agentsDir`. **Copies, not symlinks.** After every agent generation (first run, a version change, a role model change, the local-agents refresh above), write the trimmed `.seh/VERSION` to `.seh/local/agents-version` (create `.seh/local/` if missing). That file is per clone and git-ignored; the orchestration guard reads it.

| Source | Live file | Role key |
|--------|-----------|----------|
| `.seh/agents/architect.md` | `<agentsDir>/architect.md` | `architect` |
| `.seh/agents/designer.md` | `<agentsDir>/designer.md` | `designer` |
| `.seh/agents/critic.md` | `<agentsDir>/critic.md` | `critic` |
| `.seh/agents/implementer.md` | `<agentsDir>/implementer.md` | `implementer` |
| `.seh/agents/consultant.md` | `<agentsDir>/consultant.md` | `consultant` |
| `.seh/agents/reviewer.md` | `<agentsDir>/reviewer.md` | `reviewer` |

Set frontmatter `model:` from the effective `agents.roles.<key>.model[<host.id>]` (`.seh/scripts/config get agents.roles.<key>.model.<host.id>`; every `model` named in this section is that value). If that entry is missing or empty, stop with `BLOCKED: role model missing for host <id> — run $_setit`. Do not copy another host’s model. Leave `name`, `description`, and `tools` as in the template, except on OpenCode (below). Claude Code and Cursor keep `tools:`.

When the host `id` is `cursor` and the role is `consultant` or `critic`, also set `readonly: true`. Do not set `readonly` on architect, designer, implementer, or reviewer.

When the host `id` is `opencode`, remove the `name:` and `tools:` lines from each of the six copies and set `mode: subagent`. OpenCode takes the agent name from the file name. It skips an agent file whose `tools:` is a comma list ("agent file skipped"), so the copy must not carry it. Keep `description` and `model`. When the host `id` is `opencode` and the role is `consultant` or `critic`, also set:

```yaml
permissions:
  - action: edit
    resource: "*"
    effect: deny
```

Do not set those `permissions` on architect, designer, implementer, or reviewer.

**`agentFormat` `codex-toml`** (today Codex). Do not copy the markdown. For each of the six roles run, from the project root:

```text
node .seh/references/codex-adapters.cjs agent .seh/agents/<role>.md [--model <value>] [--read-only]
```

and write its stdout to `<agentsDir>/<role>.toml` (`.codex/agents/`). Pass `--model` only when `agents.roles.<role>.model[<host.id>]` is a non-empty string; otherwise omit it and the file has no `model`. Pass `--read-only` for `consultant` and `critic` (a read-only sentence is prepended to the instructions). A Codex subagent inherits the parent sandbox, so the file cannot enforce read-only: tell the user once that Consultant and Critic read-only is instruction text only. Do not set `model_reasoning_effort` or any other field. The helper prints `BLOCKED:` and exits non-zero on a template it cannot convert: relay that line and stop. A row with `agentFormat` `codex-toml` never gets the `.md` copy, Cursor `readonly`, or the OpenCode edits above. Remove a stale `<agentsDir>/<role>.md` that seh wrote earlier only if it is one of the six role names.

**`agentFormat` `omp-md`** (today OMP). Do not copy the markdown. For each of the six roles run, from the project root:

```text
node .seh/references/omp-adapters.cjs agent .seh/agents/<role>.md --model <value>
```

and write its stdout to `<agentsDir>/<role>.md` (`.omp/agents/`). `<value>` is `agents.roles.<role>.model[<host.id>]`, which must be a non-empty string (the helper prints `BLOCKED:` and exits non-zero without it: relay that line and stop). The helper maps the template tools to OMP names (`Read` → `read`, `Glob` → `glob`, `Grep` → `grep`, `Bash` → `bash`, `Write` → `write`, `Edit` → `edit`, `WebSearch` → `web_search`, `WebFetch` → `read`); an unknown tool name is `BLOCKED:` too. OMP has no read-only field: Consultant and Critic are read-only by the absence of `edit` and `write` plus instruction text, and the PRD does not promise more. The seh `reviewer` agent overrides OMP's bundled `reviewer` in this repo (accepted). A row with `agentFormat` `omp-md` never gets the Cursor `readonly`, the OpenCode edits, or the Codex TOML above. On a confirmed role `model` cell change, regenerate that one file with the helper and the new value.

Do not add a seventh agent. Do not copy brainstorm templates from `.seh/brainstorm/` into any `agentsDir`.

On VERSION mismatch regeneration: replace those six live files in **every** `agentsDir` from `.seh/agents/` and re-apply `model:` from `agents.roles.<key>.model[<host.id>]` (and Cursor `readonly` on consultant and critic, OpenCode without `name` / `tools` plus `mode: subagent` and consultant and critic `permissions`) from **current** config.

On a confirmed role `model` cell change only: rewrite that one file’s `model:` line in **that** host’s `agentsDir`. On a `codex-toml` row, regenerate that one role’s `.toml` with the helper instead (set to `""` = file without `model`).

### Work skills

Install writes **only** `$_setit` live (already in every `skillsDir`). This skill generates the rest.

Read the prefix from `.seh/PREFIX` (first line, may be empty). Copy these directories from `.seh/skills/` to **each** `skillsDir`, if they exist in `.seh/skills/`. The live directory is `<prefix><name>`, and its `SKILL.md` frontmatter `name:` is rewritten to the bare `<prefix><name>` (for example `_doit`). No leading `/` in `name:`: the host adds the slash, so `/` in it gives `//_doit`:

- `planit`
- `designit`
- `doit`
- `checkit`
- `runit`
- `shipit`
- `scopeit`
- `grillit` (when present)
- `learnthelesson`
- `testit`
- `startit`
- `moveit`

Do **not** overwrite the install-owned `$_setit` skill from this copy step. If a listed template is missing, still copy the others; the copied stub (when present) stops with `BLOCKED:` until a later package fills the body.

Cleanup in **each** `skillsDir`: delete a leftover `seh-feature` directory and the pre-prefix names `seh-setup`, `seh-planit`, `seh-doit`, `seh-checkit`, `seh-shipit`, `seh-brainstorm`. If `seh.generatedPrefix` in `harness.config.json` is set and differs from `.seh/PREFIX`, also delete the live directories made with that old prefix (only `setit`, `setit-se`, `planit`, `designit`, `doit`, `checkit`, `runit`, `shipit`, `scopeit`, `grillit`, `learnthelesson`, `testit`, `startit`, `moveit` with that prefix). Never delete a directory whose name is not on these lists. Do not leave aliases. After generating, set `seh.generatedPrefix` to the `.seh/PREFIX` value (empty string allowed). A prefix change alone (VERSION equal, `seh.generatedPrefix` different) also triggers this regeneration.

When the row has `skillHide` `frontmatter` (today Cursor, OpenCode, OMP), add frontmatter `disable-model-invocation: true` on each copied work-skill `SKILL.md` (not on `$_setit` and not on `learnthelesson`: it triggers on intent, so it stays model-invocable). The package templates may omit that field.

**`invokePrefix`.** Templates in `.seh/` name what the user types as slash plus prefix plus name. On a row whose `invokePrefix` is set and is not `/` (today Codex: `$`), in every copied work-skill file and every generated agent file for that host, replace each such slash form (names: `setit`, `planit`, `designit`, `doit`, `checkit`, `runit`, `shipit`, `scopeit`, `grillit`, `learnthelesson`, `testit`, `startit`, `moveit`) with `<invokePrefix><prefix><name>`. Do not touch paths such as `.seh/scripts/…`. Rows without `invokePrefix`, or with `/`, get the text as is. In your own messages to the user use the same prefix for this session’s host. The `BLOCKED:` strings printed by `.seh/scripts/` keep `/`: when you relay one on such a host, say it with that host’s prefix.

**`skillHide` `openai-yaml`** (today Codex, which has no frontmatter switch). For each copied work skill write `<skillsDir>/<prefix><name>/agents/openai.yaml` with the stdout of `node .seh/references/codex-adapters.cjs openai-yaml` (`policy.allow_implicit_invocation: false`; `$<prefix><name>` still works). Not for `<prefix>setit` and not for `<prefix>learnthelesson` (it stays model-invocable). Rows without `skillHide` get nothing.

**`skillDedupe` `omp-settings`** (today OMP). OMP also reads `.claude/skills` and `.agents/skills`, so a seh skill there shows up as an alias the model can see. Once the work skills are written, on that row run from the project root:

```text
node .seh/references/omp-adapters.cjs settings .omp/settings.json --prefix <prefix> [--old-prefix <oldprefix>]
```

(`.omp/settings.json` is the parent of the row's `skillsDir` plus `settings.json`.) Pass `--old-prefix` only when `seh.generatedPrefix` in `harness.config.json` is set and differs from `.seh/PREFIX`. Write its stdout to that file. The helper adds `claude/<prefix><name>` and `agents/<prefix><name>` for every seh skill name, each once, keeps every other key and every user entry in order, and removes only the old seh aliases. It creates the file when it is missing. Invalid JSON, or a non-array `skills.ignoredSkills`, makes the helper print `BLOCKED:`; then stop with `BLOCKED: invalid JSON at .omp/settings.json — fix the file, then $_setit again` (or the matching `BLOCKED:` line). Do not edit `.omp/config.yml`. Uninstall does not remove these entries (setup-owned, like the OpenCode `instructions` glob).

**Shared skills directory.** Codex reads `.agents/skills`, which other tools may also use. Write and delete only seh-owned names (the lists in the cleanup above). Never delete or rewrite an entry seh did not write, and never remove the directory itself. Removing a seh skill directory removes its `agents/openai.yaml` with it.

**Host commands.** On a row whose `commandsDir` is a non-empty string (today OpenCode and OMP: a skill there is not a slash command), also write `<commandsDir>/<prefix><name>.md` for each work skill you copied, from `.seh/references/host-command.md`:

- Replace `{{name}}` with the source name (`planit`, `doit`, …), `{{description}}` with the `description:` value of that copied `SKILL.md` (unchanged), and `{{host}}` with that row's `id`. The prefix is already rendered in `.seh/`.
- Write nothing else into the command. The skill holds the procedure.
- Rows with `commandsDir` `null` or missing get no command files.
- Do not write or overwrite `<prefix>setit.md`. Install owns it.
- Cleanup in **each** `commandsDir` follows the skill cleanup above. When `seh.generatedPrefix` differs from `.seh/PREFIX`, delete `<oldprefix><name>.md` for `planit`, `designit`, `doit`, `checkit`, `runit`, `shipit`, `scopeit`, `grillit`, `learnthelesson`, `testit`, `startit`, `moveit`. Never delete another file.

**Agent commands.** On a row with `agentCommands` `true` (today OMP: it has no own way to call an agent by name), also write `<commandsDir>/<role>.md` for each of the six roles (`architect`, `designer`, `critic`, `implementer`, `consultant`, `reviewer`; no prefix in the file name). For each role run from the project root:

```text
node .seh/references/omp-adapters.cjs agent-command .seh/agents/<role>.md --target <commandsDir>/<role>.md
```

When it exits 0, write its stdout to `<commandsDir>/<role>.md`. Never redirect its output straight into that file: the shell would empty it before the helper reads it. On `BLOCKED: … is not a seh agent command` leave the file as it is, tell the user about it, and go on with the next role; any other `BLOCKED:` line: relay it and stop. Write these files on every generation that writes host commands (first run, a version or prefix change, repair). A prefix change does not rename them, so nothing is deleted. After generating, say once that on this host an agent is called with `/<role> <task>`.

### Rule packs

Detect frameworks from the repo. Generate from `.seh/packs/`. Monorepo: pack only on trees that use it (scope that pack’s `paths:` globs to those trees). Honour `packsIgnored` (skip those pack directory names).

| Pack id (`.seh/packs/<id>/`) | Detect when |
|------------------------------|-------------|
| `javascript` | JS sources or a JS package without TypeScript as the primary language |
| `typescript` | `tsconfig.json`, TypeScript in the manifest, or `.ts` / `.tsx` |
| `react-native` | `react-native` / Expo in the manifest or RN app config |
| `angular` | `angular.json` or `@angular/core` |
| `nextjs` | `next` in the manifest or `next.config.*` |
| `python` | `pyproject.toml`, `requirements.txt`, `Pipfile`, or `.py` |
| `django` | Django manifest / `manage.py` / Django settings |
| `fastapi` | `fastapi` in the Python manifest or imports |
| `csharp` | `*.csproj`, `*.sln` / `*.slnx`, `global.json`, `Directory.Build.props`, or `.cs` sources |
| `aspnetcore` | a `.csproj` with `Sdk="Microsoft.NET.Sdk.Web"` / `Microsoft.NET.Sdk.Razor` / `Microsoft.NET.Sdk.BlazorWebAssembly`, a `FrameworkReference` to `Microsoft.AspNetCore.App`, or a `Microsoft.AspNetCore.*` package reference (also via `Directory.Packages.props`) |
| `efcore` | a `Microsoft.EntityFrameworkCore*` package reference (in a `.csproj` or `Directory.Packages.props`) |
| `mkdocs` | `mkdocs.yml` or `mkdocs.yaml` |
| `docusaurus` | `docusaurus.config.{js,ts,mjs,cjs}` or `@docusaurus/core` in the manifest |
| `docs` | `mkdocs` or `docusaurus` matched (generator-neutral; see **Docs packs**) |
| `ux-a11y` | UI stack detected: `react-native`, `angular`, or `nextjs` matched; React, Vue, or Svelte in the manifest; Django templates (`templates/` with `.html`); or Razor or Blazor in an ASP.NET Core tree (`.razor` or `.cshtml` files). It is generated together with the stack packs and is the only pack scoped to UI files (`**/*.tsx`, `**/*.jsx`, `**/*.vue`, `**/*.svelte`, `**/*.html`, `**/*.razor`, `**/*.cshtml`) |

**UI stack detected** (the condition of the `ux-a11y` row): `react-native`, `angular`, or `nextjs` matched; React, Vue, or Svelte in the manifest; Django templates (`templates/` with `.html`); or Razor or Blazor in an ASP.NET Core tree (`.razor` or `.cshtml` files). State the result so the user can object.

A tree may match more than one pack (e.g. TypeScript + Next.js). State the set so the user can object.

**Docs packs.** `docs` is generated whenever `mkdocs` or `docusaurus` matched, never alone. A docs generator alone is not a UI stack (Docusaurus gets `ux-a11y` through React in the manifest).

Scope: rewrite the `paths:` of `docs`, `mkdocs` and `docusaurus` to the detected docs directory, relative to the repo root (monorepo: under the tree that holds the generator).

- MkDocs: `docs_dir` from `mkdocs.yml` (default `docs`). The `mkdocs` pack keeps the `mkdocs.yml` (or `mkdocs.yaml`) entry.
- Docusaurus: the `path` of the docs plugin or preset in `docusaurus.config.*` (default `docs`), plus the blog directory (`blog`, or the blog `path`) when it exists. Both the `docs` and the `docusaurus` rules get `<blog dir>/**/*.md` and `<blog dir>/**/*.mdx`: the `docs` pack source has no such entries, so add them. Without a blog directory neither has them. The `docusaurus` pack also keeps the `sidebars.*` and config file entries.
- Both generators in one tree: `docs` covers both directories.
- Never widen to `**/*.md`. When the directory cannot be read (dynamic config), use the generator default and say so.

State which docs packs, which directories, and the docs check commands found (`package.json` scripts, `Makefile`, CI workflow, `vale` / `markdownlint` config), so the user can object. When the project has no check command of any kind, say that agents will log `no project checks`.

**seh files inside the docs directory.** When a detected docs directory is also where seh keeps its files (typically `docs/`: `features/`, `prompt/`, `feature-log/`, `designs/`, `tests/`, `brainstorm/`, `lessons/`, `run-reports/`, `prd.md`), the generator would publish them and they can break the docs build. On the first run, and when a later run generates a docs pack for the first time, show the exact config change that excludes them and ask once whether to apply it:

- MkDocs (1.5+): `exclude_docs` in `mkdocs.yml`, gitignore-style, relative to `docs_dir` (`/features/`, `/prd.md`, …). Add lines to an existing block.
- Docusaurus: `exclude` of the docs plugin or preset, relative to its `path` (`features/**`, `prd.md`, …). Setting it replaces the plugin default, so keep the existing entries, or when there are none the defaults `**/_*.{js,jsx,ts,tsx,md,mdx}`, `**/_*/**`, `**/*.test.{js,jsx,ts,tsx}`, `**/__tests__/**`.

Leave out a path the site already publishes on purpose (for example a PRD listed in the navigation) and anything already excluded; when nothing is left, ask nothing. Change the config only after a yes. On no, or a config you cannot edit safely, change nothing and say the files stay in the site. This is not a `harness.config.json` key.

Write live rules under **each** `rulesDir` as `seh-<packId>-<basename><rulesExt>`. Same markdown body. Frontmatter from `rulesExt`:

- `.md`: keep `paths:` (YAML list), rewritten for monorepo trees.
- `.mdc`: `description` (short, from the pack title), `globs` from the same path list (comma-separated if the host wants a string), `alwaysApply: false`. Use this shape on every row whose `rulesExt` is `.mdc` (today Cursor and OMP). A plain `.md` with only `paths:` is not loaded by those hosts.

When the host `id` is `opencode`, after writing that host’s `seh-*` rule files, merge the glob `.opencode/rules/*.md` into **`.opencode/opencode.json`** (not project-root `opencode.json` / `opencode.jsonc`):

- If `.opencode/opencode.json` is missing, create `{ "instructions": [".opencode/rules/*.md"] }`.
- If it exists, parse JSON. Ensure `instructions` is an array and contains `.opencode/rules/*.md` exactly once. Do not remove other instructions or other keys.
- Invalid JSON in that file: stop with `BLOCKED: invalid JSON at .opencode/opencode.json — fix the file, then $_setit again`.
- Do not edit a project-root `opencode.json` or `opencode.jsonc`. OpenCode combines `instructions` from both configs.
- Uninstall does not remove this glob (setup-owned, like the rule files).

**`rulesIndex` `agents-md`** (today Codex reads only `AGENTS.md`, so a rules directory alone is never loaded). After writing that host’s `seh-*` rule files and running **Lesson rules**, keep one seh-managed section in project-root `AGENTS.md`. Build the new text with

```text
node .seh/references/codex-adapters.cjs rules-section AGENTS.md <rulesDir> <every seh-* rule file now in rulesDir>
```

(stdout is the full new `AGENTS.md`; pass every `seh-*` file that is there, also on a run that wrote none, or its entry is lost. The helper itself adds the `lesson-*` and `mirror-*` files of `<rulesDir>`, and with no rule file of any of these kinds it removes the section). Text outside the `<!-- seh:rules:start -->` … `<!-- seh:rules:end -->` markers is never changed; rerun with the same rules changes nothing. Pointers are advisory (Codex does not scope by `paths`). **Show the managed section to the user and wait for acceptance before writing**, the same way as the rest of `AGENTS.md`:

- First run: add it to the proposed `AGENTS.md` of step 5 (rule files are generated before that step), so the user accepts it with the rest.
- Later run: only when the helper’s output differs from the current file, show just the section and write it after acceptance. This is the one exception to “Do not remake or re-merge `AGENTS.md`”. An `AGENTS.md` that does not exist yet is created from the section alone only after the same acceptance. If the helper reports an unbalanced marker, stop with `BLOCKED: unbalanced seh:rules marker in AGENTS.md — fix the file, then $_setit again`.

Codex caps combined `AGENTS.md` size (32 KiB by default); mention it only if the file is near that.

On regenerate: in **each** `rulesDir`, delete existing `seh-*` files this skill wrote, then write the current filtered set. Do not delete rule files that are not `seh-` prefixed. Leave the OpenCode `instructions` glob in place. Never delete or edit `lesson-*` files here. When a regenerate leaves a `rulesIndex` host with no `seh-*`, `lesson-*` or `mirror-*` files, remove its managed section (same acceptance step).

### Lesson rules

Lesson rule files (`lesson-*`) come from `docs/lessons/`, and only `.seh/scripts/lessons-render` writes or removes them. Run it from the project root after writing the `seh-*` rule files (first run and every regenerate) and after a repair, also when lessons are disabled:

```text
.seh/scripts/lessons-render
```

The script can also rewrite the seh-managed section of `AGENTS.md`. Setup writes that section only after acceptance, so note whether `AGENTS.md` exists and what it holds before the run, and when the script changed it, put it back (delete it if it did not exist). Then do the acceptance step of **`rulesIndex` `agents-md`**: its helper lists the lesson files the script just rendered.

`OK` and `UNCHANGED`: continue. `BLOCKED:`: relay the line, do not write lesson files yourself, finish the rest of setup, and tell the user to fix the cause and run `$_learnthelesson` or the script again.

### Codex notice

When the table has a row with `agentFormat` `codex-toml` or a `hooksMatcher`, say once, after generation: Codex loads project hooks only in a trusted project, and the user must review the seh hooks (`SessionStart`, and for the run gate `UserPromptSubmit` and `Stop`) in `/hooks`; until then neither the update check nor the run gate runs. Skills are invoked as `$<prefix><name>` (or `/skills`).

### OMP notice

When the table has a row with `hooksShape` `omp-extension`, say once, after generation: the update check runs at the next `omp` start (the extension `.omp/extensions/seh-check-update.js` shows its notice with `ctx.ui.notify`). Work skills are invoked as `/<prefix><name>`, and also as `/skill:<prefix><name>`. In this repo the seh `reviewer` agent overrides OMP's bundled `reviewer`. Skill aliases from `.claude/skills` and `.agents/skills` are hidden through `.omp/settings.json` (`skills.ignoredSkills`), so the same skill is not listed twice.

---

## Workspace

Reached only from **Entry** → **Workspace check**. The **workspace root** is the current directory, holding `.seh/`, the host files, `seh.workspace.json`, a root `AGENTS.md` / `CLAUDE.md` and the **projects** as subdirectories. The root is never a project: write no `harness.config.json`, task files, PRD, `CHANGELOG.md` or lessons there (the one exception is the shared team config of a separate seh repo). The other sections of this skill apply as written, with the differences below.

Two variants, one per workspace:

- **Files in the projects**: the registry has no `artifacts` key and the root is not a git repository. Each project repository holds its own seh files.
- **Separate seh repo**: the registry has the `artifacts` key and the root is the **seh repo**. It holds every seh file; project repositories hold only code. The layout and git are separate decisions: the root must be its own git repository only when seh commits there (**Git of the seh repo**). **Separate seh repo** below changes the other subsections, and wins where they differ.

Asked to switch a workspace with files in the projects to a separate seh repo: **Switching to a separate seh repo**. The opposite switch of a whole workspace is refused: change nothing and say that projects return one by one with `$_moveit <name>`.

**A project without its own repo** is a registry directory where `git -C <dir> rev-parse --show-toplevel` does not print that directory, in both variants. It is a candidate only when the user names it; never offer it yourself. A named one with its own `.seh/` is treated as **Detection** step 2 treats a repository with one: marked `its seh files must move first`, or left out with the same warning. It must not lie inside a repository other than the root's. Run no other `git -C <dir>` command there, anywhere in this skill or `$_moveit`: git would act on the repository around it, maybe the seh repo. Ask no base branch, git operations or `origin` question for it: write `agents.baseBranch: ""`. Its ignore lines and everything else are those of any project. On a later run, one with a non-empty `agents.baseBranch` has lost its repo or never had one: say that its git scripts are `BLOCKED:` and offer to set `""` or to leave it until the user restores the repository.

**Template variants.** `AGENTS.workspace.md`, `AGENTS.project.md` and `project-pointer.md` in `.seh/references/` hold blocks from `<!-- variant: projects -->` or `<!-- variant: artifacts -->` to `<!-- /variant -->`. Keep the `projects` blocks for files in the projects and the `artifacts` blocks for a separate seh repo. Drop the other blocks and every marker line; text outside the blocks belongs to both.

### Detection

1. For each first-level subdirectory (skip hidden ones), probe on its own: it is a candidate when `git -C <dir> rev-parse --show-toplevel 2>/dev/null` is that directory. Never `cd <dir> && git`. A git submodule of the root is not a candidate: leave out every path that `git config -f .gitmodules --get-regexp '\.path$'` lists in the root (no output or a failure: no submodules).
2. A candidate with its own `.seh/` and a `harness.config.json` stays on the list, marked `its seh files must move first`: it can only join a separate seh repo, and only after **Moving a project's files**. With files in the projects, leave it out and warn: `<dir> has its own seh install — it is not a workspace project`. Without `harness.config.json`, leave it out with that warning and advise `seh uninstall` there, after listing its seh files (**Leftovers**). If no candidate is left and the user named no project directory, say that no workspace can be made here and continue with the single-project flow.
3. One question: show the list as `name → directory` (name = directory name) and offer the workspace. The user may accept, drop entries, rename a project, add a deeper repository or a directory without a repo by its path, or decline. Declined: go back to **Entry** step 3. What is offered depends on the root:
   - **Not a git repository**: the same question asks which variant: files in the projects, or a separate seh repo (this directory gets all seh files and becomes a git repository, unless they are to stay local, and the project repositories get none).
   - **A git repository**: offer only the separate seh repo. Say that this repository then holds seh files only and its own code belongs to no project; when it has code of its own, suggest declining.
4. Check every entry: the name has only letters, digits, `.`, `_`, `-`, starts with a letter or digit and is unique (a directory name that breaks this: ask for a name); the directory is below the root, relative without `..`, unique, the top level of its own git repository or (only when the user names it, **A project without its own repo**) in no repository but the root's, not a submodule of the root (step 1) and has no `.seh/` (a candidate marked in step 2 keeps it until its files have moved). Refuse an entry that breaks a rule, say which, and ask again.
   Separate seh repo chosen: continue with **Separate seh repo** → **Set up** instead of step 5.
5. Write `seh.workspace.json` from `.seh/references/seh.workspace.json`, for example `{ "projects": { "api": "api", "web": "apps/web" } }`. Then run `node .seh/scripts/workspace.cjs projects .`; a failure names the entry: fix it with the user before going on.
6. Continue with **First run**.

### First run

Nothing is generated until every project's config is written.

**Role models, once.** Ask **per-host confirm** (**Role model maps**, selected hosts only) before the first project. The live agent files are shared, so write the same `agents.roles.<role>.model` into **every** project's config. The same holds for `agents.brainstorm.model`: setup does not ask it here, but a value one project has is written into all. Existing configs that disagree on either: show the values, ask once which holds, write it to all. Other `agents.roles.<role>` keys (`rules`, `checklist`) stay per project.

**Projects, one by one**, in registry order. Name the project in every question. For each, with its directory in the place of the project root:

- **First run** steps 1 and 2.
- **First run** step 3 without the role models: content language, base branch (probe with `git -C <dir>`), git operations, change record (check `<dir>/CHANGELOG.md`), project rule, packs. From the second project on, offer the previous project's answer with each question: a clear `same` or yes takes it, anything else is a new answer, an empty or unclear reply is asked again. State what this repo suggests when it differs. Nothing is written for a project without the user's reply.
- Write `<dir>/harness.config.json` from the skeleton, `seh.generatedFrom` = the trimmed root `.seh/VERSION`. No config is shared or inherited.
- Ensure `<dir>/.gitignore` has the line `harness.credentials.local.json` (create the file when missing; change no other line).

A listed project that already has a `harness.config.json`: do not repeat its first run. Keep its values, complete it as in **Later run** (migrations and missing keys), and set `seh.generatedFrom`.

**Root generation, once** (**Root generation** below), after the last config.

**Root `AGENTS.md` / `CLAUDE.md`.** **First run** step 5 on the root files. The proposed `AGENTS.md` also gets `.seh/references/AGENTS.workspace.md`, with `{{projects}}` replaced by one table row per project (`| name | directory |`), and, on a `rulesIndex` `agents-md` row, the seh-managed rules section, whose entries include the pointer rules.

**Then per project**, in order:

1. **First run** step 5 on that project's files, with `.seh/references/AGENTS.project.md` (`{{name}}` replaced) appended to the proposed body and without the seh-managed rules section. Every project gets `CLAUDE.md` → `AGENTS.md` (symlink, else an independent file with the same body), whether or not it had `.claude/` or `CLAUDE.md`.
2. **Tracker offer** (step 6). Config and `harness.credentials.local.json` are the project's, and `meta` runs from the root: `.seh/scripts/jira meta --project <name>` or `.seh/scripts/ado meta --project <name>`. From the second project on, offer the previous tracker kind, connection keys, actions and mappings as defaults; check mappings against this project's `meta`. Never read or copy a token from another project: the user pastes it into this project's file.
3. **Project PRD (create)** (step 7) when that project has none: `$_scopeit` **Create** mode with every path and its config guard in the project directory. Hold its `$_planit` question and ask it once after the last project.

Commit nothing in any repository.

### Root generation

**Generation** into the **root** host trees, with these differences. Run its commands from the root.

- **Live agents, work skills, hooks, host commands and agent commands**: once. Role models come from any project's config (they are equal). An old prefix is every `seh.generatedPrefix` in a project config that differs from `.seh/PREFIX`: clean up each. Afterwards write `seh.generatedFrom` and `seh.generatedPrefix` into **every** project's config.
- **Rule packs**: detect each project on its own and state the set per project. One rule file per pack, for the projects that use it: for each such project put its directory in front of every `paths:` glob of the pack (`**/*.ts` → `apps/web/**/*.ts`; a docs or monorepo tree goes after the project directory; a pack without `paths:` gets `<dir>/**`). A project's `packsIgnored` removes only that project; a pack no project uses gets no file. Under the frontmatter of every `seh-*` pack rule add the line ``Applies only to these projects: `api` (`api/`), `web` (`apps/web/`).`` with the projects of that file: scope is advisory or absent on some hosts. The docs directory exclusion question is asked per project and changes that project's file.
- **Pointer rules**: on every row with `projectPointer` `true`, one file per project, `<rulesDir>/seh-project-<name><rulesExt>`, from `.seh/references/project-pointer.md` with `{{name}}` and `{{dir}}` replaced. Frontmatter by `rulesExt` as for packs (`.mdc`: `description`, `globs`, `alwaysApply: false`). On a `rulesIndex` `agents-md` row pass these files to `rules-section` with the pack rules, so each is an entry in the root `AGENTS.md` section. They are `seh-*` files: a regenerate rewrites them. Do not copy a project's instructions into the rule.
- **Lesson rules**: run `.seh/scripts/lessons-render` in the root, once, after the rules. It renders the lessons of every project. Never run it inside a project.
- `rulesIndex` `agents-md` and OpenCode `instructions` act on the root `AGENTS.md` and `.opencode/opencode.json`.

### Later run

First run `node .seh/scripts/workspace.cjs projects .`. On failure: say what it printed and fix `seh.workspace.json` with the user before anything else.

1. A listed project without `harness.config.json` (added by hand, or setup was interrupted): run the **First run** parts for it (its questions with another project's answers as defaults, role models copied from the existing configs; then its agents files, tracker offer and PRD), then **Root generation**. When no project has a config, run the whole **First run**.
2. Incomplete role `model` maps, or projects that disagree on a role or brainstorm model (merged values): finish or ask which value holds, once, and write it to **every** project. A changed role model rewrites that live agent in the root.
3. If **any** project's `seh.generatedFrom` ≠ the root `.seh/VERSION`, or its `seh.generatedPrefix` ≠ `.seh/PREFIX`: **Root generation** and update **every** project's config. For a version change give the rename message of **Later run** and mention that no `AGENTS.md` was rewritten. With a separate seh repo do not speak of a PR: the user commits the diff in the root, when it is a git repository.
4. **Local agents out of date**, as in **Later run**: `.seh/local/agents-version` in the root is missing or differs from `.seh/VERSION`, and step 3 regenerated nothing. Regenerate only the live agents in the root and write the marker.
5. **Missing generated files (repair)**: check the root host trees, also the pointer rule of every project on every `projectPointer` row.
6. Status migration, test command migration, tracker write migration, unanswered tracker actions and missing keys: per project, naming it.
7. **Interrupted setup.** Setup may have stopped after the configs and before the agents files. Complete only what is missing, with the same acceptance before each write:
   - the root `AGENTS.md` is missing or has no `## Workspace` section: **Root `AGENTS.md` / `CLAUDE.md`** of **First run**;
   - a project's `AGENTS.md` is missing or has no `## seh workspace project` section: the **Then per project** steps of **First run** for that project. Skip the tracker offer when `agents.tracker` exists or `jiraOffer` is `declined`, and the PRD step when it has a PRD.
8. `CLAUDE.md` missing in the root (with `.claude/` present) or in any project: create it as on a later run.

**Local overrides** in a workspace: `harness.config.local.json` is in the **root** (`.gitignore` line in the root); never create one in a project. “Local” writes there and applies to every project. With files in the projects it is the only local file, and for `agents.roles.<role>.model` and `agents.brainstorm.model` “project” means written into every project’s config. Whether projects agree on a shared model is judged on the merged values (`.seh/scripts/config --project <name>`), so a model set in the root file is no disagreement for that host. Generation reads models with `.seh/scripts/config --project <name>` from any project.

Then **one change at a time**, as in **Later run**. With files in the projects: a parameter change first asks which project (skip the question when the user named it). Shared values are not per project: role models and `agents.brainstorm.model` are written to every config. A tracker change runs `meta` with `--project <name>`. A change of `packsIgnored` or of a project's frameworks reruns **Root generation** for rules.

- **Add a project**: when the user asks. If the root holds git repositories that the registry does not list, name them in one line; do not nag. Check the entry (**Detection** step 4), write the registry, then step 1 above, and update the project table in the root `AGENTS.md`.
- **Remove a project**: confirm, drop it from `seh.workspace.json`, run **Root generation** (its rules, pointer rules and lessons go away) and update the project table. Leave every file in its repository. The last project cannot be removed; to end the workspace use `seh uninstall` (only `$_moveit`, returning it to the project, removes it).
- Besides the seh-managed rules section and completing an **Interrupted setup** (step 7), updating the project table is the only edit of an existing `AGENTS.md`: show the changed `## Workspace` section and write it after acceptance.

### Separate seh repo

Only when the registry has the `artifacts` key, or the user has just chosen this variant in **Detection**.

- **Project directory**: the directory the registry names, the project's own git repository when it has one. **Read only for setup**: create, change, link and delete nothing there, `.gitignore`, `.ignore`, `AGENTS.md`, `CLAUDE.md`, `CHANGELOG.md` and docs generator config included.
- **Artifacts dir**: `<artifacts.dir>/<name>/` in the root, by default `projects/<name>/`.

Wherever this skill names a path of the project (`harness.credentials.local.json`, `docs/…`, the PRD, `CHANGELOG.md`, `AGENTS.md`), it is a path in the artifacts dir. What setup detects from code (git and `origin`, base branch, frameworks, docs directory) it reads in the project directory.

#### Config files

A project's config is composed from four files. There is no full `harness.config.json` per project:

| File | Holds |
|------|-------|
| `harness.config.json` in the root (the **shared file**) | the team's values, committed |
| `<artifacts dir>/harness.config.project.json` (the **project file**) | the project's own values and exceptions, committed |
| `harness.config.local.json` in the root | the user's values for every project, ignored |
| `<artifacts dir>/harness.config.project.local.json` | the user's values for one project, ignored |

`.seh/references/harness.config.md` → **Shared config** says, for every key, which file it belongs to, how the files merge and what is `BLOCKED:`. Follow that table. Wherever another section of this skill names `harness.config.json`: **reading** a value of a project means the composed config (`.seh/scripts/config --project <name> get <key>`; `where <key>` names the file), and **writing** means the file that the table and **Changing a value** name. Never write a composed config into any of the files.

#### Git of the seh repo

`agents.artifactsGit` in the shared file: `baseBranch` (the one branch seh commits on; `""`: git is off), `commit`, `push`. The root local file may override `commit` and `push`. The registry holds nothing about git: its `artifacts` has only `dir`. It is not `agents.git` or `agents.baseBranch`, which are about project repositories.

**The root is a git repository** (here, in **Set up**, in **Later run** and in `$_moveit`) means that `git -C <root> rev-parse --show-toplevel` prints the root itself. A repository around the root does not count.

**Base branch question.** Suggest the branch of the root (`git -C <root> symbolic-ref --quiet --short HEAD`; detached HEAD: no suggestion, ask for the name). Write only what the user confirms or names; `none` means `""`.

**Commit and push question**, one for both, both on by default (`ok`, `skip` or an empty reply keeps them): `commit` = seh commits its own files in the seh repo after each step of its work; `push` = it also pushes those commits. `push` needs `commit`: for a reply that turns off only `commit`, state that `push` goes off too. Not asked with an empty base branch. When `push` is on and `git remote get-url origin` fails in the root, say that commits stay local and pushing starts once an `origin` is added; do not add one.

#### Set up

Replaces **Detection** step 5, for the entries that passed step 4. A project **to move** is one with a `harness.config.json` in its directory. First: the artifacts parent `projects/` must overlap no project directory (not equal, inside or containing); when it does, ask for another name for `artifacts.dir` and use it below. Write the chosen name at once into `.seh/local/move/artifacts-dir` (one line): until the registry holds it, a resume reads it there. Delete that file once the registry is written.

**Start screen.** The root has no registry yet and a project is to move: one question replaces steps 1 and 3 and the consent to move of `$_moveit`:

```text
New seh repo: <root>
  git init: yes
  base branch of the seh repo: main
  seh commits and pushes its own files: yes / yes
  move seh files of: app, web
```

No `git init` line when the root is already a git repository. The values are those of **Git of the seh repo**: the base branch line suggests the branch of the root, before `git init` the value of `git config --get init.defaultBranch`, else `main`; detached HEAD: ask for it before the screen. `git init: no` keeps the seh files local: say that there are then no base branch and commit / push lines (`baseBranch: ""`). Add the reminder that the team has closed and pushed its tasks and that other seh sessions in those projects are closed. It needs an explicit yes, or changes to these lines in the same reply; an empty reply is not a yes: ask again. `git init` runs only after the yes, and after `move-artifacts plan` of every project to move (`$_moveit` step 4). The start screen answers steps 1 and 3; do not ask them again.

1. **Root repository.** Not a git repository yet: ask one question, whether to run `git init` here, and say that on a no the seh files stay only on this machine, without git (the user may instead reply to keep the files in the projects, step 5 of **Detection**, or to decline the workspace). Run `git init` only after a yes. No: `baseBranch` is `""`, and step 3 asks nothing.
2. **Tracked project.** For each entry run `git ls-files --stage -- <dir>` in the root (no git repository there: nothing is tracked). Any output means the seh repo already tracks that directory (mode `160000`: as a gitlink), and an ignore line has no effect on tracked files. Stop:

   ```text
   BLOCKED: the seh repo tracks <dir> — remove it from the index yourself (git rm -r --cached <dir> keeps the files on disk), commit, then $_setit again
   ```

   Add that git needs `-f` as well while the entry is staged but not committed yet, and, on a first setup, that the user can instead run setup again and decline the workspace. Never run `git rm` on a project directory yourself, and write nothing before this check has passed for every entry.
3. **Git of the seh repo.** With the root a git repository (already, or since step 1): the **Base branch question**, then, for a non-empty branch, the **Commit and push question**. When the confirmed branch is not the one of a repository that has no commit yet, run `git symbolic-ref HEAD refs/heads/<branch>` in the root. With commits, switch no branch: say that seh saves its files only while `<branch>` is checked out.
4. **Ignore files** in the root, for each project, one left out of the move too: the line `/<dir>/` in `.gitignore` and the line `!/<dir>/` in `.ignore` (without it, search from the root does not see the code). Create a missing file, add only a missing line, change no other line. `.gitignore` must also have `harness.credentials.local.json` (`seh install` writes it) and `harness.config.project.local.json` (add it); one line each covers every artifacts dir.
5. **Moving a project's files** (below), for every project to move.
6. **Git and registry**, in this order, so that a run that stops between the two writes loses no answer and has no default filled in. First write `agents.artifactsGit` into the shared file `harness.config.json` in the root (create it with that key alone, or set the key). The root is a git repository, whether it was one or `git init` just ran:

   ```json
   { "agents": { "artifactsGit": { "baseBranch": "main", "commit": true, "push": true } } }
   ```

   `git init` declined:

   ```json
   { "agents": { "artifactsGit": { "baseBranch": "" } } }
   ```

   Then write `seh.workspace.json` from `.seh/references/seh.workspace.json` plus the `artifacts` key, with `dir` only:

   ```json
   { "artifacts": { "dir": "projects" }, "projects": { "api": "api", "web": "apps/web" } }
   ```

   Do not ask about `dir`. Run `node .seh/scripts/workspace.cjs projects .`; its fourth column is the artifacts dir. A failure names the entry: fix it with the user before going on. For `artifacts.dir: overlaps project <name>` ask for another directory name. No project left to register: write no registry and no shared file, say so and stop.
7. Continue with **First run**, then give the **End** of `$_moveit` when files moved.

#### Moving a project's files

Setup moves and deletes nothing itself. Read `.seh/skills/moveit/SKILL.md` and run it in this session for all these projects together; do not rely on the host seeing the skill. Without a start screen its step 3 asks the consent.

Declined: a project with its own `.seh/` is not registered, and its two ignore lines are removed; one without `.seh/` is registered, and its seh files are listed with their place (**Leftovers**) without another question. A project the move leaves out or stops before removal (not consented) is not registered; it keeps its copies and ignore lines.

#### First run

Replaces **Workspace** → **First run**: its role model, per-project config, tracker and ordering rules do not apply here. The single-project questions and agents-file rules apply where named below. No first run creates a local config file.

**1. Leftovers, every project, before any question.** A project whose files **Set up** or **Add a project** just moved, or whose move was declined there, is done: list and ask nothing for it (a `harness.config.json` in its artifacts dir is an **Old full config**). A project with `harness.config.json` not handled yet: **Moving a project's files**. Otherwise look in the project directory for files of an earlier seh setup: `harness.config.json`, `harness.credentials.local.json`, `harness.config.local.json`, `docs/features/`, `docs/prompt/`, `docs/feature-log/`, `docs/designs/`, `docs/tests/`, `docs/brainstorm/`, `docs/run-reports/`, `docs/lessons/`, `docs/archive/`, and a PRD. `docs/tests/`, `docs/archive/` and the like count only when they hold seh files. When there are some, list each with its place: the same path in the artifacts dir (`harness.config.local.json`: its keys go into the one in the root or, except role and brainstorm models, into `harness.config.project.local.json` in the artifacts dir, and until it is gone every script answers `BLOCKED:` for that project). Never show the content of a credentials file. Move and delete nothing. Then one question: the user moves them now and says when it is done, or goes on without them. A `harness.config.json` that is in an artifacts dir afterwards is an **Old full config**; one left in a project directory is not read.

**2. Shared values, once.** One question at a time, then write the shared file:

- **Harness selection**, then role models by **per-host confirm** (selected hosts only).
- `agents.contentLanguage`.
- **Git operations question**, only when at least one project has git with `origin` (`git -C <dir>`).
- **Changelog question**: propose yes when any artifacts dir has `CHANGELOG.md`. Say that seh writes only that file and never a project's own `CHANGELOG.md`.
- **Project rule (optional)**, asked as a rule for all projects.

Keep the `agents.artifactsGit` that **Set up** wrote there. Start from `.seh/references/harness.config.json`, keeping only: `jiraOffer` (`null`), `agents.harnesses`, `agents.roles`, `agents.contentLanguage`, `agents.statuses` and `agents.brainstorm.consult` (skeleton defaults), `agents.reportChange`, `agents.git` (only when asked). No `seh` block yet, no tracker, no project key.

**3. Each project**, in registry order, naming it in every question:

- **First run** steps 1 and 2. PRD: look in the artifacts dir, then in the project directory. One that stays in the project goes into `agents.docs` by its path there; seh only reads it.
- Base branch (probe with `git -C <dir>`) and packs (state them; `packsIgnored`). From the second project on, offer the previous project's answer as in **Workspace** → **First run**; a project with an **Old full config** is offered its own old values instead.
- A base branch is set and no file sets `agents.git` (no project had git when the shared values were asked): ask the **Git operations question** and write the answer to the shared file. Never leave it unasked: without the key all four operations are on.
- One question with a table of the shared values a project may override or extend (`agents.contentLanguage`, `agents.statuses`, `agents.git` when the project has a base branch, `agents.reportChange`, `agents.lessons.enabled`, `agents.commitTrailer`, `agents.brainstorm.consult`, role `rules` / `checklist`): “what differs in this project?” `skip` = nothing.
- Write `<artifacts dir>/harness.config.project.json` with `product`, `packsIgnored`, `agents.baseBranch`, `agents.docs` and only the differences from that table. Rules and checklist entries are added to the shared ones, so write only the new entries. For a project with an **Old full config** write nothing before its yes.

**4. Generation and agents files.**

1. **Root generation**, once, after the last project file. Only after it succeeded write `seh.generatedFrom` (= the trimmed `.seh/VERSION`) and `seh.generatedPrefix` into the shared file, so an interrupted setup stays visible. No project file holds `seh.*` or a model.
2. **Root `AGENTS.md` / `CLAUDE.md`** as in **Workspace** → **First run**; the `{{projects}}` rows are `| name | directory | artifacts dir |`.
3. **Each project's `AGENTS.md`**, written to its artifacts dir. Merge input: an `AGENTS.md` already there, then the seh template, then `AGENTS.project.md` with `{{name}}`, `{{dir}}` and `{{artifacts}}` replaced. The project's own `AGENTS.md` / `CLAUDE.md` is read so that nothing contradicts it, never copied in and never changed; name a contradiction to the user. Create no `CLAUDE.md` in the artifacts dir or the project.

**5. Team tracker** (below).

**6. Project PRD (create)** (**First run** step 7) for each project that has none: `$_scopeit` **Create** mode writes `docs/prd.md` in the artifacts dir, and `agents.docs` and `product` in the project file. Hold its `$_planit` question and ask it once after the last project.

**At the end** say that setup committed nothing. When the root is a git repository, the user makes the first commit of the seh repo (`.seh/`, the host files, `seh.workspace.json`, the ignore files, the agents files, the shared `harness.config.json` and the artifacts dirs with their project files); with `push` on and no `origin`, repeat that pushing waits for one. Otherwise say that the seh files are only on this machine and have no history.

Write no `.gitignore` in an artifacts dir or a project.

#### Old full config

A `harness.config.json` in an artifacts dir is the full config of an earlier setup. Scripts do not read it and answer `BLOCKED:` for that project. There is no separate procedure: its values are the suggested answers of the usual questions.

- **Before comparing**, apply to the old values the migrations of **Later run** (statuses, test command, tracker write actions; a test command kept as a gate goes to the project file) and **Role model maps**; a tracker without `kind` gets `kind: "jira"`. `seh.*` is dropped; an old `seh.generatedPrefix` that differs from `.seh/PREFIX` still counts as an old prefix: delete its directories and files as in **Work skills** and **Host commands**.
- **Shared questions** (when there is no shared file, or one with only `agents.artifactsGit`): the first old config in registry order suggests; show where the others differ.
- **The project's table** of shared values has this project's differences filled in: `skip` keeps them; the shared value is taken only when the user picks it.
- **Nothing is lost.** Every key setup does not ask about, an unknown one too, goes to the project file. Only a shared-file-only key goes to the shared file; when that already has another value, the shared one holds and you say so (role models too). A `null` `jiraOffer` counts as no value: an old `declined` is written over it. One project's value never becomes the default of another.
- **Only differences.** Do not write a value equal to the shared one (`statuses` compared key by key; a missing `lessons.enabled` counts as `true`). Of `rules`, `checklist` and `agents.gates.always` write only entries the shared file lacks.
- **Tracker**, with or without complete mappings, is written now, with the rest, because the old file is removed before the tracker step: into the shared file when that has none (the project file gets `"tracker": {}`), else into the project file (`{}`, only the differences, or the whole block of another tracker). Under a shared tracker of the same kind never write `write: null` into the project file (it is `BLOCKED:`): leave `write` out. A whole other block of that kind gets every key of its skeleton, so that nothing is inherited. An old config without a tracker always gives `"tracker": null`.
- **A project file that is already there** keeps its values; show in the table where the old file disagrees and take the old value only when picked.

**Fast path.** Every old config answers all the questions of the first run (a missing optional project rule is an answer) and their shared values do not differ: instead of the questions above and the per-project yes, show one table key → value → file for all of them and ask one question: accept, or name the keys to change. Complete model maps are in the table, with no **per-host confirm**. Accepting is the yes that writes the new files and removes the old ones. Otherwise ask only the missing keys and the values that differ between projects. **Nothing is lost** and **Only differences** hold.

Else one project at a time, in registry order: one table key → file and **one yes** per project, so the first confirmed tracker becomes the shared one. The yes is for writing the new files and removing the old one. Say when the old file is not tracked (`git ls-files --error-unmatch -- <path>` in the root fails): it cannot be restored from git. After the yes, in this order: write the new files, remove the old one, run `.seh/scripts/config --project <name>`. Fix a `BLOCKED:` in the new files; every value is in them. Without the yes change nothing for that project: it stays `BLOCKED:`, the tracker step and PRD step skip it, and a later run asks again.

#### Team tracker

Replaces the tracker offer (**First run** step 6) and the place where **Tracker** writes. It runs after the config files, **Root generation** and the `AGENTS.md` files, because `meta` needs a token and a token is in one project's artifacts dir. The questions, **Token step**, **Tracker actions question** and **Mappings** are those of **Tracker**. Run `.seh/scripts/jira meta --project <name>` or `.seh/scripts/ado meta --project <name>` for the project whose artifacts dir holds the token. Before the **Token step**, with a root that is a git repository, `git check-ignore <artifacts dir>/harness.credentials.local.json` in the root must print the path; if it does not, add the missing line to the root `.gitignore`. A root without git: run no git command, only make sure that `.gitignore` has the line `harness.credentials.local.json`, and go on. Never read or copy a token from another project. No question about statuses, fields, types or write actions comes before an `OK` from `meta`.

A tracker already in the shared file skips steps 1 and 2: go to step 3 when its `write` is `null`, else to step 4.

1. **Team tracker, once.** Only when the shared file has no tracker, `jiraOffer` is not `declined`, and some project has no `agents.tracker` entry. A project with a declined or pending **Old full config** takes no part in any step here. One question: Azure DevOps, Jira or files. Files: `jiraOffer: "declined"` in the shared file, and no tracker question follows, for no project (the user can still ask to add one later).
2. Write the connection (URL or organization, user, `projectKey` / `project`) into the shared file, from the tracker skeleton with `write: null` (the Jira `user` too, without the project / local question). Ask which of the projects without an entry use it (default: all); token and `meta` for the first of them.
3. `meta` until `OK` (resuming, ask which project holds the token, among those with no entry or `"tracker": {}`), then **Tracker actions question** and **Mappings**, written to the shared file. Then `"tracker": {}` in that first project's file.
4. **Every other project** of the registry without an `agents.tracker` entry (a project with an old full config is skipped), one question each: the same tracker, another one, or none. For a project the user left out in step 2 suggest none.
   - **Same**: ask its `projectKey` / `project` (suggest the shared one). Write into the project file, before `meta`, only a value `meta` needs that differs. Own token, own `meta`, then check the shared mappings against its output and ask only for what does not fit. After `OK` the project file has `"tracker": {}`, or only what differs.
   - **Another**: a full **Add** into the project file. Its Jira `user` goes into the project file, without the project / local question. Write every key of its skeleton, `kind` included, so that nothing is inherited from a shared tracker. One exception: under a shared tracker of the same kind leave `write` out until the actions question is answered, then write all five (`write: null` over a shared object is `BLOCKED:`).
   - **None**: `"tracker": null`.

**Stopped before `meta` `OK`** in step 3: the shared file keeps `write: null`, and a later run resumes at step 3, once, not per project. Stopped later: a project file without an `agents.tracker` entry has not been asked (it inherits the shared tracker until then), and a later run asks it (step 4).

**Unfinished project entry** (later run): a project entry with `kind` and no answered `write` (`null` or absent) is an **Another** that stopped; finish it, and never treat it as a pre-2.0 config for the tracker write migration. For every other entry that is not `{}` or `null`, run its `meta`: on `OK` check the mappings against it; on `BLOCKED:` show the line and go on. A missing token or an unreachable tracker never reopens the choice: resume step 4 only when the user says the connection is wrong. After an `OK`, wherever an enabled action still has an empty type or field, or `status` is on with all five statuses `null`, ask its **Mappings**.

A project whose tracker came from an **Old full config** gets no choice here: only its missing mappings are completed, in the file that holds its tracker (`{}` = the shared file).

#### Root generation

As in **Root generation** above, with these differences:

- **`seh.*` and models**: `seh.generatedFrom` and `seh.generatedPrefix` are read from and written to the shared file only, after a successful generation; the old prefix is that value and those of **Old full config** files. Role models come from the shared file under the root local file, so a blocked project does not matter. Take the `packsIgnored` of a project with a declined or pending **Old full config** from that file.
- **Pointer rules** on **every** row of `hosts.json`, whatever its `projectPointer` says: Claude Code does not load the artifacts `AGENTS.md` by itself either. Also replace `{{artifacts}}` with the artifacts dir relative to the root. Frontmatter by `rulesExt` as for packs; on OpenCode the `instructions` glob covers the files.
- **Rule packs** are detected in, and scoped to, the project directory. Do not ask the docs directory exclusion question: no seh file is in the project's docs, and its generator config is not touched.
- **Lesson rules**: `lessons-render` reads the lessons from the artifacts dirs and scopes them to the project directories.
- **Mirrored project rules**: run `.seh/scripts/rules-mirror` in the root, after the `seh-*` rules and `lessons-render` and before the seh-managed `AGENTS.md` section. It writes the `mirror-*` rules from the projects’ own rule files and removes those without a source, so a removed project loses its mirrors. Only this script writes them.

**Running `rules-mirror`** (first run, every later run, repair, add project, remove project). Like `lessons-render`, it can rewrite the seh-managed section of `AGENTS.md`: note whether the file exists and what it holds before the run, put it back when the script changed it, then do the acceptance step of **`rulesIndex` `agents-md`** (pass every `seh-*` file now in `<rulesDir>`, also when this run wrote none; the helper lists the mirrors). `OK` and `UNCHANGED`: continue, and relay every `warning:` line. `BLOCKED:`: relay the line, do not write mirrors yourself, finish the rest of setup, and tell the user to fix the cause and run the script again in the root.

#### Later run

Before the registry check of **Later run** above, test every directory in `projects` of `seh.workspace.json`. A missing one is usual after a fresh clone of the seh repo. Name all of them and stop:

```text
BLOCKED: project directory missing: <name> (<dir>) — clone its repository into <dir>, then $_setit again
```

Clone nothing, and do not drop the project from the registry unless the user asks to remove it.

Next, still before the registry check: a registered project whose directory holds `.seh/` or `harness.config.local.json` gets the offer of `$_moveit <name>` (**Moving a project's files**) instead of the registry `BLOCKED:`. A clone of a finished move (`move-artifacts plan` says `next: join`): no offer question, the consent of `moveit` is the only one. Declined: say that the workspace stays blocked until it is moved, and stop.

Then the steps of **Workspace** → **Later run**. Its steps 1, 2, 3, 6 and 7 and its **Local overrides** and **one change at a time** paragraphs are replaced by this:

- **Migration of the git of the seh repo** (first of these bullets), when the registry has `artifacts.commit` or `artifacts.push`, or the shared file has no `agents.artifactsGit.baseBranch` (no shared file counts). Each of the three keys that the shared file already has stays as it is: a migration that stopped after the first write ends here. A missing one:
  - `commit`: `artifacts.commit` of the registry; not there: `true`. `push`: `artifacts.push`; not there: the value of `commit`. Carry both over unchanged; one that is not `true` or `false`: ask.
  - `baseBranch`: the root is a git repository: the **Base branch question** (detached HEAD: ask); not one: `""`.

  Show the diff of both files (the shared file gets `agents.artifactsGit`, the registry loses `artifacts.commit` and `artifacts.push` and keeps `dir`) and ask one question. After a yes write the shared file first, then the registry, and validate with `node .seh/scripts/workspace.cjs projects .`. A file with no change is left as it is. Declined: write neither, say that `commit-artifacts` stays `BLOCKED:` while the shared file has no base branch, and go on; the next run asks again.
- **Missing repository**, on every later run: the effective `commit` is on (the root local file over the shared file; a missing key is on), `baseBranch` is not empty and the root is not a git repository. Say that seh cannot commit its files and that `commit-artifacts` is `BLOCKED:`, and offer: `git init` here (only after a yes, with the **Tracked project** check and the ignore lines in place, then `git symbolic-ref HEAD refs/heads/<baseBranch>`), or turn `commit` off (ask **everyone** or **only me**, as below). Declined: change nothing. The rest of the run goes on either way.
- **Old full config** in an artifacts dir: resume it (**Old full config**), also when the new files are already there. After its new files are written run **Root generation**: its `packsIgnored` may differ.
- **No shared file**, or one that holds only `agents.artifactsGit`: the shared questions (**First run** step 2). **A project without a project file** (and without an old config or a stopped move back): **First run** step 3 for it, then **Root generation**, its `AGENTS.md`, its row in the `## Workspace` table, tracker and PRD. A registered project missing from that table or from the generated rules (an add that stopped, or one made by hand) gets **Root generation** and its row too.
- **Models, version, prefix** are compared once, in the shared file; projects cannot disagree. Finish incomplete role maps there. When its `seh.generatedFrom` ≠ `.seh/VERSION` or its `seh.generatedPrefix` ≠ `.seh/PREFIX`: **Root generation**, then update the shared file. For a version change give the rename message of **Later run**, mention that no `AGENTS.md` was rewritten, and do not speak of a PR: the user commits the diff in the root, when it is a git repository. An empty `seh.generatedFrom` is an interrupted setup: generate, with no rename message.
- **Tracker**: no tracker in the shared file and `jiraOffer: null` → **Team tracker** step 1. Shared `write: null` → resume at step 3. A shared tracker and a project without an `agents.tracker` entry → step 4. Then **Unfinished project entry**.
- **Migrations and missing keys**: once for a shared value, per project for its own (naming it).
- **Interrupted setup**: complete a missing root `AGENTS.md` section or project `AGENTS.md` (in its artifacts dir) as in **First run** step 4, and the PRD step when it has none. The tracker follows the bullet above.
- **One change at a time**, as in **Later run**; do not first ask for a project. **Changing a value** decides the file. A change of `packsIgnored` or of a project's frameworks reruns **Root generation** for rules.

- **End of a move:** this run finished a stopped setup or switch of moved projects (an old full config resumed, or an empty `seh.generatedFrom`), or `git -C <dir> status --porcelain -- harness.config.json` of a registered project shows it deleted: finish with the **End** of `$_moveit` for those projects.

Also:

- Both ignore lines of every project are there, and `.gitignore` has `harness.config.project.local.json`; add a missing one and say so. Run the **Tracked project** check first.
- Repair looks for the pointer rule of every project on every row.
- **Mirrored project rules**: on every later run, also one that regenerates and repairs nothing, run `rules-mirror` (**Running `rules-mirror`**): a project’s rules change with no seh version change. Say what it wrote or removed.
- The `CLAUDE.md` step is about the root only.
- **Change the git of the seh repo**, only when the user asks: show the current values and their files, then write after confirmation and check with `.seh/scripts/config --project <name> get agents.artifactsGit`. Nothing is regenerated.
  - `baseBranch`: for the team only, always the shared file. `""` turns git off. Turning git on (it was `""` or `null`) also needs `commit` and `push`: when the shared file lacks one of them, ask the **Commit and push question** and write both with the branch, so that nothing is pushed unasked. seh switches no branch: say that `commit-artifacts` is `BLOCKED:` while the root is on another one.
  - `commit`, `push`: ask **everyone** (shared file) or **only me** (`harness.config.local.json` in the root, never a project file), unless the user said which. `push` works only with `commit` on. A local value that would still win over a shared one: say so and ask whether to remove it.
  - A change that leaves `commit` on and `baseBranch` set in a root that is not a git repository: as in **Missing repository**.
- **Add a project**: **Detection** step 4, the **Tracked project** check, both ignore lines, **Moving a project's files** when it has a `harness.config.json` (or its artifacts dir has one and it still has `.seh/`), the registry (not for a project that stays out), then **First run** step 1 (leftovers) and step 3 for it, **Root generation**, its `AGENTS.md`, its row in the `## Workspace` table of the root `AGENTS.md` (show the changed section, write after acceptance), **Team tracker** and its PRD step. No answered shared question is asked again.
- **Remove a project**: the shared file stays as it is. Also delete exactly its two ignore lines. Keep its artifacts dir and its repository, and say where both are. Warn that the project directory is no longer ignored: `git add -A` in the root would add it as a gitlink, so the user moves it out or keeps the `.gitignore` line.

#### Switching to a separate seh repo

A workspace with files in the projects, all projects at once. The other sections of **Separate seh repo** apply. In this order:

1. First the overlap check of **Set up** (its opening paragraph, over every registry entry, a chosen name included): the artifacts dir is settled before any `plan`. Then `move-artifacts plan` of every project (`$_moveit` steps 3 and 4). Any obstacle stops everything; no project file is written.
2. **Set up** steps 1 and 3: `git init` only after a yes, then the base branch and `commit` / `push` questions. After a no: `baseBranch` is `""` and neither is asked.
3. The tracked check and ignore lines (steps 2 and 4).
4. `$_moveit` steps 5–8 for all projects: copy, one consent, clean.
5. Write `agents.artifactsGit` into the shared file, then add the `artifacts` key to `seh.workspace.json`, its `dir` the name used so far, and validate (step 6); then delete `.seh/local/move/artifacts-dir`.
6. **First run** of **Separate seh repo**; the moved configs are **Old full config**. Then give the **End** of `$_moveit`.

Until step 5 is done, in a root that is a git repository the workspace commands are `BLOCKED:` (no `artifacts`): when stopping anywhere after `git init`, say that `$_setit` finishes the switch. **Resume:** a registry without `artifacts` in a root that is a git repository (or with a `harness.config.json` in the artifacts dir of a project, as **Started move** finds it, or a record in `.seh/local/move/`) is a stopped switch: continue at the first step not done; the `git init`, base branch and `commit` / `push` answers already visible in the root (a repository, `agents.artifactsGit`) are not asked again.

#### Changing a value

A key that the table gives to the project file only, or to the shared file only, is written there without asking where (role and brainstorm models are the exception below). For a key with a shared default, or one a local file may set, ask one question: **all projects** (shared file) / **this project** (its project file) / **only me** (`harness.config.local.json`) / **only me in this project** (`harness.config.project.local.json`). Show only the answers the key allows:

| Key | Answers |
|-----|---------|
| `agents.git`, `agents.lessons.enabled`, `agents.brainstorm.consult`, `agents.commitTrailer`, `agents.gates.timeLimit`, `agents.tracker.user` | all four (`agents.tracker.user` without a shared tracker: no **all projects**) |
| `agents.roles.<role>.model`, `agents.brainstorm.model` | all projects, only me |
| `agents.artifactsGit.commit`, `push` | all projects (“everyone”), only me |
| `agents.artifactsGit.baseBranch` | all projects, without asking |
| every other key with a shared default | all projects, this project |

- Recommended: this project when the user named one, else all projects; for models and `agents.git` recommend **only me**. Ask which project only when the answer needs one; a project-file-only key with no project named needs one.
- **Only me** creates the local file at that moment; first make sure the root `.gitignore` has its line.
- When a higher file still sets the key (project file, then local, then project local), say which value still wins there and ask whether to remove it. Not for `rules` / `checklist` / `agents.gates.always`: they add up, so nothing wins; offer to remove only an entry that now duplicates a shared one.
- A project value that now equals the shared one is removed from the project file; a tracker entry stays as `{}`.
- Role `rules` / `checklist` and `agents.gates.always` for one project add to the shared entries and cannot switch one off.
- **Remove the tracker.** For one project: `"tracker": null` in its project file. For all projects: drop the shared block and every project file's `agents.tracker` entry. Clear the credential key in the artifacts dir of each affected project.
- A tracker **Add** the user asks for:
  - **All projects**: ask the kind unless named, then **Team tracker** steps 2–4. Also list the projects with `"tracker": null` and ask which of them join; drop the entry of those and ask them in step 4.
  - **One project**: with a shared tracker ask **Same** or **Another** (step 4; either replaces `null`), without one it is **Another**.

---

## Do not

- Commit.
- Run `git init` without the user’s yes to it.
- In a workspace with a separate seh repo, write anything in a project repository (only `$_moveit` writes or removes seh files there), run `git rm` on a project directory, or run `git clone`. Removing tracked agent files from the index after a yes (**Agent files in git**) stays allowed.
- Create or change `harness.config.local.json` or `harness.config.project.local.json` on a first run.
- Write credentials, tokens, or secrets into chat, git, or `harness.config.json`.
- Generate live agents, work skills, or rule packs via `seh install` (install already did its job).
- Repeat first-run PRD / `AGENTS.md` work on a later run (completing an **Interrupted setup** of a workspace is not a repeat).
- Guess `main`, `master`, or the current checkout as `agents.baseBranch`.
- Interpolate runtime config into agent markdown bodies.
- Add CLI subcommands or a global install.
- Use a product name other than `seh`.
- Ask the user which hosts to write (files). Write every row in `hosts.json`; `agents.harnesses` only picks which rows get model questions.
- Copy one host’s role `model` onto another host’s live agent file.
- Write under `~/.codex/`, or into `.agents/skills` anything seh does not own.
- Branch on a host `id` for Codex behaviour: use the row fields.
