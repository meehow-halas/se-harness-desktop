# Wątpliwości do rozwiązania (v1)

Stan: 2026-11-30 (aktualizacja wieczorna). Dowody z PoC w `feasibility.md` (sekcja „Wyniki PoC” i aneksy) oraz w `poc/risk-tests/` (testy z tej aktualizacji). Priorytet: P1 blokuje wymaganie v1, P2 wymaga testu przed wydaniem, P3 do decyzji.

Środowisko testów: macOS 26.7.3 arm64, tmux 3.8, Electron 45.5.0, cursor-agent 2026.11.22-e9042b2, omp 19.4.0, claude 2.1.326. Serwery tmux testów (`-L rk-*`) zabite, globalne konfiguracje bez zmian.

## Podsumowanie

| # | Wątpliwość | Prio | Status | Rozwiązanie (skrót) |
|---|---|---|---|---|
| 1 | Cursor `needs_input` z terminala | P1 | **rozwiązane (projekt)**, test regresji w implementacji | Okno kandydujące z hooków + wzorzec w `capture-pane` + fallback czasowy. Wersja Cursora z payloadu. |
| 2 | `.cursor/hooks.json` w projekcie | P1 | **rozwiązane** | Plik bez ścieżek i tokenu, aktywny tylko przy env aplikacji. `--plugin-dir` nie wystarcza. |
| 3 | Linux nietestowany | P1 | **kontener ✅, test na żywej maszynie przed wydaniem** | Debian 12 arm64: tmux 3.3a (zestaw 12/12), node-pty w node i w Electron 45, tray, badge, `powerSaveBlocker` OK. Powiadomienia i harnessy: maszyna z pulpitem. Platforma referencyjna: Ubuntu 24.04 (tmux 3.4). |
| 4 | Zużycie Claude Code tylko estymacja | P2 | **rozwiązane** | Statusline wstrzykiwany `--settings` daje koszt i tokeny → źródło `log`. Kalibracja estymacji automatyczna. |
| 5 | omp `willContinue` interaktywnie | P2 | **zamknięte** | Potwierdzone: `true` przy wiadomości w kolejce, potem `null`. |
| 6 | Cursor bez `sessionEnd` przy zabiciu | P2 | **zamknięte** | `pane-died` + `session-closed` + rekonsyliacja `list-sessions`. |
| 7 | Powiadomienia i podpis | P2 | **zamknięte** (dystrybucja wewnętrzna, ad-hoc) | Podpis ad-hoc wystarcza (`show`). Developer ID potrzebny tylko do dystrybucji na inne Maki. |
| 8 | tmux 3.2 nietestowany | P2 | **zamknięte, zmiana progu** | Zestaw 12/12 na 3.2a, 3.3a, 3.4 i 3.8, ale kopiowanie (pkt 16) wywraca serwer 3.2a i 3.3a na macOS. **Min.: 3.4 na wszystkich platformach** (decyzja 2026-11-30). |
| 9 | Scrollback do xterm.js | P2 | **zamknięte, zmiana wymagania** | Replay do xterm nie działa poprawnie. Scrollback trzyma tmux (`mouse on`), xterm tylko widok. |
| 10 | Bezpieczeństwo endpointu | P2 | **rozwiązane (projekt)**, testy akceptacyjne w implementacji | Gniazdo unix 0700, token per sesja w env sesji, mapa token → sesja. |
| 11 | `spawn-helper` `+x` w paczce | P2 | **zamknięte** | `electron-builder` 26.18.0 sam przebudowuje node-pty, a `build/Release/spawn-helper` ma `+x` w `app.asar.unpacked`. Spakowana aplikacja uruchamia PTY. |
| 12 | Ceny Cursor/omp | P3 | **do decyzji (rekomendacja)** | `NULL` + ręczny wpis ceny. Claude: koszt ze statusline. |
| 13 | `exited` tylko przez `pane-died` | P3 | **zamknięte** (z pkt 6) | jw. |
| 14 | `fix-path` | P3 | **zamknięte** | Spakowana aplikacja z czystym env: PATH systemowy, brak CLI, brak `LANG`. Po imporcie z powłoki logowania: wszystkie CLI i `LANG`. |
| 16 | Kopiowanie i wklejanie przy `mouse on` | P1 | **rozwiązane** (test syntetyczny), ręczne potwierdzenie w implementacji. **Podnosi min. tmux do 3.4** | Przeciągnięcie → zaznaczenie w tmux → OSC 52 → własny handler → schowek. Shift+przeciągnięcie → natywne zaznaczenie xterm. Wklejanie bracketed paste działa. tmux 3.2a i 3.3a na macOS wywracają serwer przy kopiowaniu. |
| 15 | Usypianie i App Nap | P3 | **zamknięte** | Asercja `NoIdleSleepAssertion` potwierdzona. Serwer tmux ma PPID 1, App Nap go nie dotyczy. |

