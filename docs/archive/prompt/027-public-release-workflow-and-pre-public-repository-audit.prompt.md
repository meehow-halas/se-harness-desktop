# Implementation prompt

Spec: `docs/features/027-public-release-workflow-and-pre-public-repository-audit.feature.md`. The Implementer writes their own plan.

## Goal

A `v<version>` tag on main (or a manual dispatch for an existing tag) produces a GitHub prerelease with the macOS arm64 dmg, Linux x64 AppImage and deb, and `SHA256SUMS.txt`. Write permission exists only in the release job. CODEOWNERS, the manual settings checklist and the pre-public audit commands are in the repo.

## Order

1. `.github/workflows/release.yml`: trigger, top-level read-only permissions, tag/version check, build matrix mirroring the build and check steps of `.github/workflows/package.yml`, artifact upload.
2. Release job: download artifacts, `SHA256SUMS.txt`, `gh release create --prerelease` (fail if the release exists), `contents: write` only here.
3. `.github/CODEOWNERS`.
4. `docs/release.md` (release steps, GitHub settings checklist, audit commands) and the Releases link in `docs/install.md`.
5. Validate with `actionlint` locally (tool, not a repo dependency). The live run on a test tag (AC6) is a manual check by the user; report it as pending if not run.

## New dependencies

None in the repo. `actionlint` and `gitleaks` are local tools for validation and the audit, not installed by the project.

## Existing code to reuse

- `.github/workflows/package.yml` — runner images, Node 22, system deps (tmux, xvfb, libfuse2), check and smoke steps and their paths.
- `package.json` scripts `dist:mac:dmg`, `dist:linux`, `check:electron-dist`, `check:packaged`, `smoke:packaged`; pass `--publish never` through npm (`npm run dist:linux -- --publish never`).
- `docs/install.md` — current install steps and asset names.

## What not to change

- `src/`, `resources/`, `package.json`, `package-lock.json` — no shipped change, no version bump.
- `.github/workflows/package.yml` — stays the PR check.
- `docs/prd.md` — PRD update is a separate `/_scopeit` run.
- `build.publish: null` in `package.json`.
- Git history — the audit only reports; any rewrite is a separate decision.
