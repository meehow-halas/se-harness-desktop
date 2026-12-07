# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-07 | architect | spec | First spec and prompt. |
| 2026-12-07 | architect | user decision | Q1: open — Markdown/highlighting library (D-L1); default A recommended, needs approval before packages are added. |
| 2026-12-07 | architect | user decision | Q2: defaults used — Markdown view remembered app-wide (D-M1), size limit 1 MB (D-S1), PDF/CSV/JSON tree out of scope (D-P1). |
| 2026-12-07 | architect | user decision | Q3: JSON in scope (Pretty / Raw, Pretty default, invalid JSON → Raw with notice); CSV in scope (Table / Raw, Table default, 5 000-row cap D-C1). |
| 2026-12-07 | architect | facts | No markdown/highlight package in package.json or package-lock.json; `src/main/files/fileTree.ts` header forbids reading contents (this task changes that via one new IPC). |
