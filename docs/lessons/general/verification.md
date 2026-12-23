---
group: general
topic: verification
---

# Verification

## Rule

- To reproduce a test that fails only in full runs, loop that test file while several processes create and delete files, and compare failure counts before and after the fix.
- To check renderer layout (truncation, sizes, chips) without running the app, load static markup with the app's stylesheets in a hidden Electron window, measure element widths and capture a screenshot.

## Why

- The test passes when run alone, and CPU load by itself may not trigger the failure.
- jsdom has no layout, so DOM tests cannot prove truncation or sizes.

## Evidence

- Task 090 — 0 of 100 watch events lost without file churn, 4 of 60 lost with it.
- Task 095 — palette worktree row: folder 211 px of a 544 px row, chips whole, confirmed by screenshot.
