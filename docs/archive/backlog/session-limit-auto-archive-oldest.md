---
title: "Limit sesji w workspace z automatyczną archiwizacją najstarszej"
type: feature
date: 2026-12-09
source: rozmowa o limicie sesji w ustawieniach i dziedziczeniu
tags: [settings, session, archive, inheritance]
---

## Problem / goal
Workspace nie powinien gromadzić nieograniczonej liczby sesji. Po przekroczeniu limitu najstarsza sesja ma być archiwizowana.

## Proposed solution
- Ustawienie globalne: limit sesji, domyślnie 30, zakres 0–100.
- Projekt dziedziczy wartość globalną i może ustawić inną z tego samego zakresu.
- Workspace dziedziczy wartość projektu albo ma własną.
- Przy dodaniu nowej sesji z dowolnego miejsca, gdy limit zostałby przekroczony, najstarsza istniejąca sesja w workspace jest archiwizowana bez potwierdzenia.

## Acceptance criteria
- Limit 30, 30 sesji w workspace: dodanie 31. archiwizuje najstarszą istniejącą sesję bez potwierdzenia.
- Ustawienie projektu nadpisuje globalne; ustawienie workspace nadpisuje projekt.
- Zakres 0–100 jest egzekwowany.

## Open questions
- Co oznacza 0: brak limitu czy brak sesji.
- Czy „najstarsza" to najstarsza utworzona czy najdawniej używana.
- Czy zarchiwizowana sesja liczy się do limitu.

## Risks
- Automatyczna archiwizacja bez potwierdzenia może zaskoczyć użytkownika.

## History
- 2026-12-09: created
