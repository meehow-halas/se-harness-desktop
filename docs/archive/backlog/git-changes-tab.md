---
title: "Zakładka Changes: zmiany git obok Terminal i Files"
type: feature
date: 2026-12-09
source: rozmowa o nowej zakładce ze zmianami w git
tags: [git, ui, changes]
---

## Context
Parked: nowa zakładka wymaga decyzji o zakresie akcji git w pierwszej wersji.

## Problem / goal
Brak widoku zmian w git w sesji. Zmiany są widoczne tylko w terminalu.

## Proposed solution
- Zakładka obok Terminal i Files.
- Lista zmienionych plików jako akordeon; każdy element rozwijany i zwijany z podglądem diffa z kolorowaną składnią jak w Files.
- Przyciski collapse all / expand all oraz skróty klawiszowe tam, gdzie mają sens.
- Automatyczna reakcja na zmiany w git wykonane poza seh (widok odświeża się, gdy Changes jest otwarte).
- Możliwe akcje: Commit, Push, Commit+Push.

## Open questions
- Czy Commit / Push / Commit+Push w pierwszej wersji.
- Które skróty klawiszowe.

## Risks
- Automatyczne odświeżanie przy zmianach zewnętrznych może być kosztowne przy dużym repo.

## History
- 2026-12-09: created
