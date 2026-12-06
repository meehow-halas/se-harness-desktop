---
title: "se-harness: fan-out sesji przez seh-desktop (sehd)"
type: feature
date: 2026-12-01
updated: 2026-12-06
source: rozmowa o równoległych sesjach i orkiestratorze w seh-desktop (feature 016)
tags: [se-harness, shipit, fan-out, sessions]
---

## Context
Zaparkowane jako podstawa planu dla repo se-harness. Zależy od feature 016 w seh-desktop, które jest `done` (archiwum: `docs/archive/features/016-agent-session-orchestration.feature.md`; kod: `resources/bin/sehd`, `src/main/orchestration/`). Kontrakt `sehd` jest zrealizowany; ten backlog opisuje stronę se-harness.

## Problem / goal
_shipit i fan-out (`session-fanout.md`) uruchamiają sesje tylko w Claude Code Desktop (`sessionSpawn: start_session`). Cursor, OpenCode i Codex są `manual`: skill wypisuje polecenia i kończy. W seh-desktop ma działać fan-out z kolejkowaniem zależności, gdy orkiestratorem jest harness z włączoną orkiestracją (verified: Claude Code; omp: w kodzie, bez live checka). Cursor nie jest orkiestratorem w v1 (sehd odrzuca `start`), może być tylko dzieckiem.

## Verified contract (seh-desktop 016, as built)
- Wykrycie: `SEHD_SOCKET` i `SEHD_TOKEN` w env sesji; `sehd` na PATH.
- `sehd session start --prompt <text> --name <KEY> [--harness <id>] [--model <m>]` → JSON z `id`, `name`. Dziecko w workspace i katalogu orkiestratora.
- `sehd session list` → tablica sesji workspace: `id, name, harness, status, lifecycle{state, exit_code, reason}, orchestrator, started_at, last_turn_end`.
- `sehd session get <id>` → to samo + `last_reply` (Claude Code: tekst ostatniej odpowiedzi; Cursor: `null`).
- `sehd session wait [--timeout s]` → opcjonalne; blokuje do zdarzenia. Nie testowane w tle (open item w 016).
- Pobudka: aplikacja wkleja `[sehd] <dziecko> (<id>) is idle. See sehd session list.` do orkiestratora, gdy ten jest `idle` i ma pusty input. Zdarzenia: dziecko → `idle`, `error`, `exited`/`killed`/`lost`. `needs_input` NIE budzi.
- Odmowa (exit 1, powód na stderr): dziecko startuje sesję; harness bez orkiestracji (Cursor, Codex, OpenCode); przekroczony limit (default 10, ustawiany 1–10).
- Live check: Claude Code 2.1.326 ✅ (wake end-to-end, prompt przez `-- {prompt}`, `last_reply`). omp ⚠️ (flaga w kodzie, check niewykonany). Cursor ❌ (wyłączony).

## Proposed solution
- Tryb spawnu wykrywany w czasie działania: obecność `SEHD_SOCKET`. Sama obecność nie wystarcza (sesja Cursor też ma ten env). Skill próbuje `sehd session start`; odmowa → fallback do `manual` dla tej sesji, z wypisanymi komendami i powodem. Nie wiersz w `hosts.json`.
- Mapowanie:
  - `start_session` → `sehd session start --name <KEY>`
  - `list_sessions` / `get_session` → `sehd session list` / `get` (filtr po `name` = KEY)
  - `wake_when_done: true` → brak flagi; pobudka jest automatyczna dla każdego dziecka orkiestratora. Skill kończy turę po startach zamiast czekać aktywnie. Wiadomość `[sehd]` przychodzi jako nowa tura.
  - Opcjonalnie `sehd session wait` (nieprzetestowane w tle, nie opierać na nim).
- Stan dziecka do zależności: `idle` + `last_turn_end` ustawione → skończone (potem `pr-state`). `exited`/`killed`/`lost` → zakończone bez powodzenia (dropuj jak `BLOCKED`). `needs_input` → w toku (nie będzie pobudki, dopóki użytkownik nie odpowie i dziecko nie przejdzie do `idle`).
- Zmiany: `references/session-fanout.md` §3, §5; `skills/shipit/SKILL.md` (Resolve: odczyt sesji w toku, Start sessions, Wake, Manual hosts); `skills/runit`, `doit`, `checkit`, `planit` (Fan-out) gdy zmieni się Manual hosts.
- Zależności bez zmian: rodzic nie startuje 03, dopóki `pr-state 02` ≠ merged; dzieci nie czekają i nie raportują (brak side channel; zdarzenia idą tylko do orkiestratora przez aplikację).

## Acceptance criteria
- Bez `SEHD_SOCKET` zachowanie identyczne jak dziś (Claude Code Desktop, CLI, Cursor, OpenCode, Codex).
- Z `SEHD_SOCKET` w Claude Code: `/_shipit 01 02 03` (03 zależy od 02) startuje 01 i 02 z `--name`; 03 startuje po scaleniu 02 po pobudce `[sehd]`.
- Z `SEHD_SOCKET` w sesji Cursor (orkiestrator wyłączony): `start` odrzucone z powodem, skill przechodzi na `manual` i wypisuje komendy; nic nie startuje w połowie.
- Brak pobudki przy `needs_input` dziecka jest akceptowalny; skill nie zakłada pobudki w tym stanie.

## Open questions
- omp jako orkiestrator: włączyć po live checku (1) czy zostawić wyłączony? Kod ma `omp` w `ORCHESTRATOR_HARNESSES`, log 016 mówi „off”. Do wyjaśnienia w seh-desktop.
- `sehd session wait` w tle (Claude Code CLI): czy skill ma z niego korzystać? Nie testowane.
- Codex nie jest harnessem seh-desktop v1 — brak wsparcia.

## Risks
- Pobudka i odmowa zależą od stanu orkiestratora (`idle` + pusty input). Pobudka ruszy dopiero po zakończeniu tury orkiestratora. Skill musi to uwzględnić.
- Limit dzieci (1–10) i zakaz spawnu przez dziecko egzekwuje aplikacja; skill dalej domyślnie `--max 4`.
- Cursor w seh-desktop: sesje startują, ale nie orkiestrują i nie dostają pobudek poza tym, co dziecko wysyła przez aplikację.

## Related files
- `~/projects/se-harness/references/session-fanout.md`: procedura fan-out (§3 start, §5 wake)
- `~/projects/se-harness/skills/shipit/SKILL.md`: Start sessions, Wake, Manual hosts
- `~/projects/se-harness/references/hosts.json`: `sessionSpawn` per host (bez zmian)
- `~/projects/se-harness/scripts/fanout-plan`: planner (bez zmian)
- seh-desktop: `resources/bin/sehd`, `src/main/orchestration/commands.ts`, `src/main/orchestration/wake.ts`, `docs/archive/feature-log/016-agent-session-orchestration.log.md`

## History
- 2026-12-01: created
- 2026-12-06: updated against seh-desktop 016 (done). Fixed: orchestrator harness scope (Cursor out; omp unverified), detection (env alone insufficient, refusal fallback), `--name` for child identification, wake mapping, `needs_input` semantics, Cursor acceptance criterion. Resolved open questions: list/get format, CLI-only interface.
