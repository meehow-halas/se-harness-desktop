# Aplikacja do zarządzania sesjami agentów — wymagania

Dokument powstał w rozmowie z Claude i został rozszerzony 2026-11-30. Weryfikacja wykonalności i źródła są w `feasibility.md`. Zmiany z PoC (2026-11-30) są uwzględnione; wyniki w sekcji „Wyniki PoC” tamtego pliku. Oznaczenia: ✅ potwierdzone w dokumentacji, ⚠️ potwierdzone częściowo albo heurystyka, ❌ niepotwierdzone, PoC = do sprawdzenia w prototypie.

## 1. Cel

Desktopowa aplikacja (Electron) do prowadzenia wielu sesji agentów AI naraz. Użytkownik organizuje pracę w projektach i workspace'ach. W każdym workspace uruchamia sesje, a każda sesja to terminal z uruchomionym harnessem. **Kluczowe:** agenci pracują dalej w tle, gdy użytkownik nie patrzy na sesję. Aplikacja pokazuje, co dzieje się w każdej sesji, ile ona kosztuje, i pozwala wrócić do niej w dowolnym momencie.

## 2. Model danych

```
Projekt A                      (harness: obowiązkowy)
├── Workspace A1               (harness: obowiązkowy, domyślnie z projektu)
│   └── Sesja A1.1             (harness: domyślnie z workspace'u)
└── Workspace A2
    ├── Sesja A2.1
    └── Sesja A2.2
Projekt B …
```

- **Projekt** ma nazwę, **obowiązkowy harness domyślny** i opcjonalnie domyślny katalog roboczy. Zawiera workspace'y.
- **Workspace** ma nazwę i **obowiązkowy harness**: przy tworzeniu podpowiada się harness projektu, a użytkownik może go zmienić. Opcjonalnie ma katalog roboczy (domyślnie z projektu). Reprezentuje grupę sesji, np. do pracy nad wieloma zadaniami równolegle.
- **Sesja** to jeden terminal (PTY) z jednym harnessem. Harness podpowiada się z workspace'u, a użytkownik może go zmienić. Katalog domyślnie pochodzi z workspace'u. Opcjonalnie sesja ma model, gdy profil harnessa go obsługuje.
- **Harness** to dowolny program terminalowy (omp, Claude Code, Cursor Agent). Profil harnessa zawiera: nazwę, polecenie, argumenty, zmienne środowiskowe, ikonę, opcjonalnie domyślny model, a także **adapter statusu** i **adapter zużycia** (patrz §5 i §6).
- Zmiana harnessa projektu albo workspace'u nie zmienia istniejących sesji. Dotyczy tylko nowych.

## 3. Interfejs

- **Lewa kolumna:** drzewo projektów z rozwijanymi workspace'ami i sesjami. Przy każdym węźle widać status (§5) i koszt (§7). Projekt i workspace pokazują status zagregowany: najpilniejszy stan oraz liczniki, np. „2 pracuje · 1 czeka”.
- **Prawa część (viewport):** workspace'y wybranego projektu, każdy z nazwą. W wybranym workspace są terminale jego sesji, np. jako zakładki albo siatka. Układ jest do ustalenia w UX.
- **Akcje sesji:**
  - **Zamknij widok:** chowa terminal, a proces działa dalej. To domyślne zachowanie przy zamykaniu.
  - **Zakończ sesję:** zabija proces harnessa. Wymaga potwierdzenia.
  - **Usuń:** kończy sesję, jeśli jeszcze działa, i przenosi ją do archiwum (§8).
- **Powrót do sesji:** kliknięcie w drzewie przywraca terminal z historią (scrollback), który dalej działa na żywo.
- **Nieprzeczytane:** sesja, w której zmienił się status albo pojawił się nowy output od ostatniego oglądania, jest wyróżniona.
- **Szczegóły projektu:** koszty łączne oraz rozbicie per workspace i per sesja, z archiwalnymi włącznie (§7).

