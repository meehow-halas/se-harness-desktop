---
title: "Wyszukiwarka workspace i sesji"
type: feature
date: 2026-11-30
source: rozmowa o pomysłach na nowe feature'y w seh-desktop
tags: [search, navigation, sessions]
---

## Context
Parked: pomysł na nawigację; opiera się na modelu z 004 (drzewo projektów i workspace bez sesji, canvas z ramkami i kafelkami) i 006 (otwieranie sesji).

## Problem / goal
User ma szukać workspace i sesji niezależnie od tego, który projekt jest aktualnie aktywny na canvie.

## Proposed solution
- Wyszukiwarka obejmuje workspace i sesje wszystkich projektów.
- Wybór workspace w wynikach → wybiera projekt, centruje i focusuje jego ramkę na canvie (jak wybór węzła w drzewie, 004).
- Wybór sesji w wynikach → wybiera projekt, centruje ramkę workspace i otwiera sesję w widoku terminala (006); sesja `lost` pokazuje widok z 006 D15.

## Open questions
- Czy wyniki mają być filtrowane po typie (workspace / sesja)?
- Czy wyniki obejmują sesje zakończone i zarchiwizowane (014)? Zarchiwizowana mogłaby otwierać project details z tą sesją w liście Archive.
- Czy szukać też po statusie (011), np. "needs input"?

## History
- 2026-11-30: created
- 2026-12-01: context moved from the removed project-workspace-tree-sidebar to 004/006; archive question added
- 2026-12-06: delivered by 022 (global search in the command palette, done): workspaces and sessions of all projects, frame centred, lost-session view, archived sessions, status words, sidebar Search button. Archived.
