# `harness.config.json` skeleton

Source of truth at run time is the live project-root `harness.config.json` (valid JSON). `/_setit` writes it from this skeleton plus answers. Agents and `.seh/scripts/` **read** it through `.seh/scripts/config`, which merges the user’s **Local override**.

In a workspace whose `seh.workspace.json` has the `artifacts` key (a separate seh repo), each project’s `harness.config.project.json`, `harness.credentials.local.json` and seh `CHANGELOG.md` are in its artifacts dir, `<artifacts.dir>/<project>/` in the workspace root, and the root `harness.config.json` is shared by all projects (**Shared config**). “Project root” below then means that directory for those files, and the project repo for git, code and tests; a project’s `harness.config.json` means its composed config. Entries of `agents.docs` are looked up in the artifacts dir first, then in the project repo, where seh only reads them. `agents.artifactsGit` (commits in the seh repo) is independent of `agents.git` (the project repo).

Parseable defaults: `harness.config.json` in this directory. External tracker shape: `harness.tracker.json` for Jira (`kind`: `"jira"`) or `harness.tracker.ado.json` for Azure DevOps Boards (`kind`: `"ado"`). Copy the matching object to `agents.tracker` only when that tracker is connected; omit `agents.tracker` on the files tracker. Exactly one external tracker per project — never Jira and ADO together. Legacy configs without `kind` are treated as Jira when `url` and `user` are present. Never put credentials in either file (tokens live in a local ignored file; never in git, never in chat).

`seh.generatedFrom` is set by setup to the contents of `.seh/VERSION`. `seh.generatedPrefix` is set by setup to the contents of `.seh/PREFIX` (the skill-name prefix; may be empty). `agents.baseBranch` has no value until setup asks (suggested default `dev`). **Empty string or `null` disables git** for the harness: no worktrees, branches, commits or PRs; tasks run sequentially; the git scripts print `UNCHANGED` + `git: disabled` (except `next-task`: `OK` + `git: disabled`). Setup leaves it empty when the project has no git repo or the user answers “no git”. In a workspace a project without a repo works the same way; with a value and no repo only its git scripts are `BLOCKED:`. Optional role `rules`; reviewer may use `checklist`. `jiraOffer` is `declined` when they decline the first offer (`null` until then). `agents.brainstorm.consult` is `any` | `significant` (default if unset) | `broad`. `agents.git` (booleans `worktree`, `commit`, `push`, `pr`) says which git operations seh runs; setup asks it in one question when a base branch is set. With a base branch and no `agents.git` all four are `true` (a later `/_setit` asks once); with git disabled it is ignored. Chain `pr` ⇒ `push` ⇒ `commit` ⇒ `worktree`: an operation is enabled only when it and every one before it are `true`; a disabled one answers `UNCHANGED` + `git: <op> disabled`, and `/_shipit` needs all four. Off means not automatic: on the user's explicit request, `--user-request "<the user's words>"` on `start-task`, `commit-task`, `push-task` or `open-pr` runs that one operation for that call, also when an earlier one is off; with `worktree` off, a requested `commit-task` on the base branch creates the task branch in that checkout, switches to it and commits; on another checked-out branch (not detached) it commits there, whatever its name, and `push-task` and `open-pr` use that branch (empty value: `BLOCKED:`; words from this session or a launch line carrying them verbatim; seh never adds the flag for its own steps). It does not override git disabled, does not widen who may merge, and does not satisfy the `/_shipit` requirement. `agents.reportChange` (boolean) is asked by setup (proposal `true` when project-root `CHANGELOG.md` exists, else `false`; a later run asks once when the key is missing). At run time a missing key means `true`. `false` means agents write no change entries (the project may still keep a changelog by hand). `record-change` then writes nothing and `commit-task` does not add `CHANGELOG.md` by itself (it still commits it when listed); the flow does not stop. `record-change` puts entries under `## [Unreleased]` → `### Changed` (created above the first `## ` heading when missing). Members themselves are not this template’s job.

`agents.gates` holds what every task of the project has to meet, next to the gates its spec names. `agents.gates.always` (default `[]`) is the list of standing gates: `{ "kind", "text", "command", "when" }`. `kind` is `command` (the command exits 0), `source` (the text links a design source that was read, by URL or file path) or `human` (a person accepted it); `text` says what is checked; `command` is required for a `command` gate, one string run by `sh`; `when` is `ui` or `bug`, and absent means every task. They get the ids `P1`, `P2`, … by position. The command comes from the committed config and is run by the shell, so review changes to it like code. It is a team key: a local value is refused, because one user could weaken or change the team’s gates. `agents.gates.timeLimit` is the time limit of one gate command in seconds (missing: `180`, at most `2147483`); at the limit its process group is killed, while processes that left the group (containers, a build daemon) are not. It depends on the machine, so a local file may set it. A wrong shape of either key is `BLOCKED:` naming the key.

