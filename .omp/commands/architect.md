---
description: "Writes the spec, implementation prompt, and first log row, each in its store (tracker or repo files). Status stays at the configured todo string. Read-only on application code. No git writes."
---

Launch the agent `architect` with the task tool, once, and pass it the user's text below unchanged as its task. Do not do the work in this session. When it finishes, relay its report. If the text is empty, ask the user for the task and launch nothing.

Host: `omp` (agent command written by /_setit-se).

Task from the user (may be empty): $ARGUMENTS