**Zielone światło: tak.** Wszystkie 16 pozycji jest zamkniętych albo rozwiązanych projektowo. Przed wydaniem (nie przed startem implementacji) zostają:
- test na żywej maszynie z Linuksem i pulpitem (pkt 3);
- testy regresji i akceptacyjne zapisane w implementacji (pkt 1 i 10).

## Szczegóły

### 1. Cursor `needs_input` (P1)

**Ustalenia (test `poc/risk-tests/cursor-plugin/approval-dialog.txt`):**
- Dialog pojawia się ~5 s po prompcie. Teksty na ekranie: `Waiting for approval...` (w linii narzędzia), `Run this command?`, `Not in allowlist: <cmd>`, opcje `Run (once) (y)`, `Skip & tell the agent what to do instead (esc or n)`.
- Po `y` oba wzorce znikają w ciągu 1 s.
- Kolejność hooków: `preToolUse` → `beforeShellExecution` → (dialog) → `afterShellExecution`.
- Nowy folder pokazuje przed startem dialog `Workspace Trust Required`. `sessionStart` przychodzi dopiero po akceptacji.
- `sessionStart` zawiera `cursor_version`.

**Rozwiązanie:**
1. **Okno kandydujące z hooków.** `beforeShellExecution` (lub `preToolUse`) otwiera okno, `afterShellExecution` / `stop` / `sessionEnd` je zamyka. Tylko w oknie adapter odpytuje `capture-pane -p` (ostatnie ~20 linii, co 500 ms). Poza oknem nie ma odczytu terminala, więc nie ma fałszywych alarmów, np. gdy agent wypisze ten tekst w odpowiedzi.
2. **Wzorce** (w pliku konfiguracyjnym adaptera, nie w kodzie): `Run this command\?`, `Waiting for approval\.\.\.`, ogólny `\(esc or n\)`. Dopasowanie → `needs_input`, zniknięcie → `working`.
3. **Fallback czasowy.** Okno otwarte dłużej niż 4 s bez dopasowania → `needs_input?` (słabszy wariant w UI: „możliwe oczekiwanie”). Działa także, gdy Cursor zmieni teksty.
4. **Wersja.** `cursor_version` z `sessionStart` porównywany z listą wersji z testem wzorców. Nieznana wersja → ostrzeżenie w profilu harnessa, fallback czasowy dalej działa.
5. **Dialog zaufania.** Aplikacja uruchamia Cursora z `--trust`, bo użytkownik sam wskazał katalog przy tworzeniu projektu. Dodatkowo `starting` dłużej niż 10 s → odczyt ekranu i wzorzec `Workspace Trust Required` → `needs_input`. To samo dotyczy dialogu zaufania Claude Code.
6. **Test regresji:** fixture'y `capture-pane` (plain) per wersja Cursora w repo i test jednostkowy matchera. Skrypt `scripts/cursor-dialog-snapshot.sh` uruchamia Cursora w tmux, wymusza komendę spoza allowlisty i zapisuje fixture. Uruchamiany ręcznie przy aktualizacji CLI.

### 2. `.cursor/hooks.json` w projekcie (P1)

**Ustalenia:**
- Cursor czyta hooki z: `/Library/Application Support/Cursor/hooks.json` (enterprise), `~/.cursor/hooks.json`, `<projekt>/.cursor/hooks.json`, `~/.claude/settings.json`, `<projekt>/.claude/settings.json` i `.claude/settings.local.json` oraz z pluginów (kod CLI, `9622.index.js`). `CURSOR_DATA_DIR` nie zmienia ścieżki hooków użytkownika (`homedir()`).
- **`--plugin-dir <dir>` (bez pliku w projekcie)** uruchamia tylko `sessionStart`, `preToolUse`, `beforeShellExecution`, `afterShellExecution`, `sessionEnd`. **Nie** uruchamia `beforeSubmitPrompt` ani `stop` (test, 2 tury). Bez tych hooków nie ma `working` i `idle`, więc plugin nie wystarcza.
- **Hooki dziedziczą środowisko procesu Cursora** (`SEHD_TOKEN` widoczny w hooku, `poc/risk-tests/cursor-env-hooks/hooks-run.log`).
- **Plik bramkowany zmienną środowiskową** (`poc/risk-tests/cursor-env-hooks/hooks.json`): komenda `sh -c '[ -n "$SEHD_HOOK" ] && exec "$SEHD_HOOK" <event> || echo {}'`. Sesja z aplikacji (env ustawione) wysłała `sessionStart`, `beforeSubmitPrompt` i `stop`. Ręcznie uruchomiony Cursor w tym samym katalogu nie wysłał nic.

