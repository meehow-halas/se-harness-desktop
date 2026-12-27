---
group: general
topic: verification
---

# Verification

## Rule

- To reproduce a test that fails only in full runs, loop that test file while several processes create and delete files, and compare failure counts before and after the fix.
- To check renderer layout (truncation, sizes, chips) without running the app, load static markup with the app's stylesheets in a hidden Electron window, measure element widths and capture a screenshot.
- To check a component's layout together with its keyboard behaviour, bundle the real component with the app's stylesheets and a stub of its preload API, load it in a hidden Electron window, press keys with `webContents.sendInputEvent`, and read the focused element, sizes and a screenshot.
- When checking focus in a hidden Electron window, turn on focus emulation first (`webContents.debugger.attach()`, then `Emulation.setFocusEmulationEnabled`).
- To check what an agent CLI does with inserted text, run the real CLI in a private tmux server with its own config directory, a dummy API key and an unreachable API URL, paste the text, submit it, and look for marker strings from the files in the session transcript.

## Why

- The test passes when run alone, and CPU load by itself may not trigger the failure.
- jsdom has no layout, so DOM tests cannot prove truncation or sizes.
- Static markup has no behaviour, and synthetic DOM key events skip the browser's own focus and Tab handling.
- An unfocused window moves `activeElement` but sends no `focusin`, so focus handling looks broken or goes untested.
- The CLI resolves attachments before it calls the API, so the transcript shows what was attached, with no cost and no change to the user's config.

## In this project

- Bundle with `esbuild` (alias `react` and `react-dom` to `node_modules`), stub `window.seh`, and import `tokens.css`, `base.css`, `controls.css`, `app.css` and the view's own sheet from `src/renderer/styles/`. Keep the harness outside the repo.
- Claude Code: `CLAUDE_CONFIG_DIR`, `ANTHROPIC_BASE_URL=http://127.0.0.1:9`. omp: a separate `HOME` and `--session-dir`. Build the pasted text with the real `insertedPathText`.

## Evidence

- Task 090 — 0 of 100 watch events lost without file churn, 4 of 60 lost with it.
- Task 095 — palette worktree row: folder 211 px of a 544 px row, chips whole, confirmed by screenshot.
- Task 104 — Changes header at 320, 420 and 650 px: found a cut search focus ring, a header that shrank under a long list and labels 2 px out of line, none of which jsdom can show.
- Task 107 — focus kept after a control goes away failed in the hidden window until emulation was on; then it showed a real bug with an open menu that jsdom had passed.
- Task 105 — eight reference forms checked in Claude Code 2.1.357 and omp 19.8.9.
