---
title: "Files: menu kontekstowe z „Otwórz w terminalu""
type: feature
date: 2026-12-09
source: rozmowa o menu kontekstowym w panelu Files
tags: [files, context-menu, terminal]
---

## Problem / goal
Każdy plik i katalog w Files ma mieć menu kontekstowe na right-click. Na start jedna opcja.

## Proposed solution
- Opcja „Otwórz w terminalu": focus przechodzi na Terminal ustawiony na katalog targetu. Dla pliku: katalog, który go zawiera.

## Acceptance criteria
- Right-click na katalog pokazuje „Otwórz w terminalu"; po kliknięciu focus przechodzi na Terminal w tym katalogu.
- Right-click na plik: Terminal w katalogu zawierającym plik.

## History
- 2026-12-09: created