**Rozwiązanie:**
- Plik `.cursor/hooks.json` zostaje, ale jest **przenośny i bezczynny poza aplikacją**: bez ścieżek bezwzględnych i bez tokenu. Hook działa tylko, gdy proces dostał `SEHD_HOOK` i `SEHD_TOKEN` od aplikacji.
- W efekcie: wpis do `.git/info/exclude` przestaje być konieczny (plik można commitować lub nie, decyduje użytkownik). Ignorowanie zdarzeń z ręcznych sesji odbywa się w samym hooku, przed endpointem.
- Istniejący `hooks.json`: aplikacja **dopisuje** swoje wpisy (merge per zdarzenie) po zgodzie z podglądem diffu. Nie nadpisuje. Usunięcie projektu: usunięcie tylko własnych wpisów, po zgodzie.
- Zgoda przy tworzeniu projektu zostaje (wymaganie §5).
- Ryzyko: Cursor może kiedyś dodać `stop` do pluginów. Wtedy przejście na `--plugin-dir` (zero plików w projekcie). Test przy aktualizacji CLI, w tym samym skrypcie co pkt 1.

### 3. Linux (P1) — kontener ✅, maszyna przed wydaniem

**Wynik (2026-11-30, `poc/risk-tests/linux/result-linux.log`):** kontener `node:22-bookworm` (Debian 12, arm64, Docker Desktop), skrypt `poc/risk-tests/linux/run-in-container.sh`.
- tmux 3.3a z apt: zestaw `tmux-suite` 12/12 (hooki, kod wyjścia, `session-closed`, env, `capture-pane`, `attach -u` bez `LANG`, mysz, kółko → copy-mode).
- `node-pty` 1.1.0 buduje się i działa w node 22. Po `@electron/rebuild` działa w main Electron 45 (`xvfb-run`): `tmux -V` przez PTY.
- Bramkowana komenda hooka Cursora: zdarzenie tylko z env.
- Electron: `Notification.isSupported` true, `setBadgeCount` true, `powerSaveBlocker` i `Tray` OK.
- `notification show` ❌: w kontenerze nie ma demona powiadomień (dbus bez serwera `org.freedesktop.Notifications`). To ograniczenie kontenera, a nie aplikacji. Sprawdzenie na pulpicie.
- Nie objęte kontenerem: trzy harnessy na żywo (logowanie, TUI), widoczność badge i traya w GNOME/KDE, powiadomienia.

**Do wykonania przed wydaniem** (maszyna z Ubuntu 24.04 i GNOME, ~2 h): `suite.sh` na systemowym tmux, spakowany AppImage/deb, sesje trzech harnessów ze statusami, powiadomienie, badge, tray (GNOME wymaga rozszerzenia AppIndicator).

**Pierwotny plan testu:**
1. Kontener `ubuntu:24.04` (arm64, Docker Desktop jest zainstalowany): `apt install tmux build-essential python3`, Node 22, `npm i node-pty@1.1.0`, `@electron/rebuild` dla Electron 45. Sprawdzenie: spawn przez node-pty, `tmux -V` (Ubuntu 24.04 ma 3.4), hooki `pane-died` i `session-closed`, attach z `-u`, scroll myszą (skrypt `poc/risk-tests/xterm-scrollback/wheel.js`).
2. Hooki harnessów: mechanizm jest niezależny od platformy (JSON przez stdin, env). W kontenerze test z atrapą harnessa, która wywołuje komendy hooków. Test na żywo trzech harnessów (logowanie, TUI) na maszynie z Linuksem członka zespołu. Kontener tego nie zastąpi.
3. Electron GUI na Linuksie (tray, `setBadgeCount`, libnotify): tylko na maszynie z pulpitem, poza kontenerem.

**Wariant awaryjny:** jeśli test na żywo nie zmieści się przed startem, v1 = macOS, a Linux = „beta, bez gwarancji” do pierwszego wydania.

### 4. Zużycie Claude Code (P2)

