## seh workspace project

<!-- variant: projects -->
This repo is project `{{name}}` of a seh workspace. seh is not installed here: `.seh/`, the host files and `seh.workspace.json` are in the workspace root, and every `.seh/…` path above is relative to that root. Open the assistant on the workspace root; run scripts from there with `--project {{name}}`. Run `/_setit` in the root, never `seh install` here. This repo's `harness.config.json`, task files, PRD, `CHANGELOG.md` and `docs/lessons/` are its own.
<!-- /variant -->
<!-- variant: artifacts -->
This directory (`{{artifacts}}/`) holds the seh files of project `{{name}}` of a seh workspace: `harness.config.project.json` (over the shared `harness.config.json` in the workspace root), task files, PRD, `CHANGELOG.md` and `docs/lessons/`. The code is in `{{dir}}/`, which gets no seh file; it is a separate git repo, or has no git and then gets no git command. Paths above to `docs/…`, the config and `CHANGELOG.md` are relative to this directory; every `.seh/…` path, the host files and `seh.workspace.json` are relative to the workspace root this directory belongs to. Open the assistant on the workspace root; run scripts from there with `--project {{name}}`. Run `/_setit` in the root, never `seh install` here or in `{{dir}}/`. When `{{dir}}/AGENTS.md` or `{{dir}}/CLAUDE.md` exists, follow it too for the code; seh does not change it.
<!-- /variant -->
