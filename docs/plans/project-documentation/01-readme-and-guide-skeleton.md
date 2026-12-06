# 01 — README and guide skeleton

Goal: Create the root README with the essentials, create `docs/guide/` with an index, and move `install.md` and `release.md` into it, keeping every link working.

Scope in:
- New root `README.md` (first heading = project name, `se-harness-desktop`).
- New `docs/guide/index.md` listing every guide page (pages not yet written may be listed as planned in stage 02/03; the index is finished in stage 03).
- `git mv docs/install.md docs/guide/install.md` and `git mv docs/release.md docs/guide/release.md`; fix relative links inside them.
- Update `.github/workflows/release.yml:172` (`docs/install.md` → `docs/guide/install.md`).

Scope out:
- Writing the user and developer guide pages (stages 02, 03).
- Application code, `package.json` version, `CHANGELOG.md` entries.
- `docs/prd.md` (stays in place, content unchanged).
- Historic references in `CHANGELOG.md` and `docs/archive/`.

Decisions:
- Q1: README serves users and developers; detail lives in docs/guide/.
- Q2: English.
- Q3: install.md and release.md move; prd.md stays.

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
- [ ] `README.md` exists at repo root; its first line is `# se-harness-desktop`.
- [ ] README has the sections above and fits on one screen of essentials, detail only via links.
- [ ] `docs/guide/index.md` exists and links every guide page.
- [ ] `docs/guide/install.md` and `docs/guide/release.md` exist; `docs/install.md` and `docs/release.md` do not.
- [ ] `docs/prd.md` unchanged (`git diff --stat -- docs/prd.md` empty).
- [ ] `.github/workflows/release.yml` release-notes text points to `docs/guide/install.md`.
- [ ] `git grep -n "docs/install.md\|docs/release.md"` returns only `CHANGELOG.md` and `docs/archive/` lines.
- [ ] Every relative link in `README.md`, `docs/guide/index.md`, `docs/guide/install.md`, `docs/guide/release.md` resolves to an existing file (or a page this stage lists as planned, marked in the index).
- [ ] No version bump in `package.json`; no `CHANGELOG.md` change.

Verification (docs only; no app tests):
- `git grep -n "docs/install.md\|docs/release.md"` output reviewed.
- Link check: script or grep over the four files; each `](...)` target exists.
- `git status` shows only the expected files.

Files / materials:
- `README.md` (new), `docs/guide/index.md` (new), `docs/guide/install.md` (moved), `docs/guide/release.md` (moved), `.github/workflows/release.yml`, `docs/prd.md` (read only).

Depends on: none.