**Ustalenia (`poc/risk-tests/claude-statusline/statusline-payload.json`):** `--settings '{"statusLine":{"type":"command","command":...}}'` działa per sesja, bez zmian w `~/.claude`. Payload po jednej turze: `session_id`, `model.id` (`claude-haiku-5-5`), `cost.total_cost_usd` (0.0027), `context_window.total_input_tokens` (37818) i `total_output_tokens`, `current_usage` z `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`. Suma `current_usage` = `total_input_tokens`.

**Rozwiązanie:**
- Claude Code w v1 ma źródło **`log`** ze statusline: skrypt aplikacji zapisuje migawki (wartości skumulowane), a rekord tury = różnica migawek między `UserPromptSubmit` i `Stop`. Koszt: `total_cost_usd` (koszt podany przez harness). Cache write → `cache_write_unknown_tokens` (brak TTL).
- Statusline wstrzyknięty `--settings` zastępuje statusline użytkownika. Skrypt aplikacji wywołuje statusline użytkownika (odczyt `~/.claude/settings.json` tylko do odczytu) i przekazuje jego output. Użytkownik nic nie traci.
- Ograniczenie: statusline odświeża się przy renderze TUI. Ostatnia migawka może przyjść ~300 ms po `Stop`, więc rekord tury zamyka się przy następnej migawce albo po 2 s.
- **Kalibracja estymacji** przestaje być ręcznym zadaniem. Wszystkie trzy harnessy mają źródło `log` (Claude: statusline, Cursor: `stop`, omp: JSONL, opcjonalnie), więc aplikacja sama liczy współczynnik znaki → tokeny z par (znaki terminala, tokeny z logu) per harness. Estymacja zostaje fallbackiem dla profili bez logu.

### 5. omp `willContinue` interaktywnie (P2) — zamknięte

Test (`poc/risk-tests/omp/omp-events.log`, `omp --hook` w tmux):
- Zwykła tura i tura z narzędziem: `agent_start` → `session_stop` → `agent_end(willContinue: null)`. Jedna para na turę użytkownika.
- Wiadomość wysłana w trakcie pracy (kolejka): `agent_start` → `agent_end(willContinue: true)` (bez `session_stop`) → `agent_start` → `session_stop` → `agent_end(null)`.

Reguła z wymagań (`idle` = `agent_end` z `willContinue !== true`) potwierdzona.

### 6 i 13. `exited` bez `sessionEnd` (P2/P3) — zamknięte

Test hooków tmux (`poc/risk-tests/tmux-kill-hooks.log`, `remain-on-exit on`):

| Zdarzenie | `pane-died` | `session-closed` |
|---|---|---|
| Proces kończy się sam (`exit 7`) | ✅ z `pane_dead_status=7` | — (pane zostaje) |
| `kill-session` | ❌ | ✅ |
| `kill-pane` (ostatni) | ❌ | ✅ |
| `kill-server` | ❌ | ✅ w teście, ale serwer kończy pracę, więc to niepewne |
| Restart maszyny | ❌ | ❌ |

**Rozwiązanie (trzy warstwy):**
1. Hooki serwera aplikacji: `pane-died` → `exited` z kodem wyjścia, `session-closed` → `exited` (kod `NULL`, powód `killed`).
2. Zakończenie PTY klienta `tmux attach` → natychmiastowe `has-session`.
3. **Rekonsyliacja:** przy starcie aplikacji, po `powerMonitor` `resume` i co 30 s: `list-sessions -F '#{session_name}'` porównane z bazą. Brak sesji albo `no server running` → `exited` (powód `lost`). To pokrywa `kill-server` i restart.

### 7. Powiadomienia (P2)

**Ustalenia:** kopia `Electron.app` podpisana ad-hoc (`codesign --force --deep -s -`) → `Notification` emituje `show` (`poc/risk-tests/electron/notification.js`). Niepodpisany build: `failed` (PoC).

**Rozwiązanie:** build zawsze podpisany: ad-hoc dla buildów lokalnych i wewnętrznych, Developer ID i notaryzacja dla dystrybucji. Linux: bez podpisu, test libnotify w pkt 3.
**Do decyzji:** czy aplikacja trafia na Maki innych osób. Jeśli tak, potrzebne konto Apple Developer (Gatekeeper blokuje pobrane aplikacje ad-hoc). Jeśli tylko wewnętrznie, wystarczy instrukcja `xattr -dr com.apple.quarantine`.

### 8. tmux 3.2 (P2) — zamknięte, próg zmieniony przez pkt 16

