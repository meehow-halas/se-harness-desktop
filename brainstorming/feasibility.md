# Weryfikacja wykonalności — `requirements.md`

Data weryfikacji: 2026-11-30. Źródła: oficjalna dokumentacja, repozytoria, rejestr npm (`npm view`, zawartość tarballi `npm pack`). Nic nie przyjęto z pamięci. Gdy źródło jest nieoficjalne (blog, forum, narzędzia firm trzecich), jest to zaznaczone.

Legenda: ✅ potwierdzone w źródle · ⚠️ potwierdzone częściowo albo tylko w źródle nieoficjalnym · ❌ niepotwierdzone albo sprzeczne ze źródłem · ⏸ nie da się zweryfikować, bo wymaganie nie jest rozstrzygnięte

## Werdykt

**Brak zielonego światła według przyjętego kryterium (100% potwierdzone w dokumentacji).**

Rdzeń wersji 1 (Electron + xterm.js + node-pty + SQLite + estymacja tokenów + omp) jest potwierdzony w dokumentacji, z jednym zastrzeżeniem: PTY trzeba trzymać w procesie głównym, a nie w `utilityProcess`. Nie ma blokera technicznego dla zakresu z §7 pkt 1–4.

Kryterium 100% nie jest spełnione z czterech powodów:
1. Część wymagań nie jest rozstrzygnięta (§6), więc nie da się ich zweryfikować (⏸).
2. Część rozwiązań działa w praktyce, ale nie jest opisana w oficjalnej dokumentacji (⚠️). Szczegóły w tabelach.
3. Dla Cursor Agent nie ma udokumentowanego lokalnego źródła zużycia tokenów (❌). Dotyczy tylko opcjonalnych logów, czyli §5 pkt 2.
4. Model danych cennika z §5 jest za prosty względem aktualnych cenników (❌). To wymaga zmiany wymagania, nie technologii.

## 1. Stos technologiczny (§4)

