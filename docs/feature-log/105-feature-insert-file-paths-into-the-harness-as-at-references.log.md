# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-23 | architect | spec | First spec and prompt, title included. User approval: "Zatwierdzam", in answer to "Q1: Czy zatwierdzasz tytuł „Insert file paths into the harness as @ references” i zakres z tym dodatkiem (Option na macOS, Ctrl na Linuksie), żeby Architect zapisał zadanie?"<br>The user saw a Polish summary of the draft, not the full English text. |
| 2026-12-23 | architect | user decision | Q1: title and scope approved, with the drop key (Option on macOS, Ctrl on Linux) for a plain absolute path. |
| 2026-12-23 | architect | user decision | Q2: variant B, references based on the harness's current directory, with the gap after omp `/move` accepted. User: "Uruchom planowanie", in answer to "Czy uruchomić /_planit dla B z regułą bieżącego katalogu i akceptacją luki po /move?" |
| 2026-12-23 | architect | user decision | Q3: the key applies to drags from Files and OS file drops, by its state at the drop; artifact drags ignore it; menu, Enter, Insert prompt and paste have none; no on-screen hint. |
| 2026-12-23 | architect | summary | Decisions: main process owns the directory, in memory only; unknown means `@/absolute`; subagent reports ignored; names omp would cut are quoted; `~` and `agent-` starts go absolute.<br>`ui: false`: only the text put into the terminal changes, no screen or label.<br>Dependencies: none; relates 031, 041, 100. No new packages. Open assumption: Option/Ctrl drops stay valid as copy, live check on both systems. |