**Aktualizacja:** zestaw `suite.sh` nie obejmował kopiowania. Test z pkt 16 wykazał crash serwera 3.2a i 3.3a na macOS. Próg: **3.4 na wszystkich platformach** (zestaw 12/12, kopiowanie OK, `result-tmux-3.4-macos.txt`). Na Linuksie pakiety 3.2a i 3.3a działają, ale jedna reguła zmniejsza macierz testów (decyzja 2026-11-30). Ubuntu 24.04 (platforma referencyjna) ma w repozytorium `3.4-1ubuntu0.2` (sprawdzone `apt-cache policy`). Ubuntu 22.04 i Debian 12 bez nowszego tmux nie są wspierane.

**Wynik:** `tmux-3.2a.tar.gz` z GitHub releases (648 394 B, sha256 `551553a4…eacd05f`), zbudowany z Homebrew libevent i ncurses. Zestaw `poc/risk-tests/tmux-suite/suite.sh`: 12/12 OK (`result-tmux-3.2a-macos.txt`). Ten sam zestaw: 12/12 na 3.8 (macOS) i 3.3a (Debian).
**Różnica:** 3.2a włącza tryb myszy `1002` (button-event), a 3.8 włącza `1000`. xterm.js obsługuje oba, a kółko działa w obu wersjach.

**Pierwotny plan:** pobrać `tmux-3.2a.tar.gz` z GitHub releases, zbudować w scratchpadzie z Homebrew `libevent` i `ncurses` (oba zainstalowane). Test: `-L`, `remain-on-exit`, `set-hook pane-died` i `session-closed` z `#{pane_dead_status}`, `capture-pane -e -p -S -`, `mouse on`, `attach -u`. Ten sam zestaw w pkt 3 na tmux z Ubuntu.
**Wariant awaryjny:** jeśli 3.2 nie przejdzie, min. = najniższa wersja, która przejdzie (3.3a / 3.4). Homebrew i Ubuntu 24.04 i tak mają nowsze.
**Uwaga:** zmienne sesji przekazywać prefiksem `env VAR=... <cmd>` w komendzie sesji (sprawdzone), a nie `new-session -e`, którego dostępności w 3.2 nie sprawdzono.

### 9. Scrollback (P2) — zamknięte, zmiana wymagania

**Ustalenia (`poc/risk-tests/xterm-scrollback/`):**
- `capture-pane -S - -E -1` (historia bez ekranu) + ekran = cała historia (388 + 30 linii). Atrybuty działają: kolor i bold poprawne w xterm.js.
- **`tmux attach` włącza alternate screen**, więc historia wgrana wcześniej do xterm jest niewidoczna (bufor aktywny: 30 linii).
- Z `terminal-overrides smcup@:rmcup@`: historia widoczna, ale ekran tmux rysuje się na ostatnich 29 liniach historii (nadpisanie). **Nowy output po attach nie trafia do scrollbacku xterm**: tmux przerysowuje ekran zamiast przewijać (60 nowych linii, scrollback xterm bez zmian).
- **Bez locale UTF-8 klient tmux zamienia znaki spoza ASCII na `_`** (`za____ ____`). Naprawia to `tmux -u`.
- `mouse on` na serwerze aplikacji: tmux sam włącza w terminalu tryb myszy 1000/1006. 5 zdarzeń kółka w górę → `copy-mode`, `scroll_position=20`, `q` wychodzi (`wheel.js`).

**Rozwiązanie:**
- **Scrollback trzyma tmux, a xterm.js pokazuje tylko ekran.** Serwer aplikacji: `mouse on`, `history-limit 50000`, `status off`. Klient: `tmux -u attach`. Nie ma replayu `capture-pane` do xterm przy reattach: tmux rysuje ekran, a historia jest dostępna kółkiem (copy-mode tmux).
- Wyszukiwanie: addon search xterm widzi tylko ekran, więc wyszukiwanie w historii robi aplikacja (`capture-pane -p -J -S -`) w panelu wyników. Skok do wyniku: `copy-mode` + `goto-line`.
- Archiwum: `capture-pane -e -p -S -` przy zakończeniu sesji (decyzja o limicie z §8 bez zmian).
- Addon `serialize` niepotrzebny w v1.

### 10. Bezpieczeństwo endpointu (P2)

