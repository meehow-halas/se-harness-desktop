## Workspace

This directory is a **seh workspace** root: one seh install for several projects. It is not a git repo and not a project. `.seh/`, the host files and `seh.workspace.json` (the project registry) live here.

| Project | Directory |
|---------|-----------|
{{projects}}

- Each project is a separate git repo with its own `AGENTS.md`, `harness.config.json`, `harness.credentials.local.json`, task files, PRD, `CHANGELOG.md` and `docs/lessons/`. Where this file names any of these, it means the ones of the project being worked on; the root has none. The user’s `harness.config.local.json` is the exception: one file in the root, for every project.
- Before working in a project, read its `AGENTS.md` and its config (`.seh/scripts/config --project <name>`).
- Take the project from the request and the registry. Ambiguous: ask one question. An existing task is `<project>/<key>`.
- Run `.seh/scripts/` from this root with `--project <name>` (from a task worktree also `--worktree <abs>`). Address git as `git -C <dir>`, never `cd <dir> && git`.
- Search hits under `.seh/` are not project code.
- Add, remove or reconfigure a project with `/_setit-se` in this root only.
