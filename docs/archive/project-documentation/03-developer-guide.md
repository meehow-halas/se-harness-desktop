# 03 — Developer guide pages and final link check

Goal: Write the developer-facing guide pages, finish the guide index, and check every link from README and guide.

Scope in (pages under `docs/guide/`, English):
- `development.md` — prerequisites (Node, npm, system tmux >= 3.4), `npm install` (postinstall, electron rebuild), dev run (`npm run dev:renderer`, `npm start`), typecheck, build, packaging scripts (`dist:mac`, `dist:linux`), check/smoke scripts. Commands taken from `package.json` `scripts`.
- `architecture.md` — main process vs renderer vs preload (`src/main`, `src/renderer`, `src/preload`, `src/shared`), SQLite store (`src/main/db`), session backend, status adapters (`src/main/status`, `resources/adapters`, `resources/status`), usage/pricing (`src/main/usage`, `resources/pricing`), notifications, orchestration, the `sehd` binary in `resources/bin`.
- `testing.md` — Vitest (`vitest.config.mts`, `tests/`), how to run one file, where tests live.
- `contributing.md` — repo conventions from `AGENTS.md`: seh workflow (what it is, that agent files are generated), CHANGELOG and version rules for shipped paths (`src/`, `resources/`, `package.json`), `docs/backlog` usage if stated. Only what the repo states.
- `release.md` stays as moved in stage 01; add a link to it from `development.md`.

Scope out:
- User pages (stage 02).
- Changing app code, `package.json`, or workflows (except fixes to broken links).
- Duplicating `AGENTS.md`: `contributing.md` summarises and links it.

Decisions:
- Q1: developer pages separate from user pages.
- Q2: English.

Method:
- Commands copied from `package.json`; do not invent scripts.
- Architecture from directory layout and imports, not from memory.
- Mark anything not confirmed as `Unverified`.

Acceptance criteria:
- [ ] `development.md`, `architecture.md`, `testing.md`, `contributing.md` exist under `docs/guide/`.
- [ ] Every `npm run <script>` named in the guide exists in `package.json` `scripts`.
- [ ] `docs/guide/index.md` links every page in `docs/guide/` (user and developer) and `docs/prd.md`.
- [ ] `README.md` links the guide index and `development.md`.
- [ ] Link check passes: every relative link in `README.md` and `docs/guide/*.md` resolves to an existing file.
- [ ] No broken anchors introduced (anchors checked where used).
- [ ] `AGENTS.md` not edited.
- [ ] No version bump, no CHANGELOG change.

Verification:
- `node -e` or grep script that extracts `](...)` links from README and `docs/guide/*.md` and checks each target exists; output pasted into the report.
- For each `npm run X` in the docs: `node -e "console.log(Object.keys(require('./package.json').scripts))"` contains X.
- Report: link check output, script check output.

Files / materials:
- `docs/guide/development.md`, `architecture.md`, `testing.md`, `contributing.md` (new); `docs/guide/index.md` (update); `README.md` (update links only); `package.json` (read); `AGENTS.md` (read); `vitest.config.mts`, `tests/` (read); `src/` (read).

Depends on: 02 (done).