**Rozwiązanie (projekt):**
- Transport: **gniazdo unix** w `<userData>/run/status.sock`, katalog `0700`. Jeden helper aplikacji `sehd-hook <harness> <event>` (stdin → POST przez gniazdo) obsługuje wszystkie harnessy (Claude: hooki typu `command` w `--settings`, omp: moduł TS wywołujący helper, Cursor: `hooks.json` z pkt 2). Hooki HTTP Claude'a nie są potrzebne.
- Token: 256 bit, losowy per sesja, przekazywany wyłącznie w env procesu sesji (`env SEHD_TOKEN=… SEHD_HOOK=…` w komendzie tmux, sprawdzone w pkt 2). Nie trafia do plików ani na listę argumentów.
- Endpoint: mapa token → sesja aplikacji. Zdarzenie zmienia stan tylko sesji przypisanej do tokenu (pole `session_id` w payloadzie nie decyduje o celu). Pierwszy `session_id` harnessa jest zapisywany, a inny w kolejnych zdarzeniach jest logowany. Limit 1 MB, walidacja JSON, token unieważniany przy `exited`.
- Model zagrożeń (zaakceptowane): procesy tego samego użytkownika mogą odczytać env (`ps eww`), a agent może sfałszować status własnej sesji. Nie mają wpływu na inne sesje ani na pliki.
- **Testy akceptacyjne w implementacji:** brak tokenu → 401; token innej sesji → zmiana tylko tamtej sesji (nie docelowej); token po `exited` → 401; payload > 1 MB → 413; gniazdo nieczytelne dla innego użytkownika (`stat` 0700).

### 11. `spawn-helper` `+x` w paczce (P2) — zamknięte

**Wynik (`poc/risk-tests/pack-app/`):** `electron-builder` 26.18.0, `--mac dir --arm64`, `asarUnpack: ["**/node_modules/node-pty/**"]`, `mac.identity: "-"` (ad-hoc).
- electron-builder sam uruchamia `@electron/rebuild`. Wynik: `app.asar.unpacked/node_modules/node-pty/build/Release/spawn-helper` z `-rwxr-xr-x`. Prebuildy (`prebuilds/darwin-*/spawn-helper`) nadal `-rw-r--r--`, ale node-pty ładuje `build/Release`.
- Spakowana aplikacja uruchomiona przez `open` uruchamia `tmux -V` przez PTY (exit 0).
- Podpis: `Signature=adhoc`. Ostrzeżenie electron-buildera: ad-hoc z hardened runtime wymaga entitlementu `com.apple.security.cs.disable-library-validation`. W teście aplikacja uruchomiła się bez niego. W konfiguracji docelowej dodać entitlement albo `hardenedRuntime: false` (dystrybucja wewnętrzna, bez notaryzacji).
- `electron` nie pobrał binarki przy `npm i` (brak `dist`). Pomogło ręczne `node node_modules/electron/install.js`. W CI sprawdzać obecność `node_modules/electron/dist`.
- **Skrypt CI:** `find <app> -path '*app.asar.unpacked*node-pty/build/Release/spawn-helper' -perm -u+x` musi coś zwrócić, a test dymny spakowanej aplikacji uruchamia PTY.

**Pierwotny plan:** `npm i -D electron-builder` w `poc/electron-poc`, build `--dir` dla macOS arm64. Konfiguracja: `asarUnpack: ["**/node_modules/node-pty/**"]`, hook `afterPack` z `chmod +x` na `spawn-helper` jako zabezpieczenie. Weryfikacja: `stat` w `app.asar.unpacked/node_modules/node-pty/**/spawn-helper` oraz uruchomienie spakowanej aplikacji z `open` (to od razu pkt 14). Skrypt weryfikacji wchodzi do CI.

### 12. Ceny (P3) — rekomendacja

- Claude Code: koszt `total_cost_usd` ze statusline (pkt 4), oznaczony jako „podany przez harness”. Cennik Anthropic służy do rozbicia i kontroli.
- omp: koszt z JSONL (gdy adapter logów wejdzie), do tego czasu estymacja.
- Cursor (`composer-2.5` i inne): `cost_usd_equiv = NULL`, tokeny widoczne. Ręczny wpis ceny w ustawieniach (tabela `price`, wymaganie §7 już to przewiduje). Cache write Cursora → `cache_write_unknown_tokens`.
- Rekomendacja: zatwierdzić jako zgodne z §7, bez dalszej pracy przed startem.

### 14. `fix-path` (P3)

