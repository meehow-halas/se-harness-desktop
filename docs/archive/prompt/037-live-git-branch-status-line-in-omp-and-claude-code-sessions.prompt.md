# Implementation prompt

## Goal

omp and Claude Code sessions started by the app show `⑂ <name>` (or `⑂ detached <sha7>`) in a muted colour for the session's project. The line updates after a checkout made in another shell, with no user message. In omp sessions the app starts, omp's own git footer segment is hidden through a per-run `--config` overlay. Spec: `docs/features/037-live-git-branch-status-line-in-omp-and-claude-code-sessions.feature.md`.

The first round (branch line, watcher, Claude refresh) is already in the working tree. This round changes the text and colour and adds the omp overlay.

## Order

1. Text and colour in both places: `⑂ <name>` / `⑂ detached <sha7>`; omp through the hook context's theme when present, plain otherwise; Claude helper with SGR 2 and reset. Update the existing tests' expected text; do not drop cases.
2. omp overlay: read the effective `statusLine.leftSegments`, `statusLine.rightSegments`, `statusLine.showHookStatus` with the session's omp command, env and project cwd (2 s timeout); build the overlay (lists containing `git`, without `git`, order kept); write it content-named under `userData`; add `--config=<path>` to the omp args. Tests: run the arg / overlay builder with a fake omp command (an external-boundary stub that prints JSON), with a list that is not omp's default, and with the no-git, `showHookStatus: false`, failing, timing-out and malformed cases.
3. Live check in omp 19.4.8: footer without git segment and the user's other segments in order; `~/.omp/agent/config.yml` unchanged; resume of an omp session still starts. Claude Code 2.1.339: dim line, update after checkout.

## Things to verify (not confirmed)

- Whether the 19.4.8 hook context has a theme API (for example `ctx.ui.theme.fg('dim', text)` or a `muted` colour) and whether `setStatus` renders it.
- That a `--config` overlay wins over the project layer (`<cwd>/.omp`) as well as the global one.
- That `--config` and `--hook` work together in one run, and that `--prepaint` being skipped with an overlay (omp `--help`) causes no visible problem.
- How a session's omp command is resolved from its harness profile (custom path, wrapper), so the read uses the same binary and env (`OMP_PROFILE`).
- Where launch args are built (`src/main/main.ts:315`, `harnessHookArgs` is synchronous) and how resume (036) reruns the command, so the overlay file exists then.

## New dependencies

None. No YAML library: the overlay holds two flat keys and can be written as JSON-compatible YAML flow lists. The omp module uses node built-ins only. The sh helper must not need `jq`.

## Existing code to reuse

- `resources/status/omp-hook.ts` — the hook module, `branchLine`, `startBranchWatch`, `fieldsOf`, `isSubagent`.
- `src/main/status/harnessArgs.ts` — `harnessHookArgs`, `claudeSettingsJson`, `shellQuote`, `ompHookModulePath`.
- `resources/status/claude-statusline.sh` — the 013/037 helper.
- `src/main/usage/userStatusline.ts` — the user's command (read-only).
- `tests/main/ompHook.test.ts`, `tests/main/statuslineArgs.test.ts` — extend these. Do not delete or weaken existing cases.

## What not to change

- `~/.omp`, a project's `.omp`, `~/.claude/settings.json` and any other user file: never written. `omp config set` is never called.
- The data and arguments the omp hook sends to `sehd-hook` for its existing events.
- The user's own Claude statusline output and its refresh behaviour (no `refreshInterval` when they have a command).
- Any omp setting other than the two segment lists.
- `asarUnpack` in `package.json` already covers `omp-hook.ts` and `claude-statusline.sh`. Do not move these files.
- Cursor launch arguments.
- Versioning: 0.11.0 is unreleased and has the `CHANGELOG.md` `[Unreleased]` entry for 037 (minor approved, Q4). Extend that entry; do not bump again.
