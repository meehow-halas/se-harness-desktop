---
title: "Lewa kolumna: projekty z rozwijanymi workspace"
type: feature
date: 2026-11-30
source: rozmowa o pomysłach na nowe feature'y w seh-desktop
tags: [ui, sidebar, navigation]
---

## Context
Parked: pomysł na nawigację; wymaga decyzji o modelu danych workspace i sygnalizacji stanu.

## Problem / goal
Lista projektów w lewej kolumnie ma pokazywać workspace i kliknięciem przechodzić do nich na canvie, bez kolejnego poziomu sesji.

## Proposed solution
- Projekty rozwijane; pod każdym lista workspace.
- Klik w workspace → focus na canvie na tym workspace.
- Brak poziomu sesji na liście.
- Workspace zbiorczo sygnalizują stan sesji w nich (np. sesja prosi o interakcję usera), bo workspace może być poza widocznym obszarem canvy.

## Open questions
- Jak agregować stany wielu sesji w jednym workspace (priorytet sygnałów)?

## History
- 2026-11-30: created
