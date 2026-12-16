---
title: "Ctrl/Cmd+N na canvasie dodaje sesję w wybranym workspace"
type: feature
date: 2026-12-09
source: rozmowa o skrótach klawiszowych na canvasie
tags: [canvas, shortcut, session]
---

## Problem / goal
Skrót nowej sesji ma działać też na canvasie, gdy w sidebarze wybrany jest jeden workspace.

## Proposed solution
- Ctrl/Cmd+N tworzy nową sesję w tym workspace i przechodzi na jej ekran.
- Cmd na macOS, Ctrl na Linux.

## Acceptance criteria
- Przy jednym wybranym workspace w sidebarze skrót tworzy sesję i otwiera jej ekran.

## Open questions
- Co dzieje się przy zero lub wielu wybranych workspace.

## History
- 2026-12-09: created
- 2026-12-10: delivered by 018 (`docs/archive/features/018-keyboard-shortcuts.feature.md`); Linux chord is Ctrl+Shift+N by design; archived
