---
title: "Delete session → Archive session"
type: feature
date: 2026-12-09
source: rozmowa o zmianie Delete session na Archive session
tags: [session, archive, shortcuts]
---

## Context
Parked: zmiana zachowania wymaga ustalenia miejsca listy zarchiwizowanych sesji.

## Problem / goal
Usunięcie sesji jest nieodwracalne. Potrzebna możliwość odwrócenia.

## Proposed solution
- Zmiana nazwy "Delete session" na "Archive session". Działanie pozostaje takie samo, ale sesja trafia do archiwum i można ją przywrócić.
- Z listy zarchiwizowanych sesji można usunąć sesję trwale. Taka sesja nie może być już przywrócona.
- Na ekranie sesji archiwizacja skrótem cmd+shift+W (ctrl+shift+W na Linux) z dialogiem potwierdzenia.

## Open questions
- Gdzie jest lista zarchiwizowanych sesji (sidebar, osobny widok).

## Risks
- Trwałe usunięcie jest nieodwracalne; wymaga wyraźnego potwierdzenia.

## History
- 2026-12-09: created
