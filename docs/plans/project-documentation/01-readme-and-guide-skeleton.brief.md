# Brief — stage 01: README and guide skeleton

You are an executor without the _mapit skill. Work only from this brief and the spec below.

Repo: /Users/michal.halas@stxnext.pl/projects/se-harness-desktop
Spec: docs/plans/project-documentation/01-readme-and-guide-skeleton.md (read it; full text below is the same).
Context: `docs/prd.md` is the product source. Do not edit it.

Do:
1. Set status: in `docs/plans/project-documentation/README.md`, the Status cell of row 01 → `in progress`. First action.
2. `git mv docs/install.md docs/guide/install.md`; `git mv docs/release.md docs/guide/release.md`; fix relative links inside them.
3. Create `README.md` at root per the spec (first line `# se-harness-desktop`).
4. Create `docs/guide/index.md` linking all guide pages (stage 02/03 pages may be listed as planned).
5. Update `.github/workflows/release.yml` line ~172: `docs/install.md` → `docs/guide/install.md`.
6. Run the acceptance checks; paste real output.

Do not: bump versions, edit CHANGELOG.md, edit docs/prd.md, edit app code, commit, push, or touch `.env`.
Do not set the status to `done` or `gaps`: the orchestrator does that.

Definition of done: all acceptance criteria in the spec met with evidence (`path:line`).

Report format: changed files; check commands with their real output; each criterion met / not met with evidence.

## Spec (copy)

Goal: Create the root README with the essentials, create `docs/guide/` with an index, and move `install.md` and `release.md` into it, keeping every link working.

Scope in:
- New root `README.md` (first heading = project name, `se-harness-desktop`).
- New `docs/guide/index.md` listing every guide page (pages not yet written may be listed as planned in stage 02/03; the index is finished in stage 03).
- `git mv docs/install.md docs/guide/install.md` and `git mv docs/release.md docs/guide/release.md`; fix relative links inside them.
- Update `.github/workflows/release.yml:172` (`docs/install.md` → `docs/guide/install.md`).

Scope out: writing user and developer guide pages; app code; `package.json` version; `CHANGELOG.md`; `docs/prd.md`; historic references in `CHANGELOG.md` and `docs/archive/`.

README content (essentials only, each item links to a guide page):
- What the app is (one paragraph, from `docs/prd.md` Purpose).
- Requirements: macOS arm64 or Linux x64, system tmux >= 3.4 (from `docs/prd.md` Constraints).
- Install: short, link to `docs/guide/install.md`, and a direct link to the latest stable release page `https://github.com/meehow-halas/se-harness-desktop/releases/latest` (no file names: asset names contain the version).
- Quick start: 3–5 steps to first session.
- Key features: bullet list from `docs/prd.md` Scope, each linked to its guide page.
- Documentation index: link to `docs/guide/index.md` and `docs/prd.md`.
- Development: short, link to `docs/guide/development.md`.
- License/status line only if stated in the repo; otherwise omit.

Acceptance criteria:
- [ ] `README.md` exists at repo root; first line `# se-harness-desktop`.
- [ ] README has the sections above; detail only via links.
- [ ] `docs/guide/index.md` exists and links every guide page.
- [ ] `docs/guide/install.md` and `docs/guide/release.md` exist; `docs/install.md` and `docs/release.md` do not.
- [ ] `docs/prd.md` unchanged (`git diff --stat -- docs/prd.md` empty).
- [ ] `.github/workflows/release.yml` release-notes text points to `docs/guide/install.md`.
- [ ] `git grep -n "docs/install.md\|docs/release.md"` returns only `CHANGELOG.md` and `docs/archive/` lines.
- [ ] Every relative link in `README.md`, `docs/guide/index.md`, `docs/guide/install.md`, `docs/guide/release.md` resolves (or is a page marked planned in the index).
- [ ] No version bump; no CHANGELOG change.

Verification: the grep above; a link check over the four files (each `](...)` target exists); `git status` shows only expected files.