## 4. Cykl życia sesji i praca w tle

- **Praca w tle w trakcie działania aplikacji (wymaganie twarde).** Zamknięcie widoku sesji, przełączenie workspace'u lub projektu, zamknięcie okna ani zminimalizowanie aplikacji nie zatrzymuje procesu harnessa.
- **Zamknięcie ostatniego okna** nie kończy aplikacji. Aplikacja zostaje w docku (macOS) albo w trayu (Linux) i dalej śledzi statusy. Wyjście następuje wyłącznie przez „Zakończ”.
- **Wyjście z aplikacji (wymaganie miękkie).** Sesje działają w tmux, na dedykowanym gnieździe aplikacji (`tmux -L <nazwa>`), więc przeżywają zamknięcie aplikacji. Po ponownym uruchomieniu aplikacja dołącza do nich przez zwykłe `tmux -u attach` w PTY, nie `-CC` (PoC). **Scrollback trzyma tmux**, a xterm.js pokazuje tylko ekran. Serwer aplikacji ma `mouse on`, `history-limit 50000` i `status off`, a kółko myszy przełącza tmux w copy-mode. Historii nie wgrywa się do xterm.
  - **Kopiowanie:** przeciągnięcie zaznacza w tmux, który po puszczeniu przycisku wysyła OSC 52 (`set-clipboard external`, domyślne, nie zmieniać na `on`). Aplikacja rejestruje handler OSC 52 w xterm.js i zapisuje tekst do schowka systemu.
  - Shift+przeciągnięcie (na macOS także Option, do potwierdzenia) daje natywne zaznaczenie xterm. `Cmd+C` / `Ctrl+Shift+C` kopiuje zaznaczenie.
  - **Wklejanie:** `Cmd+V` / `Ctrl+Shift+V` → `term.paste()` (bracketed paste).
  - Test: `poc/risk-tests/copy-paste`. Test (`poc/risk-tests/xterm-scrollback`) pokazał, że `attach` włącza alternate screen albo nadpisuje wgraną historię, a nowy output nie trafia do scrollbacku xterm. Wyszukiwanie w historii robi aplikacja przez `capture-pane -p -J -S -`. Przy wyjściu aplikacja pyta: „Zostaw sesje w tle” albo „Zakończ wszystkie sesje”.
- **Sesje nie przeżywają restartu systemu** ani zabicia serwera tmux. Po restarcie są oznaczane jako `exited`. Plan poza v1: wznowienie flagą harnessa (§10, alternatywa B).
- **Uśpienie systemu** wstrzymuje wszystko. Gdy jakaś sesja ma status `working`, aplikacja może blokować usypianie systemu (`powerSaveBlocker`), co jest ustawieniem do włączenia przez użytkownika.

## 5. Statusy sesji

| Status | Znaczenie | Źródło: adapter harnessa (dokładne) | Źródło: tmux (v1: tylko `exited` i dialog Cursora) |
|---|---|---|---|
| `starting` | Proces uruchomiony, harness jeszcze się nie zgłosił | spawn | spawn |
| `working` | Agent pracuje | Claude Code `UserPromptSubmit`/`PreToolUse`, omp `agent_start`, Cursor `beforeSubmitPrompt` | — (heurystyka wycofana z v1) |
| `needs_input` | Agent jest zablokowany i czeka na decyzję użytkownika (zgoda na narzędzie, dialog) | Claude Code `PermissionRequest`, `Notification` (`permission_prompt`, `elicitation_dialog`), omp `tool_approval_requested`, Cursor: dialog zgody w terminalu (`tmux capture-pane`) | — (Cursor: dialog w terminalu, patrz niżej) |
| `idle` | Agent skończył turę i czeka na kolejne polecenie (to też może być pytanie zadane w treści odpowiedzi) | Claude Code `Stop`, omp `agent_end`/`session_stop`, Cursor `stop` | — (heurystyka wycofana z v1) |
| `error` | Tura przerwana błędem API | Claude Code `StopFailure` | — |
| `exited` | Proces harnessa zakończony, z kodem wyjścia | `SessionEnd` / `session_shutdown`, Cursor `sessionEnd` | `pane-died` + `remain-on-exit` (kod wyjścia), `session-closed` (`kill-session`), rekonsyliacja `list-sessions` przy starcie, po wybudzeniu i co 30 s (`kill-server`, restart) |
| `unknown` | Brak danych, np. po ponownym dołączeniu, zanim przyjdzie zdarzenie | — | — |