**Ustalenia:** `launchctl getenv PATH` jest pusty. Przy PATH systemowym (`/usr/bin:/bin:…`) nie ma żadnego z `tmux`, `claude`, `omp`, `cursor-agent`. Powłoka logowania (`zsh -ilc`, mechanizm `fix-path`/`shell-env`) znajduje wszystkie oraz `LANG=C.UTF-8`.
**Wynik na paczce (`poc/risk-tests/pack-app/result-open-clean-env.json`):** `env -i HOME=… open -W -n SehdPackTest.app` (start jak z Findera). Na starcie: `PATH=/usr/bin:/bin:/usr/sbin:/sbin`, `LANG` brak, żadne CLI nieznalezione. Po `$SHELL -ilc 'env -0'`: 20 wpisów PATH, `LANG=C.UTF-8`, znalezione `tmux`, `claude`, `omp`, `cursor-agent`, PTY działa. Uwaga: zwykłe `open` z terminala przekazuje env powłoki, więc nie nadaje się do tego testu.

**Rozwiązanie:** `shell-env` przy starcie: import `PATH` oraz `LANG` i `LC_*` (pkt 9: UTF-8). Gdy brak `LANG`, ustawić `LANG=en_US.UTF-8` dla sesji. Ścieżki CLI zapamiętane w profilu harnessa (`which` przy tworzeniu profilu), żeby nie zależeć od PATH przy każdym starcie. Potwierdzenie na spakowanej aplikacji w pkt 11.

### 15. Usypianie i App Nap (P3) — zamknięte

- `powerSaveBlocker.start('prevent-app-suspension')` → w `pmset -g assertions` pojawia się `NoIdleSleepAssertion "Electron"`, która znika po `stop` (`poc/risk-tests/electron/power-save-blocker.js`). Blokuje uśpienie przy bezczynności, nie przy zamknięciu klapy (zgodne z dokumentacją Apple, opis w UI ustawienia).
- Serwer tmux uruchomiony przez aplikację daemonizuje się (PPID 1), więc agenci nie są procesami Electrona i App Nap ich nie dotyczy. App Nap może najwyżej spowolnić UI w tle, co nie ma znaczenia, bo statusy przychodzą przez gniazdo.
- Po wybudzeniu: `powerMonitor` `resume` → rekonsyliacja (pkt 6).

### 16. Kopiowanie i wklejanie przy `mouse on` (P1)

**Test (`poc/risk-tests/copy-paste/`, `run.sh`):** Electron 45 + xterm.js 6 + `tmux -u attach` przez node-pty, `mouse on`, `set-clipboard` domyślnie (`external`). Zdarzenia myszy syntetyczne (`MouseEvent` na `.xterm-screen`, z `detail: 1`). Wyniki: `result-macos-tmux-3.8.json`, `result-macos-tmux-3.4.json` (identyczne).

**Crash tmux < 3.4 na macOS (`crash-summary.txt`, `repro-osc52-crash.sh`):**

| tmux | macOS (build ze źródeł) | Linux (pakiet dystrybucji) |
|---|---|---|
| 3.2a | ❌ SIGSEGV serwera (powtarzalne) | ✅ Ubuntu 22.04 |
| 3.3a | ❌ SIGSEGV serwera | ✅ Debian 12 |
| 3.4, 3.5a | ✅ | — |
| 3.8 | ✅ (Homebrew) | — |

- Stos: `tty_set_selection` ← `screen_write_setselection` ← `copy-pipe-and-cancel`. Wywrotka następuje, gdy tmux wysyła zaznaczenie (OSC 52) do podłączonego klienta z feature `clipboard`. Kopiowanie klawiaturą też wywraca serwer. Serwer kończy pracę, a z nim **wszystkie sesje**.
- Hipoteza (niezweryfikowana): 3.2a/3.3a używają `tty_putcode_ptr2` (wariadyczne `tparm` ze wskaźnikami), a 3.4+ `tty_putcode_ss`.
- Budowa 3.4/3.5a wymagała `pkg-config`. Użyłem atrapy w scratchpadzie, bez instalowania niczego w systemie.
- **Decyzja (2026-11-30):** min. tmux = **3.4 na wszystkich platformach**. Aplikacja blokuje start sesji przy tmux < 3.4 i wyświetla komunikat z poleceniem aktualizacji. Homebrew ma 3.8, a Ubuntu 24.04 ma 3.4.
- Uwaga: test przez czas działania nadpisuje schowek systemu (`run.sh` przywraca go na końcu). Nie uruchamiać, gdy ktoś używa schowka.

