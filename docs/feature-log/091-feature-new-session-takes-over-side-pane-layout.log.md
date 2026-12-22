| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-22 | architect | user decision | Q2: whole side pane layout, plus Files/Artifacts/Changes expansion in the same directory; no preview or chosen worktree.<br>User: "ok, przyjmuje rekomendację. a może jeszcze stan rozwinięcia drzewa w Files i zmian w Changes? bo to jest zapamiętywane per sesja, prawda?" / "Tak, dokładamy" |
| 2026-12-22 | architect | user decision | Q3: source pane in full view -> new session shows it in split.<br>User: "a może jeżeli w obecnej sesji boczny panel jest na fullscreen to niech w nowej będzie częściowy a nie ukryty?" |
| 2026-12-22 | architect | user decision | Q4: two tasks and titles approved; narrow window -> harness only; user-created sessions only; focus on harness.<br>User: "Zatwierdzam" |
| 2026-12-22 | architect | user decision | Q5: spec and prompt approved. User: "Zatwierdzam" |
| 2026-12-22 | architect | spec | Spec and prompt. Layout and view state copied once at creation; renderer only; no new dependencies.<br>depends: none; relates 029, 038, 062. |
| 2026-12-22 | designer | user decision | Q6: UX section and UX criteria approved. User: "Zatwierdzam" |
| 2026-12-22 | designer | spec | D1: focus and focus region stay on the harness regardless of load order; a user's own focus move is kept — the session is created to type to the harness<br>D2: no new text, announcement or setting — the result is visible<br>D3: taken-over tab kept with its existing empty/loading/error state — predictable layout<br>D4: hidden pane not shown on widening — no movement while typing<br>D5: only expansion taken over, no selection or scroll — matches spec scope |