`agents.lessons.enabled` (boolean) switches lesson recording by `/_learnthelesson`. A missing key means `true`. The first `/_setit` run does not ask about it and does not write it (leave the `lessons` block of this skeleton out of the live file); a later run changes it only when the user asks. It is read at run time: no regeneration. `false`: no proactive offers, recording is `BLOCKED: lessons are disabled — enable them in /_setit`, existing lessons stay loaded, listing and removal still work.

Supported hosts are **not** a tree in this config. They live in `hosts.json` in this directory (`.seh/references/hosts.json` after install). Install and `/_setit` always write every row. Adding a host is a new row plus a path/frontmatter adapter (rules extension, agent format, `modelSuggest`). Codex is the fourth row: `agentFormat: "codex-toml"` (TOML agents via `codex-adapters.cjs`), `skillHide: "openai-yaml"` (work skills get `agents/openai.yaml`), `rulesIndex: "agents-md"` (a seh-managed section in `AGENTS.md` points at `rulesDir`), skills in `.agents/skills`, invoked as `$<prefix><name>`. OMP is the fifth row: `agentFormat: "omp-md"` (agents via `omp-adapters.cjs`), `skillHide: "frontmatter"`, `skillDedupe: "omp-settings"` (alias entries in `.omp/settings.json`), `rulesExt: ".mdc"`, `hooksShape: "omp-extension"`, skills in `.omp/skills`, invoked as `/<prefix><name>`.

`agents.roles.<role>.model` is a map keyed by host `id`; roles are architect, designer, implementer, consultant, reviewer, critic. `/_setit` writes `model:` in that host’s `agentsDir` from that entry only. Do not copy another host’s model. On a `codex-toml` row an empty string `""` is valid and means no change: the live agent has no `model` and the session model is inherited. A legacy string is invalid for generation: migrate first (prefill every host, then confirm per host). `agents.brainstorm.model` uses the same map shape and is written by `/_grillit`, not `/_setit`.

## Local override (`harness.config.local.json`)

The user’s own settings: a partial config next to `harness.config.json`, ignored by git, never required. It overrides only these keys; any other key in it is `BLOCKED:` by name:

| Key | Shape |
|-----|-------|
| `agents.git` | object with booleans `worktree`, `commit`, `push`, `pr`; may name only some |
| `agents.roles.<role>.model` | map host `id` → string; may name only some hosts |
| `agents.lessons.enabled` | boolean |
| `agents.brainstorm.consult` | `any` \| `significant` \| `broad` |
| `agents.brainstorm.model` | map host `id` → string |
| `agents.commitTrailer` | string |
| `agents.tracker.user` | string; applies only when `harness.config.json` has `agents.tracker` |
| `agents.gates.timeLimit` | positive number of seconds |
| `agents.artifactsGit.commit`, `push` | booleans; only in the root of a workspace with `artifacts` |

Merge: objects merge deeply, arrays and other values replace, nothing can be removed. A partial `agents.git` on a project without that block keeps the other operations on. Team keys (`product`, `agents.baseBranch`, `agents.statuses`, the rest of `agents.tracker`, `agents.docs`, `agents.gates.always`, `packsIgnored`, `agents.contentLanguage`, role `rules` / `checklist`, `seh.*`, …) stay in `harness.config.json`.

In a workspace the local file is the root `harness.config.local.json`, for every project; one in a project is `BLOCKED:`. With `artifacts` a project may also have `harness.config.project.local.json` in its artifacts dir (**Shared config**). In a single project a task worktree uses the file of the launch checkout.

Read: `.seh/scripts/config` (merged JSON), `config get <key>` (string raw, anything else JSON), `config where <key>` (file that supplies it). Unset key: no output, exit 3. In a workspace root add `--project <name>`.

Credentials are not config: `harness.credentials.local.json`. The live agent files carry the effective role models, so `seh install` keeps them out of git.

## Shared config (separate seh repo)

Only with `artifacts` in `seh.workspace.json`. Four layers, a later one wins:

| # | File | Holds |
|---|------|-------|
| 1 | `<root>/harness.config.json` | shared team config, committed |
| 2 | `<artifacts dir>/harness.config.project.json` | the project’s own values, committed |
| 3 | `<root>/harness.config.local.json` | the user’s values for every project, ignored, optional |
| 4 | `<artifacts dir>/harness.config.project.local.json` | the user’s values for one project, ignored, optional |

