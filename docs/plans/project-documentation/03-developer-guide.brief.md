# Brief — stage 03: developer guide and final link check

You are an executor without the _mapit skill. Work only from this brief and the spec below.

Repo: /Users/michal.halas@stxnext.pl/projects/se-harness-desktop
Spec: docs/plans/project-documentation/03-developer-guide.md (full text below).
Sources: package.json (scripts), AGENTS.md (read only), vitest.config.mts, tests/, src/, resources/, docs/guide/release.md (moved in stage 01).

Do:
1. Set status: in `docs/plans/project-documentation/README.md`, the Status cell of row 03 → `in progress`. First action.
2. Write `development.md`, `architecture.md`, `testing.md`, `contributing.md` under `docs/guide/`, English.
3. Add a link to `release.md` from `development.md`.
4. Update `docs/guide/index.md` to list every page in `docs/guide/` (user and developer) and `docs/prd.md`.
5. Update `README.md` links: guide index and `development.md`.
6. Run the link check and npm-script check; paste real output.

Do not: change app code, package.json, workflows, AGENTS.md; bump versions; edit CHANGELOG.md; commit, push, or touch `.env`. Do not invent scripts.
Do not set the status to `done` or `gaps`: the orchestrator does that.

Definition of done: all acceptance criteria met with evidence.

Report format: changed files; check commands with real output; each criterion met / not met with evidence.

## Spec (copy)

Goal: Write the developer-facing guide pages, finish the guide index, and check every link from README and guide.

Scope in (under `docs/guide/`, English):
- `development.md` — prerequisites (Node, npm, system tmux >= 3.4), `npm install` (postinstall, electron rebuild), dev run (`npm run dev:renderer`, `npm start`), typecheck, build, packaging scripts (`dist:mac`, `dist:linux`), check/smoke scripts. Commands from `package.json` `scripts`.
- `architecture.md` — main vs renderer vs preload (`src/main`, `src/renderer`, `src/preload`, `src/shared`), SQLite store (`src/main/db`), session backend, status adapters (`src/main/status`, `resources/adapters`, `resources/status`), usage/pricing (`src/main/usage`, `resources/pricing`), notifications, orchestration, the `sehd` binary in `resources/bin`.
- `testing.md` — Vitest (`vitest.config.mts`, `tests/`), how to run one file, where tests live.
- `contributing.md` — conventions from `AGENTS.md`: seh workflow (agent files are generated), CHANGELOG and version rules for shipped paths (`src/`, `resources/`, `package.json`). Only what the repo states; link AGENTS.md rather than duplicating it.
- `release.md` stays as moved in stage 01; link it from `development.md`.

Scope out: user pages; app code, package.json, workflows; duplicating AGENTS.md.

Method: commands copied from package.json; architecture from directory layout and imports; mark unconfirmed items `Unverified`.

Acceptance criteria:
- [ ] `development.md`, `architecture.md`, `testing.md`, `contributing.md` exist under `docs/guide/`.
- [ ] Every `npm run <script>` in the guide exists in `package.json` `scripts`.
- [ ] `docs/guide/index.md` links every page in `docs/guide/` and `docs/prd.md`.
- [ ] `README.md` links the guide index and `development.md`.
- [ ] Link check passes: every relative link in `README.md` and `docs/guide/*.md` resolves.
- [ ] No broken anchors (checked where used).
- [ ] `AGENTS.md` not edited.
- [ ] No version bump, no CHANGELOG change.

Verification: a link check (extract `](...)` targets from README and `docs/guide/*.md`, confirm each exists); script check (each `npm run X` in the guide is a key of package.json `scripts`). Paste both outputs.
