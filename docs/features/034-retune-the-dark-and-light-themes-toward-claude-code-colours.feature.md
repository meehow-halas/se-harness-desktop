---
id: 034-retune-the-dark-and-light-themes-toward-claude-code-colours
title: Retune the dark and light themes toward Claude Code colours
status: todo
type: feature
depends: []
relates: []
tracker:
ui: true
---

# Retune the dark and light themes toward Claude Code colours

## Abstract

Retune the light and dark colour tokens so the app reads like the Claude Code desktop app: neutral grey surfaces (white to light grey in light, near-black in dark) with a blue accent, instead of Dracula / Alucard and the blue-tinted light theme. It is for users who run seh next to Claude Code and want one visual language. Only token values change; the token set, structure and components stay.

## Requirements

1. Every surface, text, border, hover, selection, track, grid, shadow / highlight / backdrop base and non-accent gradient-stop token in both themes is a neutral grey: no blue, purple or warm tint, channel spread (max − min of R, G, B) at most 6.
2. The accent is blue in both themes: `--color-accent`, `--color-accent-hover`, `--color-accent-active`, `--color-on-accent`, the primary gradient stops, and everything built from the accent (focus ring, `--selection-frame`, primary shadows). Selection and hover stay grey; blue appears only on accent elements (Q1).
3. Terminal: `--term-bg`, `--term-fg`, `--term-cursor` and `--term-selection` become neutral and match the new surfaces. The 16 ANSI tokens (`--term-black` … `--term-bright-white`) keep their current values (Q2).
4. Status and danger tokens keep their current hues (Q3). Only their backgrounds and tints (`--color-*-bg`) are retuned so text on them stays at least 4.5:1 on the new surfaces. In dark, `--color-working` is a visibly different hue from `--color-accent`.
5. Syntax colours (032) keep their hues; a value that drops below 4.5:1 on the new `--color-surface` is adjusted.
6. `THEME_COLOURS` in `src/shared/theme.ts` mirrors the new `--color-canvas`, `--term-bg` and `--term-fg` (window background, tmux `window-style`).
7. The anchor values below are the contract. They are assumptions read by eye from the user's screenshots of the Claude desktop app, not an official palette (Anthropic publishes none). The Implementer may shift an anchor by at most 8 per channel, only to meet a contrast check, and records each shift in the log. The remaining tokens (gradients, `*-bg`, grid, track, selected-row, shadow bases) are derived under rules 1–4.

Anchor values (assumption, to be confirmed by the user on screenshots):

| Token | Dark | Light |
|-------|------|-------|
| `--color-canvas` | `#1a1a1a` | `#f7f7f7` |
| `--color-sidebar` | `#141414` | `#f0f0f0` |
| `--color-frame` | `#1f1f1f` | `#ededed` |
| `--color-surface` | `#262626` | `#ffffff` |
| `--color-hover` | `#2f2f2f` | `#e6e6e6` |
| `--color-hover-strong` | `#383838` | `#dcdcdc` |
| `--color-selected` | `#333333` | `#e3e3e3` |
| `--color-fg` | `#f2f2f2` | `#141414` |
| `--color-muted` | `#a8a8a8` | `#5c5c5c` |
| `--color-border` | `#2e2e2e` | `#dedede` |
| `--color-border-strong` | `#757575` | `#808080` |
| `--color-accent` | `#6ba4ff` | `#2563eb` |
| `--color-on-accent` | `#141414` | `#ffffff` |
| `--term-bg` | `#1a1a1a` | `#ffffff` |

## Acceptance criteria

