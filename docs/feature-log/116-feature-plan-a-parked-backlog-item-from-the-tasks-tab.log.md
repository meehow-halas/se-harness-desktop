# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-27 | architect | spec | Split from `115-feature-show-parked-backlog-items-in-the-tasks-tab`; its log holds the earlier decisions Q1–Q9 and the measurements in Claude Code and omp. Status `todo`. |
| 2026-12-27 | architect | user decision | Q1: Findings A1–A7 accepted and the task split into 115 and 116; no implementation. User approval: "Nanieś i podziel<br>Poprawię A1–A7 i rozdzielę spec na 115 i 116; bez implementacji" |
| 2026-12-27 | architect | summary | Old criteria of 115 here: 11–17 → 1–7, 19 → 9, 39–41 → 11–13, 43 → 14, 44 → 15, 27–29 → 18–20, 35 → 24, 36 → 25; parts of 18, 20, 23, 25, 34 → 8, 10, 21, 22, 23.<br>A2: The first line names the project — criteria 2 and 16.<br>A3: A missing project directory disables **Plan it** without seh too — criterion 5.<br>A4: Limit 790 with a project name of 30 characters; a longer text is inserted with a message — criteria 14 and 26.<br>A6: Files for starting a session added to the prompt.<br>A7: No "This session works on" notice for an item — criterion 17.<br>`depends`: 115 is `todo`; 109 and 112 are done and archived. No new dependencies. |