| Scenariusz | Wynik |
|---|---|
| Zwykłe przeciągnięcie | xterm przekazuje zdarzenia do tmux (`mouseTrackingMode: drag`). tmux zaznacza w copy-mode, a po puszczeniu przycisku kopiuje do bufora i wysyła **OSC 52** do klienta. Handler `term.parser.registerOscHandler(52)` zapisał do schowka systemu `COPYTEST alph`, czyli to samo, co w buforze tmux (koniec zaznaczenia według semantyki tmux). |
| Shift+przeciągnięcie (macOS) | Natywne zaznaczenie xterm (`alpha bet`), bez udziału tmux. |
| Option+przeciągnięcie (macOS, `macOptionClickForcesSelection: true`) | ❌ w teście syntetycznym brak zaznaczenia. Według kodu xterm.js na macOS wymusza je Option, więc wynik może wynikać ze sztucznych zdarzeń. Do ręcznego sprawdzenia. |
| Wklejenie (`term.paste`) | Bracketed paste aktywny, pane dostał dokładnie `PASTED zażółć\n`. |

**Rozwiązanie:**
- Domyślnie zaznacza tmux (wynik jest spójny z jego historią, działa auto-przewijanie przy przeciąganiu poza krawędź), a schowek zasila OSC 52. Aplikacja rejestruje własny handler OSC 52 (~10 linii, `clipboard.writeText` w main przez IPC). Nie potrzeba nowego addonu.
- `set-clipboard external` (domyślne): OSC 52 wysyła tylko sam tmux. Programy w pane'u nie mogą pisać do schowka systemu, bo tmux blokuje ich OSC 52. Nie zmieniać na `on`.
- Natywne zaznaczenie xterm: Shift+przeciągnięcie (macOS i Linux), Option na macOS do potwierdzenia ręcznie. Skróty `Cmd+C` / `Ctrl+Shift+C` kopiują `term.getSelection()`, a `Cmd+V` / `Ctrl+Shift+V` wywołują `term.paste()`. Podpowiedź w UI przy pierwszym zaznaczeniu.
- Ręczny test w implementacji: prawdziwa mysz, Option i Shift, zaznaczenie wielu linii z przewijaniem.

**Uwaga do implementacji (znalezione przy teście):** serwer tmux uruchomiony z Node przez `execFileSync`/`spawn` z pipe'ami dziedziczy stdout i blokuje wywołującego w nieskończoność. Pierwsze `new-session` (start serwera) uruchamiać z `stdio: 'ignore'`. Kolejne polecenia klienta mogą używać pipe'ów.

## Decyzje (2026-11-30)

- Dystrybucja macOS: **wewnętrzna**, podpis ad-hoc i instrukcja `xattr`. Pkt 7 zamknięty.
- Linux w v1: **pełne wsparcie**. Pkt 3 wymaga, oprócz kontenera, testu trzech harnessów i GUI (tray, badge, libnotify) na żywej maszynie z Linuksem przed wydaniem.
- Zmiany w `requirements.md` z listy niżej: **zaakceptowane i wprowadzone**.
- Pobrania do testów 3, 8, 11: zgoda udzielona, testy wykonane.
- **Minimalne wersje** (wg rekomendacji, wprowadzone do `requirements.md` §9):
  - tmux 3.4 wszędzie (poniżej: blokada).
  - Claude Code 2.1.326, omp 19.4.0, Cursor Agent 2026.11.22 (poniżej: ostrzeżenie i tryb mniej dokładny).
  - Oficjalnie wspierane: macOS 26 i Ubuntu 24.04+, pozostałe bez gwarancji.

## Zmiany w `requirements.md` (wprowadzone 2026-11-30)

1. §4: usunąć odtwarzanie scrollbacku przez `capture-pane` przy reattach. Scrollback trzyma tmux (`mouse on`, copy-mode), klient `tmux -u attach`.
2. §5 Cursor: `hooks.json` bramkowany env (bez ścieżek i tokenu), merge z istniejącym plikiem, bez `.git/info/exclude`. `needs_input`: okno hooków + wzorzec + fallback czasowy. Uruchamianie z `--trust`.
3. §5: `exited` z `pane-died`, `session-closed` i rekonsyliacji `list-sessions`.
4. §7: Claude Code źródło `log` w v1 ze statusline (z przekazaniem statusline użytkownika). Kalibracja estymacji automatyczna z par log/terminal.
5. §9: endpoint = gniazdo unix + helper `sehd-hook`. Token tylko w env sesji. `xterm` addon `serialize` poza v1. PATH i `LANG` z `shell-env`.
6. §6: build zawsze podpisany (ad-hoc lub Developer ID).

## Otwarte

1. Maszyna z Linuksem (pulpit) do testu harnessów i GUI przed wydaniem (pkt 3).
