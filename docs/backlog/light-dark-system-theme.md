---
title: "Tryby jasny / ciemny / systemowy"
type: feature
date: 2026-11-30
source: rozmowa o pomysłach na nowe feature'y w seh-desktop
tags: [ui, theme]
---

## Context
Parked: pomysł na ustawienia wyglądu; do zrobienia później. v1 (001) ma tokeny kolorów z wartością jasną i ciemną i podąża za motywem systemu na żywo, bez przełącznika. Ten pomysł dodaje ręczny wybór.

## Problem / goal
Aplikacja ma mieć przełącznik motywu kolorów: jasny, ciemny albo systemowy.

## Proposed solution
- Trzy tryby: jasny, ciemny, systemowy (domyślny, jak dziś w v1).
- Miejsce: Settings > General; wartość w tabeli `settings` (001).
- Wygląd zbliżony do Claude Code desktop, który dobrze wygląda.

## Open questions
- Rozstrzygnięte w 001: tryb systemowy reaguje na zmianę motywu w locie.
- Czy kolory terminala (miniatury 006, xterm) też idą za motywem, czy zostają z outputu harnessu?

## History
- 2026-11-30: created
- 2026-12-01: v1 system theme fixed in 001; this item narrowed to the manual switch
