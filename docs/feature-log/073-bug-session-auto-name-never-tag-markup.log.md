# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-17 | architect | user decision | Q1: general rule: closing tag may carry attributes; a markup-only line never names a session (skipped); tags inside user text stay as in 038. |
| 2026-12-17 | architect | user decision | Q2: text outside tag blocks first; block text only when none outside. `<pasted_content>log…</pasted_content>\nNapraw to` → `Napraw to`. |
| 2026-12-17 | architect | user decision | Q3–Q6 and the title, spec and prompt approved by the user: "Zatwierdzam". |
| 2026-12-17 | architect | spec | First spec and prompt. Root cause: `WRAPPER_TAG` src/main/sessions/sessionName.ts:21 needs `</name\s*>`.<br>Q3: fix in pure name rule only, no parser/dependency. Q4: `/` / `[sehd]` on chosen line, no fallback. Q5: no repair of existing names. Q6: ui false.<br>depends none; relates 038. Patch bump + CHANGELOG Fixed. Status todo. |
