---
title: "se-harness: fan-out sesji przez seh-desktop (sehd)"
type: feature
date: 2026-12-01
source: rozmowa o równoległych sesjach i orkiestratorze w seh-desktop (feature 016)
tags: [se-harness, shipit, fan-out, sessions]
---

## Context
Zaparkowane jako podstawa planu dla repo se-harness; zależy od feature 016 w seh-desktop (kontrakt `sehd`).

## Problem / goal
_shipit i fan-out (`session-fanout.md`) uruchamiają sesje tylko w Claude Code Desktop (`sessionSpawn: start_session`). Cursor, OpenCode i Codex są `manual`: skill wypisuje polecenia i kończy. W seh-desktop każdy harness (Claude Code, omp, Cursor) ma dostać pełny fan-out z kolejkowaniem zależności.

## Proposed solution
- Nowy tryb spawnu wykrywany w czasie działania: obecność `SEHD_SOCKET` w środowisku sesji (nie wiersz w `hosts.json`, bo desktop działa ponad harnessami).
- Mapowanie: `start_session` → `sehd session start`, `list_sessions`/`get_session` → `sehd session list/get`, `wake_when_done` → pobudka orkiestratora przez aplikację.
- Zmiany: `references/session-fanout.md` §3, §5; `skills/shipit/SKILL.md` (Resolve: odczyt sesji w toku, Start sessions, Wake, Manual hosts).
- Zależności bez zmian: rodzic nie startuje 03, dopóki `pr-state 02` ≠ merged; dzieci nie czekają i nie raportują (brak side channel).

## Acceptance criteria
- Bez `SEHD_SOCKET` zachowanie identyczne jak dziś (Claude Code Desktop, CLI, Cursor, OpenCode, Codex).
- Z `SEHD_SOCKET`: `/_shipit 01 02 03` (03 zależy od 02) startuje 01 i 02; 03 startuje po scaleniu 02.

## Open questions
- Format wyjścia `sehd session list/get` (kontrakt z 016).
- Interfejs: CLI `sehd` jako podstawa (decyzja), MCP jako cienka nakładka — czy skill używa tylko CLI?
- Codex nie jest harnessem seh-desktop v1 — brak wsparcia.

## Risks
- Pobudka orkiestratora przez wklejenie do panelu tmux (`paste-buffer -p`) niezweryfikowana w PoC dla Claude Code, omp, Cursor.
- Limit 10 dzieci i zakaz spawnu przez dziecko egzekwuje aplikacja; skill dalej domyślnie `--max 4`.

## Related files
- `~/projects/se-harness/references/session-fanout.md`: procedura fan-out (§3 start, §5 wake)
- `~/projects/se-harness/skills/shipit/SKILL.md`: Start sessions, Wake, Manual hosts
- `~/projects/se-harness/references/hosts.json`: `sessionSpawn` per host
- `~/projects/se-harness/scripts/fanout-plan`: planner (bez zmian)

## History
- 2026-12-01: created
