---
id: 035-session-rows-under-collapsible-workspaces-in-the-sidebar
title: Wyrównanie i ujednolicenie drzewa w sidebarze
status: ready
task: 035-session-rows-under-collapsible-workspaces-in-the-sidebar
---

# Wyrównanie i ujednolicenie drzewa w sidebarze

## Context

Drzewo w sidebarze (projekt > workspace > sesja, 035) wygląda niespójnie: chevron projektu jest małą ikoną na lewej krawędzi i jest częścią przycisku wiersza (`.tree-item__chevron`, 16 px); chevron workspace to osobny przycisk w ramce (`button.tree-chevron`, 24x24) wcięty o `--space-2`; wiersz sesji nie ma chevronu, a jego wcięcie (`.session-node`, `calc(space-2 + control-h-sm + space-4)`) nie pokrywa się z nazwą workspace. Efekt: chevrony nie leżą na jednej krawędzi, dwa wyglądy tej samej ikony, tekst sesji przesunięty względem nazwy workspace. Użytkownik chce porządku, spójności i funkcjonalności; sposób prezentacji projektu może się zmienić, o ile zgadza się z resztą drzewa.

## User flows

- Użytkownik skanuje drzewo pionowo: chevrony jednego poziomu leżą w jednej kolumnie, nazwy jednego poziomu zaczynają się w jednej kolumnie.
- Zwija/rozwija workspace klikając chevron (tylko sesje; wiersz workspace nadal aktywuje workspace) - bez zmian względem 035.
- Zwija/rozwija projekt aktywując wiersz projektu - bez zmian ("project row must stay as today").

## Screens / layout

Siatka kolumn wspólna dla wszystkich poziomów. Wiersz = `[wcięcie poziomu][slot chevronu 24 px][nazwa ...][chip][status][menu]`.

- Krok wcięcia na poziom: `--space-4` (16 px). Poziom 1 (projekt): wcięcie 0; poziom 2 (workspace): 1 krok; poziom 3 (sesja): wcięcie jak workspace (1 krok), patrz D3.
- Slot chevronu ma 24 px (`--control-h-sm`) na każdym poziomie i zawsze zajmuje miejsce, także gdy wiersz chevronu nie ma (sesja).
- Nazwa workspace zaczyna się po 1 kroku wcięcia + slot. Sesja używa tego samego wcięcia (1 krok) + pusty slot, więc jej nazwa zaczyna się w kolumnie nazwy workspace (D3, Q1).
- Prawa strona: chip licznika i menu "..." jak dziś. Wiersz sesji rezerwuje po prawej szerokość przycisku menu (24 px + gap), żeby ikona statusu sesji leżała w tej samej kolumnie co ikona statusu workspace.

## States

- Chevron: zwinięty `chevron-right`, rozwinięty `chevron-down`; ten sam rozmiar ikony i kolor (`--color-muted`) na projekcie i workspace.
- Hover wiersza: tło całego wiersza (`--color-hover`), chevron bez własnego tła w spoczynku; hover/press samego chevronu workspace: delikatne tło (`--color-hover-strong`) w obrysie 24x24 z `--radius-control`, bez ramki w spoczynku.
- Wybrany wiersz: tło `--color-selected-row`, chevron bez zmiany koloru kontrastu poniżej progu.
- Wyłączony chevron (workspace bez sesji lub `disabled`): ikona przygaszona jak inne disabled w tokenach, slot zachowany.
- Focus: obrys `:focus-visible` na wierszu (przycisk `tree-item`), tak jak dziś; chevron poza Tab, nadal klikalny i z focus-visible przy programowym focusie.

## Interactions

- Roving focus, klawisze strzałek, Enter/Space - bez zmian względem 035.
- Chevron workspace: `excludeFromTabOrder`, `aria-expanded`, `aria-label`, cel min. 24x24. Chevron projektu pozostaje dekoracyjny (część przycisku wiersza); klik w slot chevronu projektu = aktywacja wiersza, jak dziś.
- Brak animacji obrotu wymaganych; jeśli jest, `prefers-reduced-motion` ją wyłącza.

## UI copy

Bez nowych tekstów. Istniejące etykiety chevronu (`aria-label`) i `Actions for <name>` bez zmian (przez `strings.ts`).

## Accessibility

