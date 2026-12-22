---
group: general
topic: verification
---

# Verification

## Rule

- To reproduce a test that fails only in full runs, loop that test file while several processes create and delete files, and compare failure counts before and after the fix.

## Why

- The test passes when run alone, and CPU load by itself may not trigger the failure.

## Evidence

- Task 090 — 0 of 100 watch events lost without file churn, 4 of 60 lost with it.
