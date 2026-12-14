---
id: 057-feature-changes-worktrees-shortcuts
title: "Changes shortcut matches Claude Code (Cmd+Shift+D); Worktrees tab gets its own shortcut"
status: todo
type: feature
depends: []
relates: [050-feature-session-changes-tab, 051-feature-active-worktree-list-terminal-focus]
tracker:
ui: true
---

# Changes shortcut matches Claude Code (Cmd+Shift+D); Worktrees tab gets its own shortcut

## Abstract

The side pane's Changes tab uses Cmd+Shift+G (050), while Claude Code opens its diff view with Cmd+Shift+D. The Worktrees tab (051) has no shortcut. This feature moves Changes to the Claude Code chord on both platforms, and gives the freed Cmd+Shift+G (Ctrl+Shift+G on Linux) to Worktrees. On Linux this moves the side-pane mode toggle to Ctrl+Shift+S, because Ctrl+Shift+D is needed for Changes. For engineers who use seh next to Claude Code and expect the same muscle memory.

## Requirements

1. Changes is Cmd+Shift+D (macOS) and Ctrl+Shift+D (Linux). Cmd+Shift+G / Ctrl+Shift+G no longer open Changes.
2. Behaviour change on Linux: the side-pane mode toggle (`toggleSidePaneMode`) moves from Ctrl+Shift+D to Ctrl+Shift+S, freeing Ctrl+Shift+D for Changes. On macOS it stays Cmd+D.
3. Worktrees is Cmd+Shift+G (macOS) and Ctrl+Shift+G (Linux).
4. A new shortcut action for Worktrees behaves like the Files and Changes chords: shows the pane on that kind, switches to it, and returns to the terminal the same way (same show / hide / switch logic).
5. The tab tooltips of Changes and Worktrees show their chords. The shortcut list (including the moved mode toggle) lists them. The macOS Session menu (menu bar) gets two new items after "Browse Files", in this order: "Browse Changes" (⇧⌘D) and "Browse Worktrees" (⇧⌘G). Both are disabled without an open session.
6. The shortcut table in `src/shared/shortcuts.ts` stays the single source of truth.

## Acceptance criteria

- On macOS, Cmd+Shift+D shows the Changes tab; Cmd+Shift+G shows the Worktrees tab; pressed again they act as the Files chord does.
- On macOS, Cmd+D still toggles the side-pane mode and is not matched as Cmd+Shift+D.
- On Linux, Ctrl+Shift+D shows Changes, Ctrl+Shift+G shows Worktrees, and Ctrl+Shift+S toggles the side-pane mode. Ctrl+Shift+D no longer toggles the mode.
- Tab tooltips for Changes and Worktrees and the mode button tooltip show the platform chord; the shortcut list has a Worktrees row and the new Changes and mode-toggle chords.
- The macOS Session menu has "Browse Changes" (⇧⌘D) and "Browse Worktrees" (⇧⌘G) directly after "Browse Files", in that order; both are disabled without an open session and enabled with one.
- A table test proves no two actions share a chord on the same platform.
- Tests exercise `matchShortcut` per platform with varied key codes and modifiers, including that old Linux chords (Ctrl+Shift+G for Changes, Ctrl+Shift+D for the mode toggle) no longer match them.
- UX: tooltips and the list show the chord in the platform notation of 018 (⇧⌘D on macOS, Ctrl+Shift+D on Linux).
- UX: Tooltip Worktrees pokazuje `Worktrees (⇧⌘G)` na macOS i `Worktrees (Ctrl+Shift+G)` na Linux; wcześniej nie miał chordu (`sidePaneHints.ts`, `kindAction` zwracało `null`).
- UX: Tooltip Changes pokazuje `Changes (⇧⌘D)` na macOS i `Changes (Ctrl+Shift+D)` na Linux.
- UX: Tooltip przycisku trybu panelu pokazuje na Linux chord `Ctrl+Shift+S`, na macOS `⌘D`.
- UX: Dostępna nazwa zakładek Worktrees i Changes to sama etykieta, bez chordu.
- UX: Lista skrótów ma wiersz dla Worktrees, wiersz Changes z nowym chordem i przeniesiony chord trybu panelu; kolejność wierszy zakładek: Files, Changes, Worktrees.
- UX: Menu Session na macOS ma po "Browse Files" pozycje "Browse Changes" (⇧⌘D) i "Browse Worktrees" (⇧⌘G), w tej kolejności; obie są nieaktywne bez otwartej sesji i aktywne z otwartą.
- UX: Po chordzie Worktrees zakładka ma `aria-selected`, a ponowny chord zwraca fokus do terminala.

## Architectural decisions

- Match by `event.code`, as today (Shift chords work on non-US layouts).
- Linux gets the same letters as macOS (D Changes, G Worktrees) for consistency; the mode toggle, an existing shortcut, moves to Ctrl+Shift+S (user decision, Linux is deferred so the risk is low). Ctrl+D stays EOF for the harness.
- Worktrees takes G because the chord is freed by this change and was the user's suggestion; alternative considered: Cmd+Shift+L.
- Not checked yet: conflicts with Electron menu roles in `src/main/appMenu.ts`; the Implementer verifies.
- Versioning: change is under `src/`; a minor bump (new shortcut) needs user approval, not done here.

## UX/UI decisions

- D1: Tooltip zakładek ma format `<etykieta> (<chord>)` przez `withChord`, jak Files i Terminal: `Worktrees (⇧⌘G)` / `Worktrees (Ctrl+Shift+G)`, `Changes (⇧⌘D)` / `Changes (Ctrl+Shift+D)`; tooltip trybu panelu pokazuje `Ctrl+Shift+S` na Linux. Etykieta dostępna zostaje samą nazwą — spójność, chord tylko w tooltipie.
- D2: Lista skrótów ma wiersz "Switch between session and worktrees" obok files i changes, w kolejności zakładek (Files, Changes, Worktrees) — użytkownik szuka w kolejności widocznych zakładek.
- D3: Menu macOS, menu Session: dwie nowe pozycje po "Browse Files", w tej kolejności: "Browse Changes" (⇧⌘D) i "Browse Worktrees" (⇧⌘G); akceleratory z tabeli `shortcuts.ts`, obie wyłączone bez otwartej sesji jak "Browse Files" — spójność z menu i kolejnością zakładek.
- D4: Chordy zawsze z tabeli, w notacji 018 (symbole na macOS, `Ctrl+Shift+X` na Linux); żadnych napisów chordów na stałe w UI — zmiana w tabeli odświeża tooltipy, listę i menu.
- D5: Bez komunikatu o zmianie chordów (toast, onboarding) — poza zakresem; nowy chord widać w tooltipie i na liście.
- D6: Po chordzie Worktrees: panel widoczny, zakładka wybrana (`aria-selected`), ponowny chord wraca do terminala — jak Files i Changes (wymaganie 4), bez nowego wzorca interakcji.
