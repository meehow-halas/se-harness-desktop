---
title: "Automatyczna nazwa sesji z pierwszego polecenia"
type: feature
date: 2026-11-30
source: rozmowa o pomysłach na nowe feature'y w seh-desktop
tags: [sessions, ux]
---

## Context
Parked: drobna funkcja UX; do ustalenia źródło nazwy i moment jej nadania. Ręczna nazwa jest już w v1: 005 (edytowalna nazwa, domyślnie "<harness> <n>" numerowane per workspace) i 006 D21 ("Rename…" w menu kafelka, F2). Ten pomysł zmienia tylko domyślną nazwę.

## Problem / goal
Nazwa sesji ma być ustawiana i edytowana przez usera. Gdy user nie poda nazwy, powinna powstać automatycznie.

## Proposed solution
- Ręczna nazwa bez zmian (005, 006 D21).
- Bez podanej nazwy nazwa jest brana z pierwszej operacji w harnessie, na wzór Claude Code / Cursor agent: powstaje z pierwszego polecenia do agenta i zastępuje domyślne "<harness> <n>" na kafelku sesji (canvas, 006) i w pasku otwartego widoku. Sesji nie ma w lewej kolumnie (004).
- Dzieci z 016 mają prompt już przy starcie (`sehd session start --prompt`), więc mogą dostać nazwę od razu, o ile agent nie poda `--name`.

## Open questions
- Czy nazwa ma być generowana przez model, czy wystarczy skrócić treść polecenia?
- Czy automatyczna nazwa nadpisuje się przy kolejnych poleceniach, dopóki user nie ustawi własnej?
- Skąd brać pierwsze polecenie: hook `UserPromptSubmit` (Claude Code, 009), `beforeSubmitPrompt` (Cursor, 010), omp `agent_start`?

## History
- 2026-11-30: created
- 2026-12-01: aligned with 004 (no sessions in the tree), 005/006 D21 (manual name exists), 016 (child prompt)
