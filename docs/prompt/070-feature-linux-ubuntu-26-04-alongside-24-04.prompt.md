# Implementation prompt

## Goal

`package.yml` proves on every run that the one deb per architecture, built on Ubuntu 24.04, installs and runs sandboxed on Ubuntu 24.04 and 26.04 (x64 and arm64), and the user guide names both releases. Spec: `docs/features/070-feature-linux-ubuntu-26-04-alongside-24-04.feature.md`.

## Order

1. CI: add the two 26.04 jobs (R4) that consume the 24.04 deb of the same architecture from the same run, and the AppArmor profile check (R5) in every Linux job. Trigger a `workflow_dispatch` run on the branch; record the run id, the sha256 match and the AppArmor result in the log. Workflow runs need a push, which is off in config: ask the user before pushing.
2. Only if the 26.04 install fails on a dependency: adjust `build.deb.depends` (R3 exception), keep 24.04 green, rerun. If the AppArmor profile is not installed on 26.04: stop and report (R5).
3. Docs (R7) and the `CHANGELOG.md` `[Unreleased]` line.

## New dependencies

None. The 26.04 jobs use GitHub-hosted runners `ubuntu-26.04` and `ubuntu-26.04-arm` and the actions the workflow already uses (`actions/download-artifact` from the same family as `actions/upload-artifact@v4` if you pass the deb between jobs).

## Existing code to reuse

- `.github/workflows/package.yml` — the 24.04 Linux steps are the model for the 26.04 jobs; the deb already leaves the 24.04 job as `linux-deb-x64` / `linux-deb-arm64`.
- `scripts/check-deb.mjs`, `scripts/lib/deb-checks.mjs` — `check:deb` as is; no rule change is needed for R1 to R5.
- `scripts/smoke-packaged.mjs` — the same smoke for the unpacked files (with `--no-sandbox`) and the installed app (without).
- `node_modules/app-builder-lib/templates/linux/after-install.tpl` — read to see where the profile goes (`/etc/apparmor.d/${executable}`, here `se-harness`) and the "Skipping the installation" message.
- `docs/archive/features/064-feature-linux-deb-packaging-and-runtime-dependencies.feature.md` — R7, R8, Q1 to Q4: what the 24.04 jobs prove today.

## What not to change

- The macOS job, the 24.04 runners, the build host of the shipped deb, and the artifact names (R6).
- `build.deb.depends` in `package.json`, unless step 2's condition holds.
- The electron-builder after-install template and AppArmor profile; no custom after-install script.
- `.github/workflows/release.yml` (068), `docs/prd.md` (`/_scopeit`), and the specs, prompts and logs of 066, 067, 068.
- `package.json` `version`.
