# Release

Installers are published as GitHub Releases by `.github/workflows/release.yml`. Build jobs (read-only) produce the macOS arm64 dmg and the Linux x64 and arm64 debs. Each Linux job runs the same steps as the package workflow, from one shared composite action (`.github/actions/linux-package`): build the deb with `--publish never`, executables check, `check:deb` with the expected architecture, smoke from the unpacked directory (`--no-sandbox`), install the deb, smoke from the installed app with the sandbox on. A failing build job means no release: the `release` job needs all of them. The `release` job is the only job with `contents: write`; it writes `SHA256SUMS.txt` and creates the release.

## Release steps

1. Merge `dev` into `main` through a PR (per `CLAUDE.md`).
2. Check out `main` and pull it, then run a dry run of the release script:

   ```bash
   git checkout main
   git pull --ff-only origin main
   node scripts/release-tag.mjs --dry-run
   ```

   The dry run prints the version, tag and commit. It changes nothing. A `BLOCKED:` line says what to fix before tagging.

3. Run it for real. It asks you to confirm, then creates and pushes `v<version>` and follows the `release` workflow run until it ends:

   ```bash
   node scripts/release-tag.mjs
   ```

   Or, from Claude Code, use the `/release` skill (it does the dry run first and asks before pushing).

4. The tag push starts the `release` workflow. It fails before any build if the tag is not `v` + `package.json` `version`.
5. When the run finishes, the script lists the release assets. Check the Releases page. While the major version is `0`, the release is marked prerelease.

Manual fallback (if the script is not available):

   ```bash
   git fetch origin --tags
   git tag v<version> <merge-commit-sha-on-main>
   git push origin v<version>
   ```

To rebuild a tag that has no release yet, run the `release` workflow manually (`workflow_dispatch`) with the tag name. If the tag already has a release, the workflow fails rather than overwrite it. Delete that release by hand first, then rerun.

A tag that already has a release fails the run. It never overwrites assets. Deleting a release or a tag is a separate decision and is done by hand.

## Asset names

GitHub replaces spaces with dots in asset names. The workflow renames the files to these names before writing `SHA256SUMS.txt`:

- `SE.Harness-<version>-arm64.dmg`
- `se-harness-desktop_<version>_amd64.deb`
- `se-harness-desktop_<version>_arm64.deb`
- `SHA256SUMS.txt`

The `release` job requires exactly one of each installer and writes `SHA256SUMS.txt` over the three. The AppImage was dropped (064); the `v0.5.0` and `v0.11.1` prereleases still have one.

Check a download with `sha256sum -c SHA256SUMS.txt` (Linux) or `shasum -a 256 -c SHA256SUMS.txt` (macOS).

## GitHub settings checklist (manual)

Set these in the GitHub UI. They are not automated.

- Rulesets on `main` and `dev`: no direct push, PR required, 1 approval, no bypass (including the owner), block force-push and deletion, require Code Owners review.
- Tag ruleset `v*`: only the owner can create tags; block update and deletion.
- Actions: require approval for all outside collaborators; default `GITHUB_TOKEN` permissions read-only; Actions may not create or approve pull requests.
- After going public: secret scanning and push protection on.

## Pre-public audit

Run once before switching the repository to public. Any finding stops the switch. A history rewrite is destructive and is a separate decision, not part of this audit.

1. Secrets in history (gitleaks >= 8.19; for older versions use `gitleaks detect --log-opts="--all" --redact -v .`):

   ```bash
   gitleaks git --log-opts="--all" --redact -v .
   ```

   Expected: no leaks.

2. Local config and OS files in any commit. Expected: empty output.

   ```bash
   git log --all --oneline -- harness.credentials.local.json .claude/settings.local.json .env '*.env' '**/.DS_Store' .DS_Store
   ```

3. Absolute home paths in history. Expected: none, or each hit reviewed.

   ```bash
   git log --all -p -G '/(Users|home)/[^/ ]+/' --format='%h %s'
   ```

4. Absolute home paths in tracked text files at any commit. Expected: none, or each hit reviewed.

   ```bash
   git rev-list --all | while read -r c; do git grep -InE '/(Users|home)/[^/ ]+/' "$c" -- .; done
   ```
