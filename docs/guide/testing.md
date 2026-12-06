# Testing

Tests use Vitest. Config: `vitest.config.mts`.

## Run

```bash
npm test                                   # all tests (vitest run)
npm test -- tests/main/sehdCli.test.ts     # one file
npm test -- -t "<test name>"               # one test by name
```

`npm test` is `vitest run` (`package.json` `scripts.test`). Arguments after `--` go to Vitest. The `-t` filter is standard Vitest CLI behaviour (Unverified in this repo).

## Config

From `vitest.config.mts`:

- `environment: 'node'` for all files.
- `include: ['tests/**/*.test.ts']`. Only `.test.ts` files under `tests/` run.
- Vite's renderer config (`vite.config.mts`) is separate and not used by tests.

Renderer tests with a `.dom.test.ts` suffix use a DOM. How the DOM is set up per file (for example jsdom, which is in `devDependencies`) is Unverified.

## Where tests live

| Directory | Covers (by file name) |
|-----------|-----------------------|
| `tests/main/` | Main process: DB migrations, stores, tmux and attach, status adapters and router and server, usage and pricing, orchestration, notifications, lifecycle, IPC, `sehd` and hook scripts (`sehdCli.test.ts`, `sehdHook.test.ts`). Uses `tests/main/fixtures/`. |
| `tests/renderer/` | Renderer logic and components (`*.test.ts` pure logic, `*.dom.test.ts` for DOM). |
| `tests/packaging/` | `packaged-checks.test.ts`: packaged-app checks. |

Count at time of writing: about 147 `*.test.ts` files (`find tests -name '*.test.ts'`).

## Writing tests

Project rules are in `AGENTS.md` (section "Tests"):

- Assert what a caller can observe: exit status, output, files, git refs, command argv. Do not assert that the source matches the implementation.
- Vary every input the contract reads, so a hardcoded default would fail.
- Stub only an external boundary. Exercise the real command or function.

Example import style: `import { ... } from '../../src/main/status/router'` (relative paths from `tests/<area>/`).

## Before a PR

CI runs `npm run check:electron-dist`, `npm test`, then the packaging and smoke steps (`.github/workflows/package.yml`). See [Development](development.md#packaged-app-checks).