- Cel chevronu workspace min. 24x24 px (WCAG 2.5.8); odstęp do sąsiedniego celu (przycisk nazwy) nie powoduje nakładania okręgów 24 px.
- `aria-level` 1/2/3 i `aria-expanded` bez zmian; chevron projektu nadal `aria-hidden`/dekoracyjny.
- Tylko tokeny (kolory, `--space-*`, `--control-h-sm`), bez nowych literałów kolorów.
- Kontrast ikony chevronu `--color-muted` na tle hover i selected spełnia 3:1 (sprawdzane w tokenach).

## Components / design system

- Reużyć: `Icon` (`chevron-right`/`chevron-down`), `Button` (`iconOnly`, `excludeFromTabOrder`), tokeny `--space-1/2/4`, `--control-h-sm`, `--color-muted`, `--color-hover`, `--color-hover-strong`, `--color-selected-row`, `--radius-control`.
- Wspólna zmienna CSS np. `--tree-indent: var(--space-4)` i `--tree-chevron-slot: var(--control-h-sm)`; wcięcie liczone z `aria-level`/klasy poziomu, nie z odrębnych magicznych `calc` na `.workspace-node` i `.session-node`.
- Jeden wygląd chevronu: `button.tree-chevron` i `.tree-item__chevron` dostają te same: rozmiar slotu 24 px, rozmiar ikony, kolor. Chevron przycisku bez ramki i bez tła w spoczynku.
- Pliki dotknięte: `src/renderer/styles/app.css` (reguły `.workspace-node`, `button.tree-chevron`, `.session-node`, `.tree-item__chevron`), ewentualnie `TreeRow.tsx` i `TreeSessionRow.tsx` (pusty slot chevronu w sesji).

## Decisions

- D1: Jedna siatka: wcięcie = poziom x `--space-4`, po nim zawsze slot chevronu 24 px — dzięki temu chevrony jednego poziomu leżą na jednej krawędzi i nazwy też.
- D2: Chevron workspace traci ramkę i tło w spoczynku; wygląd (ikona, rozmiar, kolor) taki sam jak chevron projektu — usuwa dwa style tej samej ikony.
- D3: Nazwa sesji zaczyna się w kolumnie nazwy workspace (wcięcie sesji = wcięcie workspace + pusty slot chevronu zamiast chevronu), a nie głębiej — zgodnie z prośbą użytkownika; hierarchię sesji pokazuje brak chevronu i `aria-level` 3. Pozostawione jako Q1 do potwierdzenia, bo wizualnie spłaszcza hierarchię.
- D4: Chevron projektu pozostaje częścią wiersza (cały wiersz przełącza), ale zajmuje identyczny slot 24 px i ten sam wygląd ikony — spec 035: "project row must stay as today".
- D5: Wiersz sesji rezerwuje po prawej miejsce menu, więc status sesji leży w tej samej kolumnie co status workspace — czytelne skanowanie statusów.
- D6: Zachowane: roving focus, chevron poza Tab, cel 24x24 — wymagania 035.

## Criteria

- UX: Chevrony wszystkich workspace leżą w jednej kolumnie (ta sama lewa krawędź), a chevrony projektów w jednej kolumnie przesuniętej o jeden krok wcięcia względem workspace.
- UX: Chevron projektu i chevron workspace mają ten sam rozmiar ikony, kolor i brak ramki/tła w spoczynku.
- UX: Nazwy sesji zaczynają się w tej samej kolumnie co nazwy workspace; nazwy workspace dzielą kolumnę z innymi workspace, nazwy projektów z innymi projektami.
- UX: Wiersz sesji bez chevronu zachowuje slot chevronu (pusty), a status sesji leży w tej samej kolumnie co status workspace.
- UX: Chevron workspace ma cel co najmniej 24x24 px, jest poza kolejnością Tab i ma `aria-expanded` oraz nazwę dostępną; klik w niego nie aktywuje workspace.
- UX: Cały wiersz projektu nadal zwija i rozwija projekt; zachowanie klawiszowe drzewa (strzałki, Enter, roving focus) bez zmian.
- UX: Wcięcia i rozmiary w CSS pochodzą z tokenów/wspólnych zmiennych, bez nowych literałów kolorów ani osobnych magicznych `calc` per poziom.
- UX: Hover i zaznaczenie wiersza podświetlają cały wiersz łącznie z slotem chevronu; hover chevronu workspace pokazuje własne tło 24x24.

## Open questions

- Q1: rozstrzygnięte — sesja zaczyna się w tej samej kolumnie co nazwa workspace (D3). Użytkownik: "Tak, ta sama kolumna".
- Q2: otwarte — chevron projektu zostaje częścią wiersza (D4). Rekomendacja, bez sprzeciwu.
