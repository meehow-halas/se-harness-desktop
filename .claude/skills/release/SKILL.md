---
name: release
description: Tag the release branch HEAD with the package.json version and push the tag to start the project's release workflow. Use when the user asks to release, publish a build, or tag a version after the release merge.
---

# release

Thin wrapper around `scripts/release-tag.mjs`. The script does all checks and the tag push; this skill runs it and reports.

## Settings

Read from `harness.config.json`, optional block:

```json
{ "release": { "branch": "main", "workflow": "release.yml" } }
```

Missing values default to `main` and `release.yml`. The version comes from `package.json` `version`; the tag is `v` + that version. Do not hardcode these in the skill.

## Steps

1. Confirm the user wants to tag now. The tag push starts a release, so do not run the script on your own initiative.
2. Run the dry run first and show its output:

   ```bash
   node scripts/release-tag.mjs --dry-run
   ```

3. If the dry run prints `BLOCKED:`, stop and report the line. Do not work around it (do not force, do not delete tags or releases yourself). Typical causes: not on the release branch, local branch differs from its origin, the tag already exists, or a release for it exists.
4. If the dry run passes, ask the user to confirm the branch, tag and commit it prints. Then run the script without `--dry-run`. It asks for `y` itself; answer it only with the user's confirmation.
5. The script follows the release workflow run and lists the release assets. Report the run result and asset names. If the run fails, report the failing job and say the tag stays on origin until the user deletes it.

## Rules

- Never bump the version here. Version bumps and changelog entries belong to the feature change that ships.
- Never create a PR. Never merge.
- Never delete a tag or a release without the user's explicit request.
