# Contributing

This page summarises the repo rules for the **application** checkout. seh (agents, config, PRD, task files, lessons) lives in the workspace next to this repo: read [`AGENTS.md`](../../../projects/se-harness-desktop/AGENTS.md) in `projects/se-harness-desktop/` and the workspace [`AGENTS.md`](../../../AGENTS.md). If those differ from this page, they win.

## Workflow

- Branches: work goes through PRs. `dev` is the working branch; PRs from `dev` into `main` publish a version (`AGENTS.md`, Versioning). Base branch name: `harness.config.json` (`agents.baseBranch`).
- Protected rules on `main` and `dev` (no direct push, PR review) are set in GitHub, not in the repo (see [Release](release.md)).
- seh git scripts do no rebase, reset or force, and seh does not merge PRs; a human merges on GitHub (`AGENTS.md`, Git).

## seh workflow

Agent-driven work uses seh from the **workspace root** (one directory above this repo). Config: `.seh/scripts/config --project se-harness-desktop`. Generated host files (`.claude/`, `.omp/`, …) are only there — not in this checkout.

- Task files and PRD: `projects/se-harness-desktop/docs/` (files tracker when no external tracker).
- Pre-v1 discovery archive: `projects/se-harness-desktop/docs/archive/brainstorming-pre-v1/` (not in this checkout).
- Lessons: `projects/se-harness-desktop/docs/lessons/LESSONS.md`.

If you are not using seh, you can still follow the rules below. The version and changelog rules apply to any change.

## Versions and changelog

Shipped paths: `src/`, `resources/`, `package.json`. Anything under `dist/` is gitignored build output (`AGENTS.md`, Versioning).

- A change under a shipped path bumps the version in the same change: `package.json` `version`, mirrored in `package-lock.json`.
- Changes outside shipped paths (docs, tests, tooling, CI) do not bump the version.
- Patch (fix or copy, no new or removed behaviour or config key): bump without asking.
- Minor (new behaviour or config key, backward compatible) and major (removed or changed behaviour or key): propose the level first and wait for approval (`AGENTS.md`).
- Every bump extends the matching changelog entry in Keep a Changelog form (Added, Changed, Fixed, Removed). The file is [`CHANGELOG.md`](../../../projects/se-harness-desktop/CHANGELOG.md) in `projects/se-harness-desktop/` (seh workspace artifacts, not this repo). One entry per unreleased version. A shipped change without a changelog line is not finished.
- Tags: after a `dev` to `main` PR merges, tag the merge commit on `main` as `v<version>`. Do not tag PRs into `dev`. Run `git fetch origin --tags` before checking whether a version is tagged. Release steps are in [Release](release.md).

## Tests

Rules for tests are in `AGENTS.md` (section "Tests") and summarised in [Testing](testing.md).

## Docs

- User pages and developer pages are in `docs/guide/`. The index is [Guide index](index.md).
- UI rules (canonical): [`projects/se-harness-desktop/docs/designs/rules/`](../../../projects/se-harness-desktop/docs/designs/rules/) and [`ux-conventions.md`](../../../projects/se-harness-desktop/docs/designs/ux-conventions.md). After edits, run `.seh/scripts/sync-design-rules` from the workspace root.
- The product requirements are in [`docs/prd.md`](../../../projects/se-harness-desktop/docs/prd.md).
- Changes to docs do not bump the version (see above).
