---
title: "Cmd/Ctrl+Shift+W na ekranie sesji: archiwizacja i przejście"
type: feature
date: 2026-12-09
source: rozmowa o skrócie archiwizacji sesji i nawigacji po niej
tags: [session, archive, shortcuts, navigation]
---

## Problem / goal
Po archiwizacji sesji skrótem ekran ma przejść dalej, a nie zostawać na zamkniętej sesji.

## Proposed solution
- Cmd/Ctrl+Shift+W na ekranie sesji archiwizuje sesję.
- Po archiwizacji ekran przechodzi na poprzednią sesję w workspace.
- Gdy w workspace nie ma innej sesji, ekran przechodzi na canvas projektu.

## Acceptance criteria
- Po skrócie archiwizującym sesję ekran pokazuje poprzednią sesję tego workspace.
- Bez innych sesji w workspace ekran pokazuje canvas projektu.

## Open questions
- Co znaczy „poprzednia": wcześniejsza na liście czy ostatnio oglądana.
- Czy skrót nadal pyta o potwierdzenie (patrz `rename-delete-session-to-archive.md`).

## Related files
- `docs/backlog/rename-delete-session-to-archive.md`: istniejący opis skrótu cmd+shift+W z potwierdzeniem

## History
- 2026-12-09: created
