Przeczytaj requirements.md i feasibility.md w tym katalogu. Zbuduj jednorazowy PoC w podkatalogu poc/, który empirycznie zweryfikuje pozycje, których dokumentacja nie potwierdza. Nie implementuj właściwej aplikacji.

Pozycje (każda z kryterium działa/nie działa):
1. Electron 45 + node-pty 1.1.0 w main process (prebuildy oraz wariant z @electron/rebuild): spawn, I/O.
2. Electron 45 + better-sqlite3 13.2.0 w main: zapis i odczyt.
3. @xterm/xterm 6.0.0 + addony fit 0.11.0, webgl 0.19.0, search 0.16.0, web-links 0.12.0, serialize 0.14.0 (przypięte wersje): build, WebGL, fallback do DOM po onContextLoss, search, linki.
4. tmux na dedykowanym sockecie (-L): sesja przeżywa zamknięcie apki, po ponownym starcie reattach i odtworzenie scrollbacku (capture-pane -e -S -) w xterm.js. Porównaj zwykłe `tmux attach` w PTY z trybem kontrolnym `-CC` i zarekomenduj jeden.
5. Minimalna wersja tmux dla użytych funkcji (monitor-activity/silence/bell, alert-* hooks, pane-died, remain-on-exit, capture-pane).
6. Claude Code: hooki wstrzyknięte per sesja przez `--settings` (UserPromptSubmit, Stop, PermissionRequest, Notification, SessionEnd) wysyłają statusy do lokalnego endpointu PoC.
7. omp: hooki przez `--hook` (agent_start, agent_end, session_stop, tool_approval_requested, session_shutdown) wysyłają do tego samego endpointu. Ustal, jak wyznaczyć idle.
8. Heurystyka statusu z tmux (activity/silence/bell/pane-died) dla Codex i Cursor Agent: oceń trafność względem faktycznego stanu.
9. Cursor Agent CLI: czy hooki z .cursor/hooks.json działają w CLI i czy payload `stop` zawiera token usage.
10. Codex: czy hooki da się wstrzyknąć per sesja przez `-c` bez `--dangerously-bypass-hook-trust`.
11. Powiadomienia Electron i app.setBadgeCount / dock.setBadge na macOS (zanotuj wymóg podpisu aplikacji).

Zasady: nie modyfikuj globalnych konfiguracji harnessów (~/.claude, ~/.omp, ~/.codex, ~/.cursor) ani mojego domyślnego serwera tmux. Wszystko wstrzykuj per sesja albo w katalogu poc/. Jeśli harness nie jest zainstalowany albo wymaga logowania, oznacz pozycję jako „nie sprawdzono” i podaj powód, bez obchodzenia tego.

Wynik: dopisz do feasibility.md sekcję „Wyniki PoC” z tabelą (pozycja, wynik ✅/❌/nie sprawdzono, dowód: polecenie i output, wnioski dla wymagań). Zaproponuj zmiany w requirements.md, ale ich nie wprowadzaj bez mojej zgody.
