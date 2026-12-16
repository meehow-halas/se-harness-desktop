---
description: Turns what the conversation taught into project lessons so agents do not repeat a mistake in this project. Use on intent, in any language and any wording, when the user corrects the agent (that is wrong, we do not do it that way here, you did it again), when review comments have been fixed, when a merge conflict or CI failure with a clear cause has been resolved, when the same mistake repeats in the session, when a run verified in a way no lesson describes (how to run the app, a live CLI, a check script), or when the user says to remember this (for example: from now on always or never do X). Also use to list, change, remove or merge lessons, and when the user runs /_learnthelesson. On its own initiative it only proposes, in one line; nothing is written without the user's acceptance.
---

Load the skill `_learnthelesson` with the skill tool and follow it in this session. Do not launch it as a subagent. Its text is the whole procedure; this command adds none.

Host: `opencode` (the row `id` in `.seh/references/hosts.json` for this session).

Arguments from the user (may be empty): $ARGUMENTS
