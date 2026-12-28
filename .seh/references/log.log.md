# Feature log

This table is the shape of the log file. On Jira / Azure DevOps each row is one plain-text entry: `<agent> · <action>`, the note below it, no date.

Cadence: the `start` row, `target:`, `phases:`, `Q<n>:` and `repro:` are written immediately, one write each; all other rows go into one consolidated entry at the end of the agent’s run. Each note or item: at most 3 short lines, no headings or tables, facts as `path:line`.

Files tracker path: `docs/feature-log/<basename>.log.md`. Example basename: `001-feature-example-name`. Append-only. No second approvals file.

Phase plan: `phases: 1 <name>; 2 <name>; …` (a change of plan is a new entry with the reason; the newest rules). Bug reproduction: `repro: …` (`type: bug`). User decisions: `Q<n>: …`. Designer decisions: `D<n>: …`. Change to a task past `todo`: `spec change: …` (Architect), UI change to an existing task: `ux change: …` (Designer); either one opens a change round, and a review started before it no longer counts. Consultant items: `C<phase>.<n>: …`. Verdict per phase: `C<phase>: <verdict> (pass <p>) — <fate of each id>` or `— no findings`. Skipped `should-fix`: `C<id>: skipped — <reason>: <evidence>`. Gate commands and read source items are in the Implementer's run summary. Debt: `C<id>: accepted — <reason>`. Stale: `C<id>: stale`.

| date | agent | action | note |
|------|-------|--------|------|
| YYYY-MM-DD | architect | spec | First spec and prompt. |
| YYYY-MM-DD | architect | user decision | Q1: … |
| YYYY-MM-DD | architect | design | design: docs/designs/<slug>.design.md |
| YYYY-MM-DD | designer | ux decision | D1: … |
| YYYY-MM-DD | designer | ux change | ux change: <what changed><br>D2: … |
| YYYY-MM-DD | architect | spec change | spec change: <what changed>, AC 3 |
| YYYY-MM-DD | implementer | reproduction | repro: <command or steps> — <observed failure>; cause: <path:line, why> |
| YYYY-MM-DD | implementer | phase plan | phases: 1 <name>; 2 <name> |
| YYYY-MM-DD | implementer | implemented | <run summary><br>G1: `<cmd>` — met<br>G2: read <link> — <values><br>C1: continue (pass 1) — C1.1 accepted, C1.2 stale, C1.3 skipped<br>C1.1: accepted — <reason><br>C1.2: stale<br>C1.3: skipped — <reason>: <evidence> |
| YYYY-MM-DD | implementer | reproduction | repro: fixed — <command or steps>, <result> |