- **Priorytet agregacji** (dla workspace'u i projektu): `needs_input` > `error` > `idle (nieprzeczytany)` > `working` > `idle` > `exited`.
- **Każdy profil harnessa deklaruje adapter statusu:** w v1 tylko `hooks` (dokładny). Na starcie:
  - Claude Code: `hooks`, wstrzykiwane per sesja przez `--settings`. PoC potwierdził `UserPromptSubmit`, `PermissionRequest`, `Stop`, `SessionEnd`. `Notification` i `StopFailure` nie zweryfikowane.
  - omp: `hooks` przez `--hook` (moduł TypeScript z `pi.on(...)`, nie polecenie shell). Idle = `agent_end` z `willContinue` ≠ true. `session_stop` przychodzi wcześniej i nie jest pewnym znacznikiem idle.
  - Cursor Agent: `hooks` (tryb interaktywny). `sessionStart` → `starting`, `beforeSubmitPrompt` → `working`, `stop` → `idle`, `sessionEnd` → `exited`. `needs_input` z hooków nie wynika: `preToolUse` i `beforeShellExecution` odpalają się przed zgodą, `afterShellExecution` po wykonaniu. Decyzja: `needs_input` dla Cursor wykrywa adapter, który łączy hooki z odczytem terminala:
    - `beforeShellExecution`/`preToolUse` otwiera okno kandydujące, a `afterShellExecution`/`stop`/`sessionEnd` je zamyka.
    - Tylko w oknie adapter odpytuje `capture-pane -p` (co 500 ms). Szuka wzorców z pliku konfiguracyjnego adaptera: `Run this command\?`, `Waiting for approval\.\.\.`, `\(esc or n\)`.
    - Gdy okno trwa dłużej niż 4 s bez dopasowania, sesja dostaje słabszy status „możliwe oczekiwanie”.
    - `cursor_version` z `sessionStart` porównuje się z listą wersji przetestowanych. Fixture'y dialogów per wersja trzymamy w repo, a test regresji uruchamiamy przy aktualizacji CLI.
    - Cursor startuje z `--trust`, bo użytkownik wskazał katalog. Dodatkowo `starting` dłużej niż 10 s → odczyt ekranu (`Workspace Trust Required`, dialog zaufania Claude Code) → `needs_input`.
    - Tryb `-p` nie uruchamia hooków (PoC). Zabicie sesji tmux nie wysyła `sessionEnd`, więc `exited` wykrywa tmux (tabela wyżej).
  - `.cursor/hooks.json` w katalogu projektu jest **bramkowany zmienną środowiskową**: komenda `sh -c '[ -n "$SEHD_HOOK" ] && exec "$SEHD_HOOK" <event> || echo {}'`, bez ścieżek bezwzględnych i bez tokenu. Cursor uruchomiony ręcznie nie wysyła zdarzeń (test `poc/risk-tests/cursor-env-hooks`). `--plugin-dir` nie wystarcza, bo nie odpala `beforeSubmitPrompt` ani `stop`. Zapis następuje przy tworzeniu projektu, po zgodzie z podglądem. Istniejący plik jest uzupełniany o wpisy aplikacji (merge per zdarzenie), a nie nadpisywany. `.git/info/exclude` nie jest potrzebny, więc o commitowaniu decyduje użytkownik. Usunięcie projektu kasuje tylko wpisy aplikacji, po zgodzie.
  - Heurystyka tmux (`working`/`idle`) wycofana z v1: PoC pokazał, że nie odróżnia ich wiarygodnie, a wszystkie harnessy v1 mają hooki. Tmux zostaje do `exited` (`pane-died`) i odczytu dialogu zgody Cursora.
- **Hooki raportują do aplikacji** przez gniazdo unix (`<userData>/run/status.sock`, katalog `0700`) wspólnym helperem `sehd-hook <harness> <event>`. Helper czyta JSON ze stdin, a `SEHD_TOKEN` i `SEHD_HOOK` bierze z env sesji (`env VAR=… <cmd>` w komendzie tmux). Hooki **nie mogą modyfikować plików konfiguracyjnych użytkownika**: wstrzykuje się je wyłącznie flagami CLI lub przez zmienne środowiskowe sesji.
- **`idle` i `needs_input` są rozróżniane tylko wtedy, gdy harness ma zdarzenie zgody (Claude Code, omp) albo adapter czyta dialog zgody w terminalu (Cursor).** Pytanie zadane przez agenta zwykłym tekstem kończy turę, więc wygląda jak `idle`. Interfejs traktuje oba stany jako „ruch użytkownika”, a `needs_input` oznacza mocniej.
- **„Paused” nie wchodzi do v1.** Żaden ze sprawdzonych harnessów nie dokumentuje pauzy. Zatrzymanie procesu sygnałem w trakcie zapytania do API grozi zerwaniem połączenia. Zamiast pauzy użytkownik przerywa agenta natywnie w terminalu (np. Esc lub Ctrl+C).

## 6. Powiadomienia

- **Desktopowe powiadomienie** przy przejściu sesji w `needs_input`, `idle` lub `error`, gdy użytkownik nie patrzy na tę sesję. Konfigurowalne per status. Na macOS wymaga podpisanej aplikacji. Niepodpisany build zwraca `failed`, a podpisany ad-hoc wyświetla powiadomienie (PoC). Dystrybucja jest wewnętrzna (decyzja 2026-11-30), więc buildy podpisujemy ad-hoc (`codesign -s -`) i dołączamy instrukcję `xattr -dr com.apple.quarantine`. Developer ID nie jest potrzebny.
- **Licznik na ikonie** (dock na macOS, launcher na Linuksie) pokazuje liczbę sesji wymagających uwagi.
- **Ikona w trayu** pokazuje stan zbiorczy i daje szybkie przejście do sesji.

## 7. Zużycie tokenów i koszty

**Decyzja:** szacunki są akceptowalne i stanowią podstawowe źródło danych.

**Źródła danych:**
1. **Estymacja z terminala (fallback).** Liczenie znaków wejścia i wyjścia po usunięciu sekwencji ANSI, przeliczanych na tokeny współczynnikiem per harness. Współczynnik aplikacja kalibruje sama z par (znaki terminala, tokeny z logu). Wynik jest zaniżony. Oznaczane jako `estimate`.
2. **Logi lub telemetria harnessa.** Oznaczane jako `log`. W v1:
   - Cursor: usage z hooka `stop` (PoC ✅).
   - Claude Code: statusline wstrzyknięty przez `--settings` (test ✅).
   
   Plan poza v1 (opcjonalnie, później): omp (JSONL, usage i koszt per wiadomość).
   - **omp:** JSONL w `~/.omp/agent/sessions` (lub `PI_CODING_AGENT_SESSION_DIR`), z usage, kosztem i modelem per wiadomość.
   - **Claude Code:** statusline (`--settings '{"statusLine":…}'`). Payload zawiera `model.id`, `cost.total_cost_usd`, `context_window.total_input_tokens`/`total_output_tokens` (wartości skumulowane) oraz `current_usage` z rozbiciem na cache read i cache creation.
     - Rekord tury to różnica migawek między `UserPromptSubmit` a `Stop`. Ostatnia migawka może przyjść ~300 ms po `Stop`, więc rekord zamyka się przy następnej migawce albo po 2 s.
     - Koszt bierzemy z `total_cost_usd`.
     - Skrypt aplikacji wywołuje statusline użytkownika (odczyt `~/.claude/settings.json`) i przekazuje jego wynik.
     - Hook `Stop` nie zawiera usage (PoC). Transkryptu nie używamy, bo jego format jest wewnętrzny. OTel poza v1.
   - **Cursor Agent:** przez hook `stop` (tryb interaktywny, PoC ✅): `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_write_tokens`, `model`. Źródło `log`. Brak rozbicia cache write na 5 min / 1 h, więc model cennika (§5) musi to uwzględnić. Tryb `-p` nie wywołuje hooków.

Proxy (`ANTHROPIC_BASE_URL` / `OPENAI_BASE_URL`) zostało odrzucone, bo przy subskrypcji lub prepaid nie gwarantuje przechwycenia ruchu.

**Rekord zużycia** (jeden wiersz = jedna tura modelu): `id`, `session_id`, `workspace_id`, `project_id`, zdenormalizowane `project_name`, `workspace_name`, `session_name`, `harness`, `model`, `model_source` (`log` / `config`), `input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_write_5m_tokens`, `cache_write_1h_tokens`, `cache_write_unknown_tokens`, `context_tier` (`base` / `long` / `unknown`), `mode` (`standard` / `batch` / `flex` / `fast`), `source` (`log` / `estimate`), `cost_usd_equiv` (`NULL`, gdy brak ceny), `price_version`, `ts`.
- Cache write nie jest jedną kolumną, bo cena zależy od TTL. Gdy harness podaje tylko sumę (Cursor), wartość idzie do `cache_write_unknown_tokens`, jest wyceniana po cenie 5 min (zaniżenie, do decyzji) i oznaczona `estimate`.
- `context_tier` liczony z rozmiaru promptu tury (wejście + cache read + cache write). Brak danych: `unknown`, cena z progu `base`, oznaczona `estimate`.
- `mode`: domyślnie `standard`. Inny tryb tylko wtedy, gdy log go podaje.

**Model:** pochodzi z logów, a gdy ich brak, z profilu lub ustawienia sesji i jest wtedy oznaczony „z konfiguracji”. Zmiana modelu w trakcie sesji zapisuje się jako nowy segment.

**Cennik:** tabela `price` w bazie, ładowana przy starcie z pliku w zasobach aplikacji (`pricing/<wersja>.json`) i nadpisywalna przez użytkownika. Klucz: `provider`, `model`, `token_type` (`input`, `output`, `cache_read`, `cache_write_5m`, `cache_write_1h`), `context_tier` (zakres tokenów promptu albo `any`), `mode`, `valid_from`, `valid_to`, `usd_per_mtok`, `source_url`. Koszt = Σ(tokeny × cena / 1 000 000). Brak wpisu → `cost_usd_equiv = NULL`, bez zgadywania. Cennik nie jest w kodzie. Wersja cennika (`price_version`) zapisywana w każdym rekordzie. Koszty opisujemy jako „równoważnik cen API”.
- Źródło cen: publiczny cennik Anthropic (kolumny: base input, 5m i 1h cache writes, cache hits, output).
- Claude Code: koszt `total_cost_usd` ze statusline, oznaczony jako „podany przez harness”.
- Cursor (np. `composer-2.5`) i omp poza Anthropic: brak zweryfikowanych cen. Dla omp koszt z logu (`cost`), gdy wejdzie adapter logów. Dla Cursor `NULL` i ręczny wpis ceny w ustawieniach. Cache write Cursora → `cache_write_unknown_tokens`.

**Prezentacja:**
- Przy sesji i przy workspace: tokeny i koszt.
- W szczegółach projektu: suma łączna oraz rozbicie per workspace i per sesja, z filtrem „z archiwalnymi”.
- Wartości `estimate` są wizualnie odróżnione od `log`.

## 8. Archiwum

- Usunięcie sesji lub workspace'u to **soft delete** (`deleted_at`). Proces jest kończony, ale rekordy zużycia, metadane i koszty zostają.
- Rekordy zużycia przechowują zdenormalizowane nazwy projektu, workspace'u i sesji, więc raporty są czytelne także po usunięciu tych obiektów.
- Archiwalne elementy są domyślnie ukryte w drzewie i widoczne w szczegółach projektu oraz w raportach kosztów.
- Twarde usunięcie projektu, łącznie z historią, to osobna akcja z potwierdzeniem.
- Do decyzji: czy archiwum przechowuje także ostatni scrollback sesji, a jeśli tak, z jakim limitem rozmiaru.

## 9. Wymagania techniczne

- **Platformy v1:** macOS i Linux, oba z pełnym wsparciem (decyzja 2026-11-30).
  - **Oficjalnie wspierane (testowane):** macOS 26 (arm64) oraz Ubuntu 24.04+ (platforma referencyjna Linuksa). Inne wersje macOS i inne dystrybucje działają bez gwarancji, o ile spełniają minimalne wersje narzędzi poniżej. Minimalnej wersji macOS wymaganej przez Electron 45 nie sprawdzano.
  - Linux: kontener Debian 12 przeszedł (tmux, node-pty, Electron 45). Przed wydaniem test na żywej maszynie z Ubuntu 24.04 i pulpitem (`open-risks.md` pkt 3).
- **Minimalne wersje narzędzi użytkownika** (decyzja 2026-11-30, minimum = wersja przetestowana). Aplikacja sprawdza wersje przy starcie i przy tworzeniu profilu harnessa:

  | Narzędzie | Minimum | Poniżej minimum | Od czego zależy |
  |---|---|---|---|
  | tmux | **3.4** (wszystkie platformy) | **Blokada** startu sesji z komunikatem i poleceniem aktualizacji | Na macOS 3.2a i 3.3a wywracają serwer przy kopiowaniu (OSC 52), co kończy wszystkie sesje. 3.4 przeszedł pełny zestaw i kopiowanie. Jedna reguła zamiast osobnej dla każdej platformy. |
  | Claude Code | 2.1.326 | Ostrzeżenie, harness dopuszczony. Zużycie oznaczane jako `estimate`, gdy statusline nie dostarczy pól. | Hooki przez `--settings`, payload statusline (`cost`, `context_window`). |
  | omp | 19.4.0 | Ostrzeżenie, harness dopuszczony | `--hook` (moduł TS), `agent_end.willContinue`. |
  | Cursor Agent | 2026.11.22 | Ostrzeżenie, harness dopuszczony. `needs_input` tylko z fallbacku czasowego. | Hooki w trybie interaktywnym, wzorce dialogu zgody. |

  - Wersję odczytuje się z `--version` (Cursor dodatkowo z `cursor_version` w `sessionStart`). Wersje nowsze niż przetestowane są dopuszczane bez ostrzeżenia. Ich zgodność pilnują testy regresji (fixture'y dialogów Cursora, payload statusline).
  - Składniki dostarczane z aplikacją (Electron 45, node-pty 1.1.0, xterm.js 6, better-sqlite3 13.2.0) są przypięte w paczce i nie zależą od systemu użytkownika.
  - Plan poza v1: własny tmux w paczce aplikacji (§10, E).
- **Electron i React** w rendererze. Komunikacja renderer ↔ main przez IPC, z `contextBridge` w preload.
- **Terminal:** `@xterm/xterm` 6.0.0 z addonami z tego samego wydania, przypiętymi do dokładnych wersji: fit 0.11.0, webgl 0.19.0, search 0.16.0 (wyszukiwanie tylko na ekranie, w historii przez `capture-pane`), web-links 0.12.0. `serialize` i `headless` poza v1 (scrollback trzyma tmux). WebGL: obsłużyć `onContextLoss` i przejść na renderer DOM. PoC: `onContextLoss` odpala się ~3 s po utracie kontekstu (addon czeka na restore), więc fallback jest opóźniony.
- **PTY:** oficjalny `node-pty` 1.1.0 w procesie głównym, który uruchamia klienta tmux. Domyślnie przebudowa przez `@electron/rebuild`. Prebuild z npm wymaga `chmod +x` na `spawn-helper` (PoC: bez tego `posix_spawnp failed`).
- **Pakowanie:** `electron-builder` z `asarUnpack: ["**/node_modules/node-pty/**"]`. Builder sam przebudowuje node-pty, a `build/Release/spawn-helper` zachowuje `+x` (test ✅).
- CI sprawdza `+x` w `app.asar.unpacked` i uruchamia test dymny PTY w spakowanej aplikacji.
- macOS: podpis ad-hoc (`mac.identity: "-"`) z entitlementem `com.apple.security.cs.disable-library-validation` albo `hardenedRuntime: false`.
- **Backend sesji:** tmux na dedykowanym gnieździe (`-L`), z ustawieniami `remain-on-exit`, `mouse on`, `history-limit 50000`, `status off` i hookami `pane-died` i `session-closed`. Klient `tmux -u` (bez UTF-8 tmux zamienia znaki spoza ASCII na `_`). Start serwera (pierwsze `new-session`) z Node tylko z `stdio: 'ignore'`, bo serwer dziedziczy pipe'y i blokuje wywołującego. Zmienne sesji przez prefiks `env` w komendzie (monitor-activity, monitor-silence, monitor-bell i alert-* wycofane z v1). Aplikacja sprawdza obecność tmux w PATH i jego minimalną wersję: **3.4** na wszystkich platformach (tabela „Minimalne wersje narzędzi użytkownika”, uzasadnienie w `poc/risk-tests/copy-paste/crash-summary.txt`). Tryb dołączania: `attach` w PTY.
- **PATH i locale** po uruchomieniu z Findera lub launchera: `shell-env` (powłoka logowania). Import `PATH`, `LANG` i `LC_*`. Gdy brak `LANG`, ustawić `en_US.UTF-8` dla sesji. Ścieżki CLI zapisane w profilu harnessa.
- **Podpis:** build zawsze podpisany, ad-hoc (dystrybucja wewnętrzna).
- **Baza:** SQLite przez `better-sqlite3` 13.2.0.
- **Lokalny endpoint statusów:** gniazdo unix w katalogu `0700` i helper `sehd-hook`.
  - Token: 256 bit, per sesja, tylko w env sesji (nie w plikach ani w argumentach).
  - Mapa token → sesja: zdarzenie zmienia wyłącznie sesję przypisaną do tokenu.
  - Limit 1 MB, token unieważniany przy `exited`.
  - Testy akceptacyjne: brak tokenu → 401, cudzy token nie zmienia sesji docelowej, token po `exited` → 401, payload > 1 MB → 413.

## 10. Alternatywy (do rozważenia)

- **A. Gotowe narzędzia zamiast budowy od zera.** Istnieją aplikacje o zbliżonym zakresie: równoległe sesje, statusy „needs input”, worktree. Przykłady: Claude Code desktop, Superset, Switchboard, Code Bar, FleetCode. Przed implementacją warto ocenić, czy któreś pokrywa wymagania, zwłaszcza dowolne harnessy i koszty. Ich dojrzałości nie zweryfikowano.
- **B. Wznowienie zamiast persystencji procesu.** Wyjście z aplikacji zabija sesje, a po starcie aplikacja wznawia rozmowę flagą harnessa (`--resume` / `-c`). **Odrzucone 2026-11-30 na rzecz tmux.** Plan poza v1: opcjonalne wznowienie po restarcie systemu (§4).
- **D. Git worktree per sesja.** Sesje w jednym workspace pracujące równolegle w tym samym katalogu mogą sobie wzajemnie nadpisywać zmiany. Opcja „izolowany worktree” przy tworzeniu sesji. Niezweryfikowane, plan poza v1 (propozycja na kolejne wersje).
- **E. Własny tmux w paczce aplikacji (feature po v1, zaakceptowany 2026-11-30).** Aplikacja dostarcza własną binarkę tmux w przypiętej, przetestowanej wersji i używa jej zamiast tmux z systemu.
  - **Cel:** brak zależności od wersji tmux u użytkownika (crash < 3.4 na macOS, różnice trybów myszy między wersjami) i jedna macierz testów. Wsparcie systemów bez tmux ≥ 3.4 w repozytorium (np. Ubuntu 22.04, Debian 12) i użytkowników bez tmux.
  - **Zakres:**
    - Build tmux ze źródeł w CI dla macOS arm64 i x64 oraz Linux x64 i arm64, ze statycznie linkowanymi `libevent` i `utf8proc` oraz `ncurses`/terminfo (lub z dołączonym terminfo `xterm-256color`).
    - Binarka w `app.asar.unpacked` z `+x`, podpisana razem z aplikacją (ad-hoc na macOS).
    - Ten sam zestaw `poc/risk-tests/tmux-suite` i test kopiowania na każdej platformie w CI.
  - **Zachowanie:** domyślnie tmux z paczki. Ustawienie „użyj tmux z systemu” zostaje jako opcja, z tym samym minimum (3.4).
  - **Kwestie:**
    - Licencja: tmux ISC, libevent BSD, ncurses X11, utf8proc MIT. Wymagane dołączenie tekstów licencji.
    - Aktualizacje bezpieczeństwa tmux leżą po stronie aplikacji.
    - Migracja: sesje działające na serwerze systemowego tmux zostają na nim do zakończenia. Nowe sesje startują na tmux z paczki, a oba serwery mają osobne gniazda `-L`.
- **C. Tryby strukturalne (RPC/ACP)** zamiast TUI w terminalu, np. `omp --mode rpc`. Dają dokładne statusy i usage, ale wymagają własnego UI czatu zamiast natywnego terminala harnessa. Poza zakresem v1.

## 11. Zakres pierwszej wersji

1. Projekty, workspace'y i sesje z dziedziczeniem harnessa. Terminal xterm.js + node-pty + tmux.
2. Praca w tle: zamknięcie widoku i okna nie zabija sesji. Wyjście z aplikacji z wyborem „zostaw / zakończ”.
3. Statusy: adapter hooków dla omp, Claude Code i Cursor (tryb interaktywny), tmux tylko do `exited` (`pane-died`) i odczytu dialogu zgody Cursora. Agregacja i powiadomienia.
4. Profile harnessów, zapis w bazie, soft delete i archiwum.
5. Usage z logu: Cursor (hook `stop`) i Claude Code (statusline). Dla omp i innych profili estymacja tokenów z terminala. Koszty per sesja, workspace i projekt.
6. Plan poza v1 (nie wchodzi do v1): adapter logów omp, OTel Claude Code, pełny cennik, worktree, własny tmux w paczce (E).

## 12. Otwarte kwestie

- Stan wątpliwości technicznych: `open-risks.md` (wszystkie zamknięte lub rozwiązane projektowo). Przed wydaniem: test na żywej maszynie z Linuksem i pulpitem (harnessy, powiadomienia, tray, badge).
- **Cursor Agent:** hooki działają w trybie interaktywnym, tryb `-p` ❌. Dialog zaufania pojawia się w nowym folderze, więc sesje startują z `--trust`. Rozstrzygnięte (2026-11-30): wstrzyknięcie przez bramkowany `hooks.json`, `needs_input` z okna hooków i wzorca, `exited` przez tmux.
- Sposób logowania użytkowników (API, subskrypcja, prepaid) nie zmienia opisu kosztów („równoważnik cen API”).
- Retencja scrollbacku w archiwum.