Where a key of the two team files belongs. A key in the wrong file is `BLOCKED:`; a key not listed is allowed in both.

| Key | Place |
|-----|-------|
| `seh.generatedFrom`, `seh.generatedPrefix`, `agents.harnesses`, `jiraOffer` | shared file only |
| `agents.artifactsGit` | shared file only; the root local file may override `commit` and `push` |
| `agents.roles.<role>.model`, `agents.brainstorm.model` | shared file only; the root local file may override |
| `product`, `packsIgnored`, `agents.baseBranch`, `agents.docs`, `agents.brainstorm.members` | project file only |
| `agents.contentLanguage`, `agents.statuses`, `agents.git`, `agents.reportChange`, `agents.lessons.enabled`, `agents.commitTrailer`, `agents.brainstorm.consult`, `agents.gates.timeLimit` | shared default, the project may override |
| `agents.roles.<role>.rules`, `checklist` | both; added, shared entries first (a string counts as a list of one) |
| `agents.gates.always` | both; added, shared entries first |
| `agents.tracker` | shared default, the project may override (below) |

The local files take the keys of **Local override**. `harness.config.project.local.json` takes the same except the two model maps and `agents.artifactsGit`, which hold for the whole workspace.

`agents.artifactsGit` is the git of the seh repo: `baseBranch` (string or `null`), `commit`, `push` (booleans). No key or no `baseBranch`: `commit-artifacts` is `BLOCKED:` until setup sets it. `""` or `null`: off, no repo needed. A missing `commit` or `push` is `true`; `push` works only with `commit` on. seh commits only on `baseBranch`, adds no worktree, branch or PR, and needs a repo in the root only to commit.

A git operation that no file sets is on once any file has `agents.git`; `config where` names no file for it (exit 3).

Merge: objects merge key by key; arrays and other values replace, except `agents.gates.always` and role `rules` / `checklist`, which are added; a value that is not an object where a lower layer has an object is `BLOCKED:`. `agents.tracker` in the project file: another `kind` replaces the whole shared block, the same `kind` or none merges key by key (a shared block without `kind` but with `url` and `user` is `jira`). When any layer sets `agents.git`, the operations none sets are `true`.

Removing: only `"tracker": null` in a project file removes a value (that project has no tracker); in the shared file it is the same as no key. Elsewhere `null` is an ordinary value. `"tracker": {}` keeps the shared tracker and records that the project was asked.

`BLOCKED:` for one project: its `harness.config.project.json` is missing or unreadable; an old `harness.config.json` is in its artifacts dir; a `harness.config.local.json` is in its repo or artifacts dir; a project file is in its repo. For every project: the shared file is missing or unreadable; a project file is in the root.

## Skeleton

```json
{
  "seh": { "generatedFrom": "", "generatedPrefix": "" },
  "product": "",
  "packsIgnored": [],
  "jiraOffer": null,
  "agents": {
    "docs": [],
    "baseBranch": "",
    "contentLanguage": "",
    "statuses": {
      "todo": "todo",
      "in progress": "in progress",
      "implemented": "implemented",
      "in review": "in review",
      "done": "done"
    },
    "roles": {
      "architect": { "model": { "claude-code": "opus", "cursor": "cursor-grok-4.6-medium", "opencode": "anthropic/claude-opus-5-5", "codex": "gpt-6-sol" } },
      "implementer": { "model": { "claude-code": "sonnet", "cursor": "cursor-grok-4.6-medium", "opencode": "anthropic/claude-sonnet-5-5", "codex": "gpt-6.1-sol" } },
      "designer": { "model": { "claude-code": "sonnet", "cursor": "cursor-grok-4.6-medium", "opencode": "anthropic/claude-sonnet-5-5", "codex": "gpt-6.1-sol" } },
      "consultant": { "model": { "claude-code": "haiku", "cursor": "composer-2.5", "opencode": "anthropic/claude-haiku-5-5", "codex": "gpt-6-luna" } },
      "reviewer": { "model": { "claude-code": "sonnet", "cursor": "cursor-grok-4.6-medium", "opencode": "anthropic/claude-sonnet-5-5" } },
      "critic": { "model": { "claude-code": "sonnet", "cursor": "cursor-grok-4.6-medium", "opencode": "anthropic/claude-sonnet-5-5", "codex": "gpt-6.1-sol" } }
    },
    "brainstorm": { "consult": "significant" },
    "gates": {
      "always": []
    },
    "reportChange": true,
    "lessons": { "enabled": true },
    "git": { "worktree": true, "commit": true, "push": true, "pr": true }
  }
}
```