| Wymaganie | Status | Ustalenia |
|---|---|---|
| Electron | ✅ | Aktualny stable: 45.5.0 (24.11.2026), z Node.js 24.22.3. Wspierane są 3 ostatnie wersje główne. [releases](https://releases.electronjs.org), [timelines](https://www.electronjs.org/docs/latest/tutorial/electron-timelines) |
| IPC + `contextBridge` w preload | ✅ | `contextBridge.exposeInMainWorld`. `contextIsolation` jest domyślnie włączone od Electrona 12. Od wersji 29 nie da się przekazać `ipcRenderer` przez bridge, więc trzeba wystawić konkretne funkcje. [context-bridge](https://www.electronjs.org/docs/latest/api/context-bridge) |
| `@xterm/xterm` | ✅ | 6.0.0 (npm). Wersja 6 jest wersją łamiącą zgodność: usunięto renderer canvas (zalecany DOM albo WebGL), zmienił się viewport i obsługa alt. Używany w VS Code, a README mówi, że działa w Electronie. [releases](https://github.com/xtermjs/xterm.js/releases), [README](https://github.com/xtermjs/xterm.js) |
| Addony: fit, webgl, search, web-links, serialize | ⚠️ | Wszystkie istnieją i zostały opublikowane razem 27.11.2026: fit 0.11.0, webgl 0.19.0, search 0.16.0, web-links 0.12.0, serialize 0.14.0. **Żaden nie deklaruje `peerDependencies`**, więc zgodność z xterm 6 nie jest formalnie udokumentowana. Przemawia za nią tylko wspólny release. README `addon-serialize` 0.14.0 (z tarballa): „⚠️ This is an experimental addon that is still under construction ⚠️”. WebGL: dokumentacja zaleca obsłużyć `onContextLoss` i przejść na renderer DOM. |
| `node-pty` w procesie głównym | ✅ | npm `latest` = 1.1.0. Paczka używa `node-addon-api` (Node-API). Tarball zawiera prebuildy `darwin-arm64`, `darwin-x64`, `win32-arm64`, `win32-x64`. **Brak prebuildów dla Linuksa**, tam działa `node-gyp rebuild`, więc potrzebny jest toolchain C++. README: „Node.JS 16 or Electron 19 is required”. Windows: ConPTY, Windows 10 1809+. [repo](https://github.com/microsoft/node-pty) |
| `node-pty` w `utilityProcess` | ❌ | Dokumentacja `utilityProcess` nie mówi nic o natywnych addonach. README node-pty ostrzega tylko: „not thread safe … across multiple worker threads”. **Nieudokumentowane.** Rozwiązanie: PTY w procesie głównym albo PoC. [utility-process](https://www.electronjs.org/docs/latest/api/utility-process) |
| Przebudowa pod Electrona | ✅ | Oficjalna ścieżka to `@electron/rebuild` (4.2.1). Electron Forge robi to automatycznie. [native modules](https://www.electronjs.org/docs/latest/tutorial/using-native-node-modules). Że prebuildy Node-API działają w Electronie bez przebudowy, nie potwierdza ani Electron, ani node-pty. Node gwarantuje stabilność ABI Node-API tylko dla samego Node.js ([abi-stability](https://nodejs.org/en/learn/modules/abi-stability)). Przebudowa jest więc bezpieczną ścieżką domyślną. |
| `@homebridge/node-pty-prebuilt-multiarch` | ⚠️ (zbędny) | Istnieje (0.15.0). Według listingu nie ma prebuildów dla Electrona 28. Skoro oficjalny node-pty ma już prebuildy, zalecam usunąć fork z wymagań. |
| PATH z Findera (macOS / Linux) | ✅ | `fix-path` 5.0.0: tylko ESM, Node ≥20, „macOS and Linux”. Znany problem: spakowana aplikacja uruchomiona z Findera może nie zamykać się poprawnie. [fix-path](https://github.com/sindresorhus/fix-path) |
| PATH z menu Start (Windows) | ❌ | `fix-path` nie obsługuje Windowsa. Nie znalazłem oficjalnego źródła opisującego zachowanie PATH w Electronie uruchamianym z menu Start. |
| Sprawdzenie polecenia w PATH | ⚠️ | `which` 7.0.0 (wymaga Node `^24.15.0`, Electron 45 ma 24.22.3, więc pasuje). Obsługi PATHEXT na Windowsie nie potwierdziłem, bo strona npm zwróciła 403. |
| SQLite: `better-sqlite3` | ✅ / ⚠️ | 13.2.0, Node-API (`node-addon-api ^8`), prebuildy dla darwin, linux (w tym musl) i win32 na x64 i arm64. README nie wspomina o Electronie. Pokrywa to ogólna ścieżka `@electron/rebuild`. [repo](https://github.com/WiseLibs/better-sqlite3) |
| SQLite: `node:sqlite` | ❌ (jako stabilne) | „Stability: 1.2 – Release candidate” dopiero od Node 25.7. Electron 45 ma Node 24, gdzie moduł jest jeszcze eksperymentalny. [sqlite](https://nodejs.org/api/sqlite.html) |
| Framework web | ⏸ | Nierozstrzygnięty. Nie blokuje, bo xterm.js nie zależy od frameworka. |

## 2. Wymagania funkcjonalne (§3)

| Wymaganie | Status | Uwagi |
|---|---|---|
| Wybór harnessa, domyślny globalnie i per workspace | ✅ | Logika aplikacji. Harness to polecenie uruchamiane przez `pty.spawn`. |
| Wiele sesji równolegle w osobnych PTY | ✅ | Każde wywołanie `pty.spawn` tworzy osobny proces. Udokumentowanego limitu nie ma. |
| Sprawdzenie polecenia w PATH | ✅ macOS/Linux, ⚠️ Windows | Patrz tabela w §1. |
| Odtworzenie terminala po przełączeniu workspace'u | ✅ / ⚠️ | Wariant A: instancje `Terminal` żyją w tle, a odtwarzana jest tylko część widoczna. Wariant B: `@xterm/headless` 6.0.0 w procesie głównym razem z `addon-serialize`. README xterm.js wprost opisuje to użycie: „so it can get all state restored upon reconnection”. Addon jest jednak oznaczony jako eksperymentalny. |
| Szacunkowe tokeny per sesja, sumy per workspace i projekt | ✅ | Usuwanie sekwencji ANSI: `strip-ansi` 7.2.0. Współczynnik znaki→tokeny trzeba skalibrować per harness na danych z logów (omp je ma, patrz §3). |
| Koszt w $ z zaznaczeniem „równoważnik cen API” | ✅ | Cenniki są publiczne (patrz §4). |

## 3. Harnessy — logi, model, zużycie (§5 pkt 2, §6)

| Harness | Logi lokalne | Model | Zużycie | Status |
|---|---|---|---|---|
| **omp** (oh-my-pi, MIT) | JSONL w `~/.omp/agent/sessions/<projekt>/<ts>_<id>.jsonl`, nadpisywane przez `PI_CODING_AGENT_SESSION_DIR`. [session-format](https://omp.sh/docs/session-format), [env](https://omp.sh/docs/env) | per wiadomość (`provider`, `model`) | `usage.{input,output,cacheRead,cacheWrite,totalTokens,cost}` per wiadomość asystenta | ✅ |
| **Claude Code** | `transcript_path` (hooks, statusline). Dokumentacja: „the transcript format is internal and can change between versions”. [monitoring](https://code.claude.com/docs/en/monitoring-usage) | statusline: `model.id`. OTel: atrybut `model` | Stabilna, udokumentowana ścieżka: OpenTelemetry `claude_code.token.usage` (type: input/output/cacheRead/cacheCreation) oraz `claude_code.cost.usage`. Statusline: `cost.total_cost_usd`. [statusline](https://code.claude.com/docs/en/statusline) | ✅ przez OTel lub statusline, ⚠️ przez transkrypt |
| **Cursor Agent** | Lokalne transkrypty JSONL **bez usage**. Jest feature request: [forum](https://forum.cursor.com/t/record-token-usage-in-local-agent-transcripts/175149) | `--model` w [CLI](https://cursor.com/docs/cli/reference/parameters) | Hook `stop` ma zawierać token usage, ale to informacja tylko z forum. W trybie ACP usage brak ([bug](https://forum.cursor.com/t/cursor-agent-acp-never-reports-token-usage-over-acp-though-p-output-format-json-does/171923)). OTel tylko w Enterprise. | ❌ |

Upstream omp to Pi ([docs.pi.dev](https://docs.pi.dev/latest/session-format.md)). Ma ten sam format v3 i `PI_CODING_AGENT_SESSION_DIR`, a jego stopka TUI pokazuje model, kontekst i koszt.

## 4. Cennik (§5)

| Element | Status | Ustalenia |
|---|---|---|
| Ceny Anthropic | ✅ | Kolumny: „Base input · 5m cache writes · 1h cache writes · Cache hits and refreshes · Output”. [pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| Ceny OpenAI | ✅ | Kolumny Input / Cached input / Output, osobno Standard, Batch, Flex i Fast. [pricing](https://developers.openai.com/api/docs/pricing) |
| Maszynowo czytelny cennik (LiteLLM) | ⚠️ | Plik `model_prices_and_context_window.json` istnieje (około 5 MB). Nazw pól nie zweryfikowałem. |
| **Model danych „cena per model i typ tokenu”** | ❌ | Ceny zależą też od **TTL zapisu cache** (5m i 1h), od **długości kontekstu** (np. Haiku 5.5 „for prompts up to 100,000 tokens”, gpt-5.5 „<272K”) i od **trybu** (Batch −50%, Flex, Fast). Rekord zużycia z §5 nie ma tych wymiarów. |

## 5. Persystencja sesji po restarcie (§6)

| Wariant | Status | Ustalenia |
|---|---|---|
| tmux jako backend | ✅ macOS/Linux, ❌ Windows | `tmux -CC` z `attach-session`, wyjście jako `%output`, kontrola przepływu `pause-after`. Strona nie wspomina o Windowsie. [Control-Mode](https://github.com/tmux/tmux/wiki/Control-Mode) |
| zellij jako backend | ❌ | Udokumentowany jest tylko system pluginów WASM. Nie znalazłem udokumentowanego API do dołączenia z zewnątrz. |
| Osobny proces-demon z node-pty | ⚠️ | Node opisuje `detached` dla `child_process` ([docs](https://nodejs.org/api/child_process.html)). node-pty tej opcji nie dokumentuje. Wykonalne przez własny demon, ale bez oficjalnego wzorca. |
| Decyzja | ⏸ | Wymaganie nierozstrzygnięte. |

## 6. Wymagane decyzje i poprawki wymagań

1. **Platformy docelowe.** §4 wspomina menu Start, więc w zakresie jest Windows. To wyklucza tmux i `fix-path` na tej platformie, a PATH na Windowsie jest niezweryfikowany (❌). Najprostsza opcja: wersja 1 tylko na macOS (i ewentualnie Linux).
2. **PTY w procesie głównym.** Zmienić §4 z „main (lub `utilityProcess`)” na „main”. `utilityProcess` dopuścić dopiero po PoC.
3. **Usunąć `@homebridge/node-pty-prebuilt-multiarch`.** Oficjalny `node-pty` 1.1.0 ma prebuildy dla macOS i Windows.
4. **SQLite = `better-sqlite3`.** `node:sqlite` nie jest stabilny w Node 24, którego używa Electron 45.
5. **Zablokować wersję xterm 6.0.0 i zestaw addonów z tego samego release'u.** Serialize jest eksperymentalny, więc preferować wariant A (żywe instancje) do przełączania workspace'ów.
6. **Rozszerzyć model cennika i rekordu zużycia.** Dodać TTL cache write (5m/1h), próg kontekstu (tier) i tryb (standard/batch/flex/fast).
7. **Zawęzić listę harnessów w adapterach logów:** omp ✅ i Claude Code (OTel) ✅. Cursor wyłącznie z estymacji ❌.
8. **Rozstrzygnąć §6:** persystencja po restarcie (tmux czy brak), framework web, zakres odtwarzania stanu.

### Rozstrzygnięcia (2026-11-30)

- Pkt 1: v1 obejmuje macOS i Linux, więc pozycje ❌ dotyczące Windowsa wypadają z zakresu.
- Pkt 8: persystencja przez tmux (✅ macOS/Linux), odtwarzanie scrollbacku, React (⏸ → rozstrzygnięte).
- Pkt 2–6: przyjęte bez zmian (PTY w procesie głównym, oficjalny `node-pty`, `better-sqlite3`, xterm 6.0.0 z przypiętymi addonami, pełny model cennika).
- Pkt 7: adaptery dla omp ✅, Claude Code ✅ (OTel lub statusline) i Cursor Agent ❌ (tylko hook `stop`, źródło: forum, wymaga PoC).
- **Pozostałe ⚠️/❌ w zakresie v1:** zgodność addonów xterm z wersją 6 (brak `peerDependencies`), eksperymentalny serialize, Cursor `stop` hook, tryb dołączania i minimalna wersja tmux, scrollback xterm przy tmux. Wszystkie do domknięcia w PoC (§7).

## 6b. Weryfikacja rozszerzonych wymagań (2026-11-30): struktura, praca w tle, statusy, archiwum

### Praca w tle i wyjście z aplikacji

| Wymaganie | Status | Ustalenia |
|---|---|---|
| Zamknięcie widoku lub okna nie zabija sesji | ✅ | PTY żyje w procesie głównym, niezależnie od renderera. `window-all-closed`: bez subskrypcji aplikacja się zamyka, a z subskrypcją decyduje sama. [app](https://www.electronjs.org/docs/latest/api/app) |
| Sesje przeżywają wyjście z aplikacji | ✅ | tmux: „Each session is persistent and will survive accidental disconnection … or intentional detaching”. „The server and each client are separate processes”. Izolacja przez `-L` („several independent tmux servers”). [tmux(1)](https://man.openbsd.org/tmux.1) |
| Ponowne dołączenie i odtworzenie historii | ✅ / PoC | `capture-pane -e -S -` zwraca historię z atrybutami. Do sprawdzenia w PoC: spójność z xterm.js przy `attach`. |
| Tryb kontrolny tmux | ✅ | Dostępny od tmux 1.8 (CHANGES, 2013). |
| Sesje po restarcie systemu | ❌ (z natury) | Serwer tmux kończy pracę razem z systemem. Wymaganie tego nie obejmuje. |
| Blokada usypiania przy pracy agentów | ✅ | `powerSaveBlocker` `prevent-app-suspension`. [docs](https://www.electronjs.org/docs/latest/api/power-save-blocker) |
| App Nap (macOS) | ⚠️ | Nie znalazłem dokumentacji. Agenci działają w serwerze tmux, a nie w Electronie, więc App Nap wpływa najwyżej na odświeżanie UI. To wniosek, nie fakt z dokumentacji. |

### Wykrywanie statusów

| Harness | Mechanizm | Wstrzyknięcie per sesja | working / idle / needs_input / exited | Status |
|---|---|---|---|---|
| **Claude Code** | hooki | ✅ `--settings <file-or-json>`, działa „for that session only” ([settings](https://code.claude.com/docs/en/settings)). Dostępne są hooki HTTP, gdzie JSON trafia w body POST. | `UserPromptSubmit` / `Stop` / `PermissionRequest` + `Notification` / `SessionEnd`, a do tego `StopFailure` ([hooks](https://code.claude.com/docs/en/hooks)) | ✅ (typy `Notification` ⚠️: pochodzą ze streszczenia strony) |
| **omp** | hooki lub rozszerzenia | ✅ `omp --hook <path>` i `-e <path>`, obie flagi powtarzalne ([hooks](https://omp.sh/docs/hooks)) | `agent_start` / `agent_end`, `session_stop` / `tool_approval_requested` / `session_shutdown`. omp nie ma zdarzenia „settled”, więc stan idle trzeba wyliczać. | ✅ / ⚠️ |
| omp: kiedy w ogóle pojawia się `needs_input` | — | — | Domyślny tryb zgód to `yolo` ([approvals](https://omp.sh/docs/approvals)), więc `needs_input` wystąpi tylko w trybach `always-ask` lub `write`. | ✅ |
| **Cursor Agent** | hooki (`beforeSubmitPrompt`, `stop`, `preToolUse`…) | ❌ Konfiguracja tylko w plikach `.cursor/hooks.json` i `~/.cursor/hooks.json`. Wsparcie w CLI niepotwierdzone ([hooks](https://cursor.com/docs/agent/hooks)) | — | ❌ → fallback |
| **Fallback dla dowolnego harnessa** | tmux | ✅ opcje serwera aplikacji | `monitor-activity` / `monitor-silence` / `monitor-bell` z hookami `alert-*` oraz `pane-died` z `remain-on-exit`, a także `pane_dead` i `pane_title` ([tmux(1)](https://man.openbsd.org/tmux.1)) | ✅ mechanizm, ⚠️ trafność (heurystyka) |

- **Pauza:** żaden harness jej nie dokumentuje. Zrezygnowano z niej w v1.
- **OSC 7501 (Program Status Protocol)** w Claude Code: terminal może z niego odczytać stan „working / waiting / done”. To dodatkowe źródło, ale przez tmux wymaga `allow-passthrough`, a obsługa OSC w xterm.js jest niezweryfikowana. Odłożone.

### Powiadomienia

| Element | Status | Ustalenia |
|---|---|---|
| Powiadomienia desktopowe | ✅ z warunkiem | Na macOS wymagają podpisanej aplikacji: „Unsigned binaries will emit a failed event”. [notification](https://www.electronjs.org/docs/latest/api/notification) |
| Licznik na ikonie | ✅ | `app.setBadgeCount` (macOS i Linux; na Linuksie przez LauncherEntry D-Bus), `dock.setBadge` (macOS). |
| Tray | ✅ / ⚠️ | Linux: StatusNotifierItem lub GtkStatusIcon. Zdarzenia kliknięć są ograniczone. [tray](https://www.electronjs.org/docs/latest/api/tray) |

### Struktura, dziedziczenie harnessa, koszty, archiwum

✅ To logika aplikacji i schemat bazy, bez zależności zewnętrznych do weryfikacji: drzewo projekt → workspace → sesja, obowiązkowy harness z dziedziczeniem, agregaty kosztów, soft delete ze zdenormalizowanymi nazwami.

### Alternatywy

- **Gotowe narzędzia** o zbliżonym zakresie: [Claude Code desktop](https://claude.com/blog/claude-code-desktop-redesign), [Superset](https://raw.githubusercontent.com/superset-sh/superset/main/README.md), [Switchboard](https://nsoybean.github.io/switchboard/), [Code Bar](https://github.com/For-Tr/Code-Bar), [FleetCode](https://github.com/built-by-as/FleetCode). Znalezione jednym wyszukiwaniem. Dojrzałości, licencji i obsługi dowolnych harnessów nie zweryfikowano.
- **Resume zamiast tmux:** Cursor `--resume [chatId]` ✅ ([CLI](https://cursor.com/docs/cli/reference/parameters)). Dla pozostałych harnessów flagi nie zostały zweryfikowane.

## 7. Co domknie pozycje ⚠️ (PoC zamiast dokumentacji)

Pozycji ⚠️ i ❌ wynikających z braku dokumentacji nie da się potwierdzić lekturą. Da się je potwierdzić PoC (około 1 dnia):
- Electron 45 + `node-pty` 1.1.0 bez rebuildu i z `@electron/rebuild`, w main i w `utilityProcess` (macOS arm64/x64, Windows x64).
- Electron 45 + `better-sqlite3` 13.2.0.
- xterm 6 + 5 addonów: build, WebGL z utratą kontekstu, serialize i odtworzenie.
- `which` z PATHEXT oraz PATH aplikacji uruchomionej z menu Start na Windowsie.

## Wyniki PoC

Data: 2026-11-30. Kod: `poc/` (`poc/electron-poc`, `poc/endpoint.py`, `poc/make_settings.py`, `poc/omp-hook.ts`). Środowisko: macOS 26.7.3 arm64, Electron 45.5.0 (Node 24.22.3, ABI 150), tmux 3.8, claude 2.1.326, omp 19.4.0, cursor-agent 2026.11.22. Globalne konfiguracje (`~/.claude`, `~/.omp`, `~/.codex`, `~/.cursor`) i domyślny serwer tmux nie zostały zmienione. Serwery tmux PoC (`-L poc-*`) zostały zabite.

| # | Pozycja | Wynik | Dowód (polecenie / output) | Wnioski dla wymagań |
|---|---|---|---|---|
| 1 | node-pty 1.1.0 w main | ⚠️ | `npm i node-pty@1.1.0` → `posix_spawnp failed` (`poc/electron-poc/run1.log`); `ls -l prebuilds/darwin-arm64/` pokazuje `spawn-helper` bez `+x`. Po `chmod +x`: `{"loaded":true,"io_ok":true}` (output z runu, log usunięty omyłkowo). Po `@electron/rebuild@4.2.1 -v 45.5.0 -w node-pty,better-sqlite3`: `1a_node_pty_main {"loaded":true,"io_ok":true}` (`poc/electron-poc/results-rebuilt.json`). | Prebuild z npm nie działa bez poprawki uprawnień. Używać `@electron/rebuild`. Upewnić się, że `spawn-helper` ma `+x` w paczce (electron-builder: asarUnpack). PTY w main ✅. `utilityProcess` nie testowano (nie sprawdzono). |
| 2 | better-sqlite3 13.2.0 w main | ✅ | Bez rebuildu i po rebuildzie: `2_better_sqlite3_main {"loaded":true,"readBack":"hello","ok":true}`. | Moduł jest Node-API, działa w Electron 45 bez przebudowy. `@electron/rebuild` zalecany jako ścieżka domyślna. |
| 3 | xterm 6.0.0 + addony (fit 0.11.0, webgl 0.19.0, search 0.16.0, web-links 0.12.0, serialize 0.14.0) | ✅ / ⚠️ | Build i ładowanie UMD OK: `3_globals` (wszystkie globale `function`/`object`). fit: `cols 126 rows 40`. WebGL: `3_webgl_load {"ok":true}`. I/O przez pty: `3_io_roundtrip_pty {"ok":true}`. SGR: `3_serialize_sgr {"ok":true}`. Search: `findNext_XTERM true`, `findNext_missing false`. Serialize: `chars 1662`. Utrata kontekstu: `loseContext()` → `webglcontextlost` na canvasie; `onContextLoss` po ~3 s (addon czeka 3 s na restore, `addon-webgl.js`), po `dispose()` renderer DOM; I/O po utracie OK (`3_after_loss_io`). Screenshot: `poc/electron-poc/screenshot-rebuilt.png`. web-links: ⚠️ addon załadowany, klik nie sprawdzony automatycznie. | Zgodne z wymaganiem `onContextLoss`→DOM, ale fallback jest opóźniony o ~3 s. Obsługa w UI: nie blokować renderu. Addony nie deklarują `peerDependencies`, zgodność potwierdzona tylko działaniem. Serialize (eksperymentalny) działa w podstawowym zakresie. |
| 4 | tmux `-L`: przeżycie zamknięcia apki, reattach, scrollback | ✅ / ⚠️ | Sesja przeżywa odłączenie klienta i zamknięcie apki Electron (`tmux -L poc-electron ls` po runie; screenshot pokazuje historię z poprzedniego runu po `new-session -A`). `capture-pane -e -p -S -` po odłączeniu: 51 linii (`poc-persist`). Reattach w PTY przez node-pty działa. Odtworzenie scrollbacku do xterm.js: ⚠️ nie sprawdzono przez xterm (tylko capture). | Persystencja potwierdzona. Reattach odtwarza tylko widoczny ekran, historię trzeba pobrać `capture-pane -e -S -`. Zalecenie: **zwykłe `attach` w PTY** dla v1. `-CC` ma handshake `\x1bP1000p` i `%session-changed` (potwierdzone), ale wymaga parsera protokołu i kontroli przepływu, a daje korzyść tylko przy strukturalnym odczycie wyjścia (nie sprawdzono `%output`). |
| 5 | Minimalna wersja tmux | ⚠️ | Testowano tylko tmux 3.8. Z `CHANGES` (raw z repo tmux): hooki `set-hook` od 3.0 (blok 2.9→3.0); `pane-died` jako hook dla pane'ów od 3.2 (blok 3.1c→3.2); `capture-pane -e` obecne od dawna (użyty bez opcji z 3.3). | Rekomendacja: **min. tmux 3.2**. Nie potwierdzono binarką 3.2. Na macOS Homebrew ma nowsze wersje. |
| 6 | Claude Code: hooki przez `--settings` | ✅ | `claude -p ... --settings "$(python3 poc/make_settings.py)"` → endpoint otrzymał `UserPromptSubmit`, `PermissionRequest` (wywołane przez próbę Bash bez zgody), `Stop`, `SessionEnd` z `session_id`, `transcript_path`, `hook_event_name`. `Notification`, `StopFailure`: ⚠️ nie wywołane (nie wymuszono). | Wstrzykiwanie per sesja działa, bez zmian w `~/.claude`. Payload `Stop` nie zawiera `usage`, więc zużycie: OTel/statusline (§7). Uwaga: interaktywny Claude uruchomił globalny hook `SessionStart` z konfiguracji użytkownika, więc status może być zaszumiony przez cudze hooki. |
| 7 | omp: hooki przez `--hook` | ✅ / ⚠️ | `omp -p ... --hook poc/omp-hook.ts` → `agent_start`, `session_stop`, `agent_end`, `session_shutdown`. `--approval-mode always-ask` → `tool_approval_requested` (`toolName: bash`). Kolejność: `session_stop` przed `agent_end`. | **Korekta wymagania:** `--hook` przyjmuje moduł TypeScript z `pi.on(...)`, a nie polecenie shell. Idle: `agent_end` z `willContinue` falsy (w print mode `null`). `session_stop` przychodzi wcześniej, więc nie jest pewnym znacznikiem idle. Domyślny `yolo` nie daje `needs_input`. |
| 8 | Heurystyka tmux (activity/silence/bell/pane-died) | ⚠️ (słaba) | Mechanizmy działają: `alert-bell` i `pane-died` uruchamiają `run-shell` (`bell a1`, `died 3`); `monitor-silence` ustawia flagę po zadanej ciszy (wynik: act=1 sil=1 sample). Pomiar na Claude Code (proxy, interaktywnie): 12 s po `Stop` przy oknie w tle `window_activity_flag=1` (redraw TUI). Cursor: nie sprawdzono heurystyki. | Heurystyka nie rozróżnia `working`/`idle` wiarygodnie: TUI generuje output także w spoczynku, a cisza wykrywa się z opóźnieniem ≈ `monitor-silence`. Traktować jako `unknown`/zgrubne, nie jako dokładny stan. Wymaga testu na zestawie oznaczonych sesji. |
| 9 | Cursor Agent: hooki z `.cursor/hooks.json` w CLI | ✅ interaktywnie, ❌ w `-p` (patrz aneks poniżej) | `cursor-agent -p ... --trust --force --workspace poc/` z `poc/.cursor/hooks.json` (`beforeSubmitPrompt`, `stop`, skrypt zapisujący do logu): brak pliku logu, mimo zalogowania (`cursor-agent status`). Brak flagi do wstrzyknięcia hooków per sesja (`--help`: tylko `--trust`, `--workspace`, `--add-dir`). Token usage w `stop`: nie sprawdzono (payload nie został odebrany). | Cursor: hooki w CLI nie działają w tym teście. Zostaje estymacja (§7). Przyczyny nie ustalono. |
| 11 | Powiadomienia i badge (macOS) | ✅ / ⚠️ | `Notification.isSupported: true`; `app.setBadgeCount(1)` → `true`, `getBadgeCount: 1`; `dock.setBadge('1')` → `'1'`. Notyfikacja z niepodpisanego buildu: `failed: UNErrorDomain error 1` (`11_notifications_badge`). | Powiadomienia wymagają podpisanego (i najpewniej notaryzowanego) buildu. Badge działa bez podpisu. Podpisanego buildu nie testowano (nie sprawdzono). |

### Wnioski

- Rdzeń stosu (Electron 45 + node-pty + better-sqlite3 + xterm 6 + tmux `-L` + reattach) działa end-to-end w PoC. Warunek: `@electron/rebuild` i `+x` dla `spawn-helper`.
- Statusy dla Claude Code (`--settings`) i omp (`--hook`) działają. Wykrywanie idle w omp wymaga `agent_end` z `willContinue`.
- Cursor w `-p` nie uruchamia hooków; interaktywnie działa (aneks). Heurystyka tmux nie jest wiarygodna dla `working`/`idle`.
- Otwarte: powiadomienia na podpisanym buildzie, odtworzenie scrollbacku do xterm, minimalna wersja tmux 3.2 binarką.

### Propozycje zmian w requirements.md (NIE wprowadzone, wymagają zgody)

1. §5/§9: omp `--hook` = moduł TypeScript z `pi.on(...)`, nie komenda. Idle: `agent_end` przy `willContinue` ≠ true.
2. §7: Claude Code `Stop` nie niesie usage. Zużycie tylko przez OTel/statusline, transcript jako ewentualny fallback.
3. §9: `node-pty` przebudowywany przez `@electron/rebuild`, z weryfikacją `spawn-helper` +x w pakowaniu.
4. §4/§9: min tmux **3.2**. Tryb dołączania **`attach` w PTY** dla v1, `-CC` odłożone.
5. §5: tmux-heuristic oznaczać jako zgrubny (`unknown` zamiast `working`/`idle`), dopóki nie ma testu na oznaczonych sesjach.
6. §5/§11: Cursor poza v1 jako adapter statusu (❌ w CLI). Zużycie tylko estymacja.
7. §9: WebGL fallback DOM po ~3 s od utraty kontekstu.
8. §6: powiadomienia wymagają podpisanego buildu. Test na podpisanym buildzie przed wydaniem.

### Aneks: Cursor Agent w trybie interaktywnym (2026-11-30)

Poprzedni wynik ❌ dotyczył `cursor-agent -p`. W trybie interaktywnym hooki z `.cursor/hooks.json` w projekcie **działają**.

Dowód: `poc/cursor-poc/.cursor/hooks.json` (projekt PoC, bez zmian w `~/.cursor`), `cursor-agent --workspace poc/cursor-poc --trust` w tmux (`-L poc-cursor`), prompt wysłany przez `send-keys`. Log `poc/cursor-poc/hooks.log` zawiera:
- `sessionStart`, `beforeSubmitPrompt` (z `prompt`), `stop`.
- Payload `stop`: `status: "completed"`, `model: "composer-2.5"`, `input_tokens: 11862`, `output_tokens: 31`, `cache_read_tokens: 4416`, `cache_write_tokens: 0`, `loop_count: 0`, `session_id`, `transcript_path`.

Wnioski:
- Adapter statusu Cursor może być `hooks`: `beforeSubmitPrompt` → `working`, `stop` → `idle`, `sessionEnd` → `exited`. Hook `sessionEnd` nie został wywołany w tym teście (nie sprawdzono).
- `stop` zawiera usage, więc Cursor ma źródło `log` (nie tylko `estimate`). Pola nie rozróżniają TTL cache write (5 min / 1 h): jest tylko `cache_write_tokens`. To wymaga decyzji w modelu cennika (§7).
- Model w payloadzie (`model`). Koszt nie jest w payloadzie.
- Wstrzyknięcie per sesja: hooki działają z konfiguracji projektu (`.cursor/hooks.json` w katalogu roboczym). Nie sprawdzono wstrzyknięcia bez zapisu pliku w projekcie. Dla aplikacji oznacza to zapis w katalogu workspace'u, więc wymaga akceptacji użytkownika.
- Flaga `--trust` pominęła pytanie o zaufanie. Bez niej zachowanie nie sprawdzone.
- Pierwszy prompt nie został wysłany (Enter zadziałał dopiero przy drugim wysłaniu). Przyczyna: sekwencja startu, nie zbadana.

Korekta wiersza 9 w tabeli: **Cursor Agent** w trybie interaktywnym ✅ (hooki, usage w `stop`). Tryb `-p` ❌.

### Aneks 2: Cursor Agent — brakujące tematy (2026-11-30)

Dowód: `poc/cursor-poc/hooks.log` (interaktywnie, tmux `-L poc-cursor`).

| Temat | Wynik | Dowód / wniosek |
|---|---|---|
| `sessionEnd` przy wyjściu | ✅ | `/exit` (+ Enter) → `stop`, potem `sessionEnd`. |
| `sessionEnd` przy zabiciu sesji tmux | ❌ | `tmux kill-session` → brak `sessionEnd` (ostatnie: `beforeSubmitPrompt`, `stop`). `exited` trzeba wykrywać przez `pane-died`. |
| Działanie bez `--trust` | ✅ | Bez flagi: `sessionStart` odpalił się, brak pytania o zaufanie (folder znany i nowy `poc/cursor-fresh`). Nie zbadano, czy Cursor pyta, gdy hooki są spoza projektu. |
| `needs_input` (zgoda na komendę) | ⚠️ | Dialog „Run this command? / Not in allowlist: touch” pojawia się w TUI. `preToolUse` i `beforeShellExecution` odpalają się **przed** zgodą; `afterShellExecution` po wykonaniu. Brak zdarzenia „czeka na zgodę” ani zdarzenia po decyzji. Wniosek: `needs_input` przez hooki niemożliwe, potrzebny odczyt terminala (tmux). |
| Usage w `stop` przy wielu turach | ⚠️ | Jedna tura: `loop_count 0`, `input_tokens 23908`, `output_tokens 121`, `status completed`. Wielu tur nie sprawdzono osobno. |
| Pojedynczy Enter | ✅ | Prompt wysłany po gotowości TUI jednym Enter. Wcześniejszy problem wynikał z wysłania Enter przed gotowością. |
| Wstrzyknięcie bez pliku w workspace | nie sprawdzono | Testowano tylko `.cursor/hooks.json` w katalogu workspace'u. |

Uwaga porządkowa: katalog `poc/cursor-fresh` (tylko `.cursor/hooks.json`) do usunięcia ręcznie; automatyczne usunięcie zablokowane przez zabezpieczenie.
