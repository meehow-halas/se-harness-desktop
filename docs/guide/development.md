# Development

Set up a checkout, run the app, and build it. Commands are the scripts in `package.json` `scripts`.

## Prerequisites

- Node.js 22 (CI uses `node-version: 22`, see `.github/workflows/package.yml`). Local minimum: Unverified (no `engines` field in `package.json`).
- npm (`package-lock.json` is committed; CI uses `npm ci`).
- System tmux 3.4 or newer. The app refuses to start sessions below 3.4 (`src/main/harness/versions.ts`, `src/main/harness/service.ts`).
  - macOS: `brew install tmux`
  - Linux (CI): `sudo apt-get install -y tmux`
- macOS (arm64) or Linux (x64). Windows is out of v1 (`README.md`).

## Install

```bash
npm install
```

`npm install` runs two postinstall steps (`package.json` `scripts.postinstall`):

1. `node node_modules/electron/install.js` downloads the Electron binary. If it did not complete, `npm run check:electron-dist` fails (CI runs it right after `npm ci`).
2. `node scripts/fix-spawn-helper.mjs` fixes the `node-pty` spawn helper permissions.

`better-sqlite3` is a native module. If it does not load under Electron, rebuild it for the Electron version:

```bash
npm run rebuild:electron
```

(`electron-rebuild -f -w better-sqlite3`.) When it is needed: Unverified.

## Run in development

The app is Electron with a React renderer built by Vite.

- `npm run dev:renderer` starts the Vite dev server for `src/renderer` (`vite.config.mts`, default port not set, Vite default 5173 assumed: Unverified).
- `npm start` runs `npm run build` and then `electron .`. The main window loads `dist/renderer/index.html` from disk (`src/main/main.ts`, `win.loadFile`), not from the dev server. So `npm start` is the way to run the app against the current source; `dev:renderer` alone does not feed the Electron window (Unverified: no dev-server URL is used in `src/main`).

## Build and typecheck

```bash
npm run typecheck   # tsc for tsconfig.main.json and tsconfig.renderer.json, no emit
npm run build       # tsc -p tsconfig.main.json, then scripts/build-preload.mjs, then vite build
```

Build output: `dist/main/` and `dist/preload/preload.js` (esbuild bundle of `src/preload/preload.ts`), `dist/renderer/` (Vite). `dist/` is gitignored.

## Tests

```bash
npm test
```

Runs `vitest run`. See [Testing](testing.md).

## Packaging

Packaging uses electron-builder (`build` block in `package.json`). Output goes to `release/`.

| Script | What it does |
|--------|--------------|
| `npm run dist:mac` | Build, then macOS arm64 `--dir` (unpacked app, no installer). |
| `npm run dist:mac:dmg` | Build, then macOS arm64 DMG. |
| `npm run dist:linux` | Build, then a Linux deb for the host architecture. |
| `npm run install:app` | Build for this OS and install it ([Install](install.md#from-a-source-checkout)). |

Extra arguments go after `--`, for example `npm run dist:linux -- --publish never` (as CI does).

## Packaged-app checks

These run against an output of a packaging script. CI runs them in `.github/workflows/package.yml` (and `release.yml`).

| Script | Usage | What it checks |
|--------|-------|----------------|
| `npm run check:electron-dist` | none | Electron binary download completed after install. |
| `npm run check:packaged` | `-- <path/to/app.asar.unpacked>` | `spawn-helper` and the `sehd-hook` and `sehd` helpers are present and executable. |
| `npm run smoke:packaged` | `-- <path/to/packed/executable> [electron args]` | Runs the packed app in packaging-smoke mode (a PTY inside the packed app) and exits with its code. On Linux CI: `xvfb-run -a ... --no-sandbox`. |

Example (macOS, after `npm run dist:mac`):

```bash
npm run check:packaged -- "release/mac-arm64/SE Harness.app/Contents/Resources/app.asar.unpacked"
npm run smoke:packaged -- "release/mac-arm64/SE Harness.app/Contents/MacOS/SE Harness"
```

## Release

Tagging and publishing a release is documented in [Release](release.md).

## Where next

- [Architecture](architecture.md) for the process layout.
- [Testing](testing.md) for running tests.
- [Contributing](contributing.md) for workflow and version rules.
