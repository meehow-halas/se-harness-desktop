---
title: "Automatyczna nazwa sesji z pierwszego polecenia"
type: feature
date: 2026-11-30
source: rozmowa o pomysłach na nowe feature'y w seh-desktop
tags: [sessions, ux]
---

## Context
Parked: drobna funkcja UX; do ustalenia źródło nazwy i moment jej nadania.

## Problem / goal
Nazwa sesji ma być ustawiana i edytowana przez usera. Gdy user nie poda nazwy, powinna powstać automatycznie.

## Proposed solution
- Nazwa sesji jest ręcznie ustawiana i edytowalna.
- Bez podanej nazwy nazwa jest brana z pierwszej operacji w harnessie, na wzór Claude Code / Cursor agent: powstaje z pierwszego polecenia do agenta i pojawia się w lewej kolumnie.

## Open questions
- Czy nazwa ma być generowana przez model, czy wystarczy skrócić treść polecenia?
- Czy automatyczna nazwa nadpisuje się przy kolejnych poleceniach, dopóki user nie ustawi własnej?

## History
- 2026-11-30: created