- Every token named in requirement 1, in both themes, has channel spread at most 6.
- The accent group is blue (hue 200–230°) in both themes.
- Every contrast check in `tests/renderer/tokens.test.ts` passes with the new values (text 4.5:1, accent and border-strong 3:1, every gradient stop); no check is weakened or removed.
- The 16 ANSI `--term-*` tokens are byte-identical to before in both themes; `--term-bg`, `--term-fg`, `--term-cursor`, `--term-selection` hold the new neutral values.
- Status hues (`--color-need`, `--color-error`, `--color-working`, `--color-idle`, danger) rotate at most 10° from before; in dark, `--color-working` and `--color-accent` differ in hue by at least 20°.
- `THEME_COLOURS` equals the new `--color-canvas`, `--term-bg`, `--term-fg` (existing mirror test).
- Switching theme at runtime recolours the open terminal with the new values without reattach (017 behaviour unchanged).
- Light and dark screenshots of the main window, the Settings dialog and an open terminal are referenced in the log for the user to compare with the reference screenshots and confirm the anchors.
- UX: with the accent as text on `--color-canvas`, `--color-sidebar`, `--color-frame` and `--color-surface`, light-theme `--color-accent` is at least 4.5:1 (the anchor `#2563eb` gives 4.41:1 on `--color-frame`, so it needs a shift within rule 7).
- UX: in both themes `--color-border-strong` is at least 3:1 on the four surfaces, and the focus ring stays visibly blue and at least 3:1 on every surface it can sit on.
- UX: hover and selected states remain visibly distinguishable from `--color-surface` and from each other (`--color-hover`, `--color-selected`, `--color-hover-strong` are three different values per theme), and none of them is blue.
- UX: `--color-muted` is at least 4.5:1 on `--color-hover`, `--color-selected`, `--color-selected-row` and `--color-hover-strong` in both themes.
- UX: status colours (need, error, working, idle) are still distinguishable from each other and from the accent in both themes; the status is never conveyed by colour alone (existing icon / label stays).
- UX: dark `--color-on-accent` on `--color-accent`, `--color-accent-hover` and `--color-accent-active` is at least 4.5:1 (hover and active lighten or darken in one direction only, so the ordering is monotonic).

## Architectural decisions

- Values only: `src/renderer/styles/tokens.css` and its mirror in `src/shared/theme.ts`. Token names, the token set and component CSS do not change — every colour already flows through tokens, and the terminal reads `--term-*` (`src/renderer/terminal/terminalTheme.ts`).
- The palette is an assumption. No official Claude Code hex palette exists; online sources (mirrors of the CLI's hardcoded RGB) cover terminal colours, not the desktop app chrome. The anchor table is the decision; the user confirms it on screenshots.
- Blue accent, not Claude orange (Q1): matches the toggles and controls of the Claude desktop app the user referenced.
- ANSI stays Dracula / Alucard (Q2): harnesses draw in their own RGB, and xterm's `minimumContrastRatio` 4.5 already guards contrast.
- Status hues are learned meaning on tiles and sidebar (Q3); only their tints move.

## UX/UI decisions

- Scope is colour tokens only. No layout, spacing, component, copy or state changes; the 023 control scale and type scale are untouched. Reason: the spec is values-only.
- Grey ladder: dark goes sidebar < frame < canvas < surface < hover < selected < hover-strong in lightness; light goes surface (white) > canvas > sidebar > frame > hover > selected > hover-strong in darkness. Keep that order when deriving tokens, so depth reads the same as today.
- Blue is reserved for accent elements: primary buttons, focus ring, selection frame, links, toggles. Hover rows and selected rows stay grey, so a blue element always means "act on this" or "focus is here".
- Accent text is checked as text (4.5:1) on all four surfaces, not only as a 3:1 non-text colour, because the existing test does so. The light anchor `#2563eb` fails that on `--color-frame` (4.41:1); shift it within the 8-per-channel allowance (for example towards `#1d5be3`) and log the shift. Dark `#6ba4ff` passes with margin (4.68:1 at the weakest).
- `--color-border-strong` anchors pass 3:1 on the four surfaces (3.28:1 dark and 3.37:1 light at the weakest). They are below 3:1 on `--color-hover-strong` and `--color-selected`, which no outline is tested on; do not use them as the only boundary of a control that sits on those backgrounds.
- Terminal: `--term-bg` equals the surface the pane sits in (dark `#1a1a1a` = canvas; light `#ffffff` = surface), so the pane edge is carried by `--color-border` and not by a colour jump. `--term-fg` follows `--color-fg`; `--term-cursor` is neutral and visible at 3:1 on `--term-bg`; `--term-selection` is the grey `--color-selected` tone, and text stays readable on it.
- Dark status colour `--color-working` keeps its cyan hue, which is already far from the blue accent (hue gap above 20°); only `--color-working-bg` is retuned. This keeps "working" and "selected / focused" apart.
- Syntax and status tints are tuned only where a 4.5:1 check fails, by moving lightness and not hue, so learned colour meaning survives.
- Accessibility baseline is WCAG 2.2 AA (1.4.3 text, 1.4.11 non-text); no deviation from `ux-a11y` is applied. `docs/designs/ux-conventions.md` has no colour or token rule (status draft, one unrelated rule on destructive icon buttons), so nothing from it applies here.
- Anchors stay assumptions: the user confirms them on the light and dark screenshots listed in the criteria, and a rejected anchor is a value change, not a structural change.
