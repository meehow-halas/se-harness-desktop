# Project documentation

Goal: Full project documentation. Root README gives the essentials and links to detailed pages in docs/guide/. Audience: app users and developers. Language: English.
Planning: complete
Source: conversation (2026-12-06)

## Stages
| NN | Stage | Executor | Status | Verification |
|----|-------|----------|--------|--------------|
| 01 | README and guide skeleton (move install/release) | agent | done | link check, git ls-files, grep for old paths |
| 02 | User guide pages | agent | done | every page checked against source, links resolve |
| 03 | Developer guide pages and final link check | agent | done | npm scripts match package.json, all links resolve |

## Decisions
- Q1: Audience = users + developers; README for both, guide split by topic (user pages, developer pages). (user choice)
- Q2: Language = English. (user choice; matches contentLanguage in harness.config.json)
- Q3: docs/install.md and docs/release.md move to docs/guide/. Only docs/prd.md stays in docs/. (user choice)
- Q4: Three stages: skeleton + moves, user guide, developer guide + link check. (user choice)
- Q5: README links the latest stable release page (`/releases/latest`), not file names; asset names carry the version. (user choice)

## Assumptions
- No root README.md exists today (verified: `ls` at repo root). Stage 01 creates it.
- docs/prd.md stays where it is: `harness.config.json` `agents.docs` points to it, and the seh `_scopeit` skill reads the first README heading as the project name, so the README's first heading must be the project name.
- `.github/workflows/release.yml:172` links `docs/install.md` in release notes. Stage 01 updates that link (CI file, not a shipped path; a docs-only change needs no version bump, per AGENTS.md).
- Historic references in `CHANGELOG.md` and `docs/archive/` are left as they are.
- Product behaviour in docs is taken from source code and `docs/prd.md`, not from memory. The user reviews the result after stage 03.
- Docs-only work: no version bump, no tests beyond link and command checks.
