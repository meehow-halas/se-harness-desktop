# Lessons

## general

- [general/verification](general/verification.md): no live app checks or screenshots without the user's acceptance; reproduce full-run-only test failures by looping the file under file churn; check renderer layout, the real component with real key events (focus checks need focus emulation), and the DOM dumped from a DOM test, in a hidden Electron window; check what an agent CLI attaches by running it isolated against an unreachable API; click through the packaged app, or the dev build, on its own data and tmux server over CDP

## typescript

- [typescript/fs-watch-tests](typescript/fs-watch-tests.md): repeat the change until fs.watch notifies, within a bounded wait
