# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-17 | architect | user decision | Q5: Tab is read-only: preview, drag, Copy reference, context toggle, scope shown; no edit/rename/move/delete. |
| 2026-12-17 | architect | user decision | Q6: Drag inserts `artifact:/<path>` (folder ends in /), space-separated, quoted like Files, no Enter. |
| 2026-12-17 | architect | user decision | Q7: Tab visible in every session; drag and Copy reference disabled with reason outside Claude Code / omp. |
| 2026-12-17 | architect | user decision | Q12: Label "Artifacts", after Worktrees, session/workspace/project; shortcut per 031 rules, key chosen by Designer; app-menu entry. |
| 2026-12-17 | architect | user decision | Approval of specs 074–078: "Akceptuję z poprawkami". |
| 2026-12-17 | architect | spec | First spec and prompt. depends: 074; relates: 076–078, 031, 058, 059.<br>Minor bump proposed at implementation, one entry for 074–078. |
| 2026-12-17 | designer | user decision | Q13: Shortcut Cmd+Shift+A (macOS) / Ctrl+Shift+A (Linux), menu entry "Browse Artifacts" next to "Browse Worktrees". Approval: "Akceptuję".
| 2026-12-17 | designer | ux design | D1: tab after Worktrees, shortcut + menu (Q13).<br>D2: reuse FilesPanel/FilePreviewer/markdownPreview.<br>D3: text scope badge, owner tooltip.<br>D4: context switch "Include in agent context: <name>"; context menu only Copy reference.<br>D5: multi-select as Files; drag inserts references, no Enter, new drag type.<br>D6: loading/empty/error+Retry/no-selection states.<br>D7: live update keeps selection, expansion, scroll; removed file notice.<br>D8: stale toggle inline alert, reload, disabled+aria-busy.<br>D9: unsupported harness banner; drag/Copy disabled; toggle enabled.<br>D10: read-only.<br>D11: "Reference copied" toast, quoting per filesModel.ts.<br>D12: English strings.ts, existing tokens/icons. |
| 2026-12-18 | designer | user decision | Q14: Critique revision of UX section approved. Approval: "Wszystkie trzy tak". |
| 2026-12-18 | designer | ux design | D2: one tree per project, per-node scope, no owner grouping, project folder stays visible.<br>D3: per-node text badge. D4: menu via right-click/ContextMenu/Shift+F10.<br>D5: keyboard path to Copy reference. D6: skeleton+aria-busy, first-load vs later error banner.<br>D8: reloaded flag value, focus kept. D9: aria-disabled focusable Copy reference, draggable=false.<br>D11: clipboard failure toast. D12: reuse tab icon. D1: note on Files toggle handler.<br>Approval: "Wszystkie trzy tak". |
| 2026-12-18 | designer | user decision | Q15: 078 export entries widen D4 and the "only Copy reference" criterion to "in 075 only Copy reference; 078 adds read-only export entries". D10 unchanged. Approval: "078 tak". |
