# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-09 | architect | spec | First spec and prompt from docs/backlog/sidebar-session-order-newest-first.md; interactive, written on the launching skill's request.<br>Code read-only: store lists oldest first (sessionStore.ts:99); sidebar sort site not confirmed, left to Implementer.<br>type bug (backlog said fix); ui: true (visible order); no depends/relates. |
| 2026-12-09 | architect | decision | Q1: sort by createdAt (newest) or by recent activity? Not answered by the user. Recommendation: createdAt (matches "newest", stable). Spec follows this default. |
| 2026-12-09 | designer | decision | User approval quoted: "Tak, zatwierdź" (UX section as proposed). |
| 2026-12-09 | designer | design | D1: order by createdAt desc per workspace — matches expected behaviour.<br>D2: no new grouping, divider, label or sort control — order-only fix.<br>D3: row look and states unchanged; new session at top at once, no animation — no visual regression.<br>D4: keyboard/tree navigation and shortcut targets follow visual order — visible order is the model.<br>D5: selection and focus stay on the current session; no new UI text — focus not lost, no i18n keys. |
