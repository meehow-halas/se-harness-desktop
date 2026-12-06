# Contributing

This page summarises the repo rules. The full rules are in [`AGENTS.md`](../../AGENTS.md) and [`CLAUDE.md`](../../CLAUDE.md). If they differ from this page, they win.

## Workflow

- Branches: work goes through PRs. `dev` is the working branch; PRs from `dev` into `main` publish a version (`AGENTS.md`, Versioning). Base branch name: `harness.config.json` (`agents.baseBranch`).
- Protected rules on `main` and `dev` (no direct push, PR review) are set in GitHub, not in the repo (see [Release](release.md)).
- seh git scripts do no rebase, reset or force, and seh does not merge PRs; a human merges on GitHub (`AGENTS.md`, Git).

## seh workflow

The repo uses **seh** for agent-driven work (`AGENTS.md`, `harness.config.json`).

- Agent files are generated. The live skill and agent copies under `.claude/`, `.cursor/`, `.codex/`, `.opencode/`, `.agents/` are written by seh. Do not hand-edit them. Read `AGENTS.md` for the roles and skills.
- Feature and bug work uses file-tracker artifacts (`docs/features/`, `docs/prompt/`, `docs/feature-log/`) when `agents.tracker` is absent (`AGENTS.md`, Tracker).
- Project lessons: `AGENTS.md` links `docs/lessons/LESSONS.md`. That file is not present in this checkout.

If you are not using seh, you can still follow the rules below. The version and changelog rules apply to any change.

## Versions and changelog

Shipped paths: `src/`, `resources/`, `package.json`. Anything under `dist/` is gitignored build output (`AGENTS.md`, Versioning).

- A change under a shipped path bumps the version in the same change: `package.json` `version`, mirrored in `package-lock.json`.
- Changes outside shipped paths (docs, tests, tooling, CI) do not bump the version.
- Patch (fix or copy, no new or removed behaviour or config key): bump without asking.
- Minor (new behaviour or config key, backward compatible) and major (removed or changed behaviour or key): propose the level first and wait for approval (`AGENTS.md`).
- Every bump extends the matching `CHANGELOG.md` entry in Keep a Changelog form (Added, Changed, Fixed, Removed). One entry per unreleased version. A shipped change without a changelog line is not finished.
- Tags: after a `dev` to `main` PR merges, tag the merge commit on `main` as `v<version>`. Do not tag PRs into `dev`. Run `git fetch origin --tags` before checking whether a version is tagged. Release steps are in [Release](release.md).

## Tests

Rules for tests are in `AGENTS.md` (section "Tests") and summarised in [Testing](testing.md).

## Docs

- User pages and developer pages are in `docs/guide/`. The index is [Guide index](index.md).
- The product requirements are in [`docs/prd.md`](../prd.md).
- Changes to docs do not bump the version (see above).
