---
id: 027-public-release-workflow-and-pre-public-repository-audit
title: Public release workflow and pre-public repository audit
status: implemented
type: feature
depends: []
relates: []
tracker:
ui: false
---

# Public release workflow and pre-public repository audit

## Abstract

The repository will become public so testers can download installers from GitHub Releases without a GitHub account. Today CI only packages on pull requests to main and keeps no artifacts. This task adds a tag-triggered release workflow that builds the macOS arm64 dmg and Linux x64 AppImage and deb and attaches them to a GitHub Release, a CODEOWNERS file, a manual checklist for rulesets and Actions settings, and a documented history audit to run before the visibility switch.

## Requirements

- R1 `.github/workflows/release.yml` triggers on `push` of tags matching `v*` and on `workflow_dispatch` (input: existing tag name). No `pull_request` or branch `push` trigger.
- R2 Top-level `permissions: contents: read`. Build jobs keep read-only. Exactly one job (release) has `contents: write`; no job requests any other write scope.
- R3 Build matrix: macOS arm64 runs `npm run dist:mac:dmg`, Linux x64 runs `npm run dist:linux`, both with electron-builder publishing disabled (`--publish never`), after `npm ci`, `npm run check:electron-dist`, `npm test`, and the same packaged checks and PTY smoke tests as `.github/workflows/package.yml`.
- R4 The workflow fails before building when the tag is not `v` + `package.json` `version`.
- R5 Build jobs upload the dmg, AppImage and deb from `release/` as workflow artifacts; the release job downloads them, writes `SHA256SUMS.txt`, and creates the GitHub Release for the tag with these files using the preinstalled `gh` CLI. Asset names are the file names electron-builder writes (GitHub replaces spaces with dots).
- R6 The release is marked prerelease while the major version is 0. Re-running for a tag that already has a release fails, it does not overwrite assets.
- R7 `.github/CODEOWNERS` with `* @meehow-halas`.
- R8 `docs/release.md`: release steps (tag after the dev->main merge, per CLAUDE.md), manual GitHub settings checklist, pre-public audit commands with expected clean results.
- R9 `docs/install.md` points testers at the GitHub Releases page and the asset names as they appear there.

## Acceptance criteria

- AC1 `release.yml` parses as YAML and passes `actionlint` with no findings.
- AC2 `on:` keys are exactly `push` (tags `v*`, no branches) and `workflow_dispatch`.
- AC3 Top-level permissions are `contents: read`; the release job is the only job with any `write` permission, and it has only `contents: write`.
- AC4 Every third-party (non `actions/*`) action is pinned to a full commit SHA; none is needed if `gh` is used.
- AC5 A tag whose version differs from `package.json` fails the run before any build step.
- AC6 A run on a test tag (in a fork or before going public, deleted afterwards) produces a prerelease whose assets are one `*-arm64.dmg`, one `*.AppImage`, one `*_amd64.deb`, and `SHA256SUMS.txt`, and `sha256sum -c` passes on the downloaded files.
- AC7 `.github/CODEOWNERS` exists and GitHub shows no CODEOWNERS errors for it.
- AC8 `docs/release.md` contains the settings checklist and the audit commands of the Architectural decisions; `docs/install.md` links the Releases page.
- AC9 No file under `src/`, `resources/` or `package.json` changes; `.github/workflows/package.yml` and `docs/prd.md` are unchanged; no version bump.

## Architectural decisions

- Separate build and release jobs so write permission exists only in the job that publishes; artifacts pass between them via `actions/upload-artifact` / `actions/download-artifact`.
- `gh release create` instead of a third-party release action: no new dependency, nothing to pin.
- `--publish never` on the electron-builder call: `publish: null` stays in `package.json`, and electron-builder must never publish on its own when it sees a tag and `GITHUB_TOKEN`.
- Manual GitHub settings (not automated): rulesets on main and dev (no direct push, PR required, 1 approval, no bypass incl. owner, block force-push and deletion, require Code Owners review); tag ruleset `v*` (only owner creates; block update and deletion); Actions: require approval for all outside collaborators, default `GITHUB_TOKEN` read-only, Actions may not create or approve PRs; secret scanning and push protection on after going public.
- Pre-public audit is manual commands in `docs/release.md`, run once before switching visibility:
  - `gitleaks git --log-opts="--all" --redact -v .` (gitleaks >= 8.19; older: `gitleaks detect --log-opts="--all" --redact -v`) — expected: no leaks.
  - `git log --all --oneline -- harness.credentials.local.json .claude/settings.local.json .env '*.env' '**/.DS_Store' .DS_Store` — expected: empty.
  - `git log --all -p -G '/(Users|home)/[^/ ]+/' --format='%h %s'` and `git grep -nE '/(Users|home)/[^/ ]+/' $(git rev-list --all) -- .` scoped to text — expected: none, or each hit reviewed.
  - Any finding stops the switch; history rewrite is destructive and is a separate decision, not part of this task.
- Follow-ups (out of scope): Developer ID signing and notarization, Intel / universal mac build, electron-updater auto-update.
