## Workspace

<!-- variant: projects -->
This directory is a **seh workspace** root: one seh install for several projects. It is not a git repo and not a project. `.seh/`, the host files and `seh.workspace.json` (the project registry) live here.

| Project | Directory |
|---------|-----------|
{{projects}}

<!-- /variant -->
<!-- variant: artifacts -->
This directory is a **seh workspace** root and the **seh repo**: one seh install for several projects, that holds every seh file, in a git repo of its own when seh commits there (`agents.artifactsGit` in `harness.config.json`). It is not a project. `.seh/`, the host files, `seh.workspace.json` (the project registry) and the artifacts dir of each project live here. A project directory holds only code, is ignored by this one and is usually its own git repo; run no git command in one that is not.

| Project | Directory (code) | Artifacts dir (seh files) |
|---------|------------------|---------------------------|
{{projects}}

<!-- /variant -->
<!-- variant: projects -->
- Each project is a separate git repo (or a directory without git, where no git command runs) with its own `AGENTS.md`, `harness.config.json`, `harness.credentials.local.json`, task files, PRD, `CHANGELOG.md` and `docs/lessons/`. Where this file names any of these, it means the ones of the project being worked on; the root has none. The user’s `harness.config.local.json` is the exception: one file in the root, for every project.
- Before working in a project, read its `AGENTS.md` and its config (`.seh/scripts/config --project <name>`).
<!-- /variant -->
<!-- variant: artifacts -->
- Each project has its own `AGENTS.md`, `harness.config.project.json`, `harness.credentials.local.json`, task files, PRD, `CHANGELOG.md` and `docs/lessons/` in its artifacts dir. Where this file names any of these, it means the ones in the artifacts dir of the project being worked on.
- Config: the root `harness.config.json` holds the values of the whole team, each project file only that project’s own and its exceptions. The user’s settings are in `harness.config.local.json` in the root (every project) and `harness.config.project.local.json` in an artifacts dir (one project), both ignored. Where this file names `harness.config.json` as a project’s config, it means these composed; read them with `.seh/scripts/config`.
- Code, tests, version files, task branches, worktrees and PRs are in the project directory. Write no seh file there, and do not change the project’s own `AGENTS.md`, `CLAUDE.md` or `CHANGELOG.md` for seh. Commits and PRs there do not mention seh.
- Before working in a project, read `AGENTS.md` in its artifacts dir, the project’s own `AGENTS.md` or `CLAUDE.md` when one exists, and its config (`.seh/scripts/config --project <name>`).
- `mirror-*` rule files point at a project’s own rules. After a pull in a project run `.seh/scripts/rules-mirror` here.
- Commit seh files of a project only with `.seh/scripts/commit-artifacts --project <name>`, never with `git add -A` here.
<!-- /variant -->
- Take the project from the request and the registry. Ambiguous: ask one question. An existing task is `<project>/<key>`.
- Run `.seh/scripts/` from this root with `--project <name>` (from a task worktree also `--worktree <abs>`). Address git as `git -C <dir>`, never `cd <dir> && git`.
- Search hits under `.seh/` are not project code.
<!-- variant: artifacts -->
- Search hits under an artifacts dir are not project code either.
<!-- /variant -->
- Add, remove or reconfigure a project with `/_setit` in this root only.
