---
title: "Układ nowych sesji na canvas w wierszach N"
type: feature
date: 2026-12-09
source: rozmowa o układzie kafli sesji na canvas w workspace
tags: [canvas, layout, settings]
---

## Context
Parked: logika rozmieszczenia wymaga przemyślenia, zanim powstanie kod.

## Problem / goal
Każda nowa sesja trafia pod poprzednią, tworząc wysoką kolumnę kafli. Nowe sesje powinny układać się w wiersze.

## Proposed solution
- Nowy workspace bez sesji: nowe sesje wypełniają pierwszy wiersz po N kafli (N w ustawieniach, domyślnie 3).
- Nowa sesja zawsze wstawiana jako kafel po prawej stronie poprzedniego, w wierszu, dopóki wiersz nie ma N elementów.
- Workspace z istniejącymi wierszami (np. 4 sesje w 2 wierszach po 2): nie dokładać jako 3. kafla w 2. wierszu.

## Open questions
- Domyślne N i miejsce ustawienia w ustawieniach.
- Jak traktować wiersze niepełne, zamknięte sesje i przeciągnięte kafle.

## Risks
- Złożona logika rozmieszczenia przy wielu wierszach i ręcznym przesuwaniu kafli.

## History
- 2026-12-09: created
