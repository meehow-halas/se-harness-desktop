---
group: general
topic: verification
---

# Verification

## Rule

- Never run a live check of the app on your own: no app or Electron window, no screenshots, no live agent CLI. Propose one only while planning, at the smallest scope, and run it only after the user accepts it (see **Live app testing** in `AGENTS.md`). The recipes below that launch something apply only then.
- To reproduce a test that fails only in full runs, loop that test file while several processes create and delete files, and compare failure counts before and after the fix.
- To check renderer layout (truncation, sizes, chips) without running the app, load static markup with the app's stylesheets in a hidden Electron window, measure element widths and capture a screenshot.
- To check a component's layout together with its keyboard behaviour, bundle the real component with the app's stylesheets and a stub of its preload API, load it in a hidden Electron window, press keys with `webContents.sendInputEvent`, and read the focused element, sizes and a screenshot.
- When checking focus in a hidden Electron window, turn on focus emulation first (`webContents.debugger.attach()`, then `Emulation.setFocusEmulationEnabled`).
- To check the layout of a state that is hard to reach in the running app, write the `innerHTML` of the real component from its DOM test to a file, load it with the app's stylesheets in a hidden Electron window at each width, then measure the elements and capture a screenshot.
- To check what an agent CLI does with inserted text, run the real CLI in a private tmux server with its own config directory, a dummy API key and an unreachable API URL, paste the text, submit it, and look for marker strings from the files in the session transcript.
- To click through the packaged desktop app without touching the user's data, launch its binary with its own `--user-data-dir`, a private tmux server name and `--remote-debugging-port`, drive it over CDP against a throwaway project, then stop only the processes you started.
- To click through the app when packaging is not what is being checked, run `electron .` on a fresh build with its own `--user-data-dir`, a private tmux server name and `--remote-debugging-port`, drive it over CDP against a throwaway project, then stop only the processes you started.

## Why

- Live checks and screenshots ran too often and used a large number of tokens.
- The test passes when run alone, and CPU load by itself may not trigger the failure.
- jsdom has no layout, so DOM tests cannot prove truncation or sizes.
- Static markup has no behaviour, and synthetic DOM key events skip the browser's own focus and Tab handling.
- An unfocused window moves `activeElement` but sends no `focusin`, so focus handling looks broken or goes untested.
- The DOM test already puts the real component in that state with real handlers and data, so no separate bundle with stubs is needed; static markup does not check clicks or focus.
- The CLI resolves attachments before it calls the API, so the transcript shows what was attached, with no cost and no change to the user's config.
- The tmux server name is shared by default, so a separate data directory alone does not isolate sessions.
- The dev build runs the same code without the packaging step; packaging problems still need the packaged app.

## In this project

- Bundle with `esbuild` (alias `react` and `react-dom` to `node_modules`), stub `window.seh`, and import `tokens.css`, `base.css`, `controls.css`, `app.css` and the view's own sheet from `src/renderer/styles/`. Keep the harness outside the repo.
- Dump from a DOM test: add a temporary `it` to the `tests/renderer/*.dom.test.ts` that writes `container.innerHTML`, run it with `npx vitest run <file> -t <name>`, then restore the test file. Keep the Electron script outside the repo.
- Claude Code: `CLAUDE_CONFIG_DIR`, `ANTHROPIC_BASE_URL=http://127.0.0.1:9`. omp: a separate `HOME` and `--session-dir`. Build the pasted text with the real `insertedPathText`.
- Packaged app: `npm run dist:mac`, then `check:packaged` and `smoke:packaged`. Start `release/mac-arm64/SE Harness.app/Contents/MacOS/SE Harness` with `SEH_TMUX_SOCKET=<name>`; keep the data directory outside the repo and its path short (it holds a unix socket).
- Dev build: `npm run build`, then `SEH_TMUX_SOCKET=<name> node_modules/.bin/electron . --user-data-dir=<dir> --remote-debugging-port=<port>`; afterwards `tmux -L <name> kill-server`.
- Drive it: `window.seh` through `Runtime.evaluate`, keys and mouse through `Input.dispatch*`, screen reader names through `Accessibility.getFullAXTree`.

## Evidence

- User, 2026-12-28: background testing of the app with screenshots is unacceptable without acceptance; it happens too often and uses a lot of tokens.
- Task 090 — 0 of 100 watch events lost without file churn, 4 of 60 lost with it.
- Task 095 — palette worktree row: folder 211 px of a 544 px row, chips whole, confirmed by screenshot.
- Task 104 — Changes header at 320, 420 and 650 px: found a cut search focus ring, a header that shrank under a long list and labels 2 px out of line, none of which jsdom can show.
- Task 107 — focus kept after a control goes away failed in the hidden window until emulation was on; then it showed a real bug with an open menu that jsdom had passed.
- Task 105 — eight reference forms checked in Claude Code 2.1.357 and omp 19.8.9.
- Task 111 — the Tasks tab of a seh directory clicked through in the packaged app; review had rejected "it would run on real data" as a reason to skip it.
- Task 112 — task actions, "Run in new session" and the session notice at 320 and 520 px from the DOM of the real component, nothing clipped.
- Task 113 — Changes, Files, Worktrees, the Terminal list and the palette of a seh directory clicked through in the dev build.