When Jira is connected, add `agents.tracker` from `harness.tracker.json` (includes `"kind": "jira"`). When Azure DevOps is connected, use `harness.tracker.ado.json` instead (`"kind": "ado"`; `organizationUrl`, `project`, `workItemTypes` — not Jira `url` / `user` / `projectKey`).

Credentials in `harness.credentials.local.json`: `jiraToken` for Jira; `adoPat` for ADO (may coexist only when the other tracker is disconnected and the unused key is empty). Setup must not require both tokens active at once.

`agents.tracker.write` holds the booleans `create`, `spec`, `prompt`, `log`, `status`; `/_setit` asks them in one question with nothing preselected (`null` in the skeletons: not answered yet, treated as a missing block). Reading the tracker (`meta`, `get`) is always on. An action that is ON writes to the work item / issue. An action that is OFF is not done automatically: it is `BLOCKED:` in the script with no HTTP and its artifact falls back to the files tracker (the user’s explicit request still runs it, see below):

| Action | Verbs refused when OFF | When OFF |
|--------|------------------------|----------|
| `create` | `create`, `link` | No item; files basename, `tracker:` empty; binding by hand is allowed |
| `spec` | `set spec` | `docs/features/<basename>.feature.md` |
| `prompt` | `set prompt` | `docs/prompt/<basename>.prompt.md` |
| `log` | `set log`, `comment` | `docs/feature-log/<basename>.log.md` |
| `status` | `transition` | `status:` in local spec frontmatter (`agents.statuses`) |

Log entries and comments are plain text, one per write; a markdown table in them is `BLOCKED:`. `jira` / `ado` convert spec and prompt from markdown to ADF / HTML on `set` and back on `get`, wherever they are mapped (except ADO `history`: sent as plain text).

Mappings are asked only for enabled actions: status keys `todo`…`done` with `status`, `fields.spec` / `prompt` / `log` with the matching action, `issueTypes` / `workItemTypes` with `create`. `statuses.blocker` and `fetchFields` are always asked; `blocker` is required when a `depends` entry is read from the tracker (`null` = no such dependencies). A tracker config with no `write` block is `BLOCKED:` run `/_setit`. A config from before 2.0 has no `write` block: a later `/_setit` migrates its former read-only switch once (rule in that skill); scripts read only `write`. Same for Jira and ADO.

Explicit user request: OFF means seh does not do the action automatically; when the user explicitly asks for it, seh does it. Pass `--user-request "<the user's words>"` to the write verb or `get`; it lifts the guard for that call only (empty value: `BLOCKED:`). The words come from the user in this session or from a launch line that carries them verbatim; seh never adds the flag for its own steps, in any mode. The write is a one-off copy: repo files stay the source, nothing is synced, local status is unchanged; ask before overwriting a non-empty target field. `get <key> --user-request` reads every part from the tracker. Missing mapping: list values from `meta`, ask, save it to config with the user's consent, run the action; the action stays OFF. A requested `create` binds the task (`tracker:`); a later switch to ON moves local content once and is `BLOCKED:` when both sides are non-empty.

Jira skeleton:

```json
{
  "kind": "jira",
  "write": { "create": false, "spec": false, "prompt": false, "log": false, "status": false },
  "url": "",
  "user": "",
  "projectKey": "",
  "issueTypes": { "feature": "", "bug": "" },
  "fields": { "spec": "", "prompt": "", "log": "" },
  "fetchFields": [],
  "statuses": {
    "todo": null,
    "inProgress": null,
    "codeReview": null,
    "inReview": null,
    "done": null,
    "blocker": null
  }
}
```

`null` on a tracker status means that step does not transition.

ADO skeleton (`harness.tracker.ado.json`):

```json
{
  "kind": "ado",
  "write": { "create": false, "spec": false, "prompt": false, "log": false, "status": false },
  "organizationUrl": "",
  "project": "",
  "workItemTypes": { "feature": "", "bug": "" },
  "fields": { "spec": "", "prompt": "", "log": "" },
  "fetchFields": [],
  "statuses": {
    "todo": null,
    "inProgress": null,
    "codeReview": null,
    "inReview": null,
    "done": null,
    "blocker": null
  }
}
```

Field map values for ADO: a custom field reference name (`Custom.<Name>`), `description` (`System.Description`), `comment` (work item comments), or `history` (`System.History`).
