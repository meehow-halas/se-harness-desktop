---
id: 094-feature-tool-activity-setting-for-claude-code-sessions
title: Tool activity setting for Claude Code sessions, always in fullscreen
status: todo
type: feature
depends: []
relates: [088-feature-tool-activity-setting-for-omp-sessions, 009-claude-code-and-omp-status-adapters, 036-resume-coding-agent-sessions-after-reboot, 037-live-git-branch-status-line-in-omp-and-claude-code-sessions, 014-session-archive]
tracker:
ui: true
---

# Tool activity setting for Claude Code sessions, always in fullscreen

## Abstract

The "Tool activity" setting (088) works for omp sessions only. It now also controls what Claude Code sessions started by the app show, with its own value, separate from omp's. These sessions always use Claude Code's fullscreen renderer (input pinned at the bottom, mouse support, flat memory use). Each control says exactly what each value does in its harness and which configuration it stands for. The session settings move from General to a new Settings tab, Sessions.

## Requirements

1. Every Claude Code session the app starts or resumes uses fullscreen rendering (`CLAUDE_CODE_NO_FLICKER=1`), whatever the value of Tool activity and of the user's saved `tui` setting.
2. Claude Code has its own Tool activity value and control, with the same three values and default (Concise). The value stored before this task stays the omp value; Claude Code does not take it over and starts at Concise. Changing one value does not change the other. The Claude Code value is applied through `viewMode` in the per-session `--settings`:
   - Hidden: `viewMode: "focus"`.
   - Concise: `viewMode: "default"`, also when the user has a saved `/focus` or `verbose`.
   - Detailed: the app sets no `viewMode`; the user's own settings apply, including a saved `/focus`.
3. A change applies to new sessions and to a session's next resume. Running sessions do not change.
4. The omp control and the Claude Code control each describe each of their three values: what the session shows, and the configuration the app sets:
   - omp: Concise `display.toolActivity: concise`, `hideThinkingBlock: true`; Hidden `display.toolActivity: hidden`, `hideThinkingBlock: true`; Detailed nothing.
   - Claude Code: the `viewMode` of requirement 2, and that fullscreen (`CLAUDE_CODE_NO_FLICKER=1`) is set for every value.
   - The shortcuts that show details, as observed live, and when a change applies.
5. The omp behaviour of 088 does not change.
6. Nothing is written to `~/.claude`, `~/.omp`, or a project's `.claude` or `.omp`.
7. A session starts on the minimum supported Claude Code version with each value.
8. The user guide describes the values and keys for both harnesses, fullscreen, and what "Search history" and the archive hold for Claude Code sessions.
9. Settings has a new tab, Sessions. The tab order is General, Sessions, Notifications, Harnesses, Prices.
10. These cards move from General to Sessions, in this order: Tool activity (both controls), Agent orchestration (max child sessions), Session limit, Terminal (screen reader mode). General keeps Theme, Keyboard, Power, Canvas, Side pane and the hidden Files paths.
11. The cards only move: their behaviour, texts other than Tool activity, stored values, and loading and error handling do not change. The user guide names the new location of each moved setting.

Out of scope: Cursor sessions, per-session or per-profile values, a switch for fullscreen, restoring the conversation in tmux history or the archive, blocking `/focus`, `/tui` or `Ctrl+O` inside a session, overriding `CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN` or screen reader mode (these keep the classic renderer).

## Acceptance criteria

- With no stored Claude Code value, also when the omp value is stored as Hidden or Detailed, a new Claude Code session gets `viewMode: "default"` in `--settings` and `CLAUDE_CODE_NO_FLICKER=1`.
- With the Claude Code value Hidden, `viewMode` is `"focus"`. With Detailed, `--settings` has no `viewMode`. The fullscreen variable is set in all three cases.
- A resumed session gets the current value of its harness and fullscreen.
- A value stored before this task is shown and applied as the omp value.
- Changing the omp value leaves the Claude Code launch arguments unchanged, and changing the Claude Code value leaves the omp ones unchanged.
- Hooks, status line and theme in `--settings` are the same as before this task.
- With `tui: "default"` saved by the user, a session started by the app still renders fullscreen.
- For the same stored omp value, omp and Cursor launch arguments and environment are the same as before this task.
- The user's Claude and omp config files are byte-identical before and after a session.
- A session on Claude Code 2.1.326 starts with each value.
- Live in the app: Hidden shows focus view and Concise does not, also after `/focus` was saved; mouse wheel scrolls the conversation; selecting text copies it; what `Ctrl+O` does in each value and how the tmux scrollbar behaves are recorded, and the card text matches.
- The Tool activity controls state, for each of the three values and both harnesses, the behaviour and the configuration of requirement 4.
- Settings shows the tabs General, Sessions, Notifications, Harnesses, Prices in this order; Sessions is reachable by the same means as the other tabs.
- Sessions shows Tool activity, Agent orchestration, Session limit and Terminal in this order, and General shows none of them.
- Theme, Keyboard, Power, Canvas, Side pane and the hidden Files paths are still on General.
- A value saved in a moved card before this task is shown on Sessions, and saving, validation and error messages of the moved cards work as before.
- UX: the Tool activity card has a block "omp" and a block "Claude Code", each with its own segmented control under a distinct accessible name.
- UX: under each control, without any interaction and whatever value is selected, Detailed, Concise (marked default) and Hidden are listed with what the session shows and a "Sets:" line ("nothing" / no `viewMode` for Detailed), in the wording of UX/UI decisions; a Claude Code behaviour or shortcut sentence may instead be the observed text recorded in the feature log.
- UX: the Claude Code block states that fullscreen (`CLAUDE_CODE_NO_FLICKER=1`) applies with every value, and names the two cases that keep the classic renderer, saying that the screen reader mode is Claude Code's own and not the Terminal card's setting.
- UX: the card states that a value applies to new and resumed sessions, that running sessions do not change and that the setting does not affect Cursor Agent sessions; "Applies to omp sessions only" is gone.
- UX: the value descriptions add no tab stop and are not part of a control's accessible description.
- UX: in an 800 px wide window (220 px Settings sidebar included) all card text is readable, with no horizontal scroll or truncation.
- UX: once the Sessions page has loaded, the descriptions stay visible while a control's value loads and after its read or save error; the error shows in that control's block, and the two Retry buttons have distinct accessible names.
- UX: each Claude Code shortcut and behaviour sentence on the card matches the live-check observation recorded in the task's feature log.
- UX: the Sessions page is at `#settings/sessions` with the heading "Sessions"; while its settings load or after that read fails it shows the same loading placeholder or error with Retry as General, and none of its four cards.

## Architectural decisions

- **Fullscreen always, not a setting.** User decision: pinned input, mouse, memory use. `CLAUDE_CODE_NO_FLICKER=1` because it overrides the saved `tui` value and still applies after a failed fullscreen start.
- **This replaces 088's decision to leave Claude Code alone.** In fullscreen tmux keeps no history of the conversation, so "Search history" and the session archive hold only what was there before the harness started and the last screen. The user accepted this; resume (036) and transcript mode still give the conversation.
- **`viewMode` in the existing per-session `--settings`.** It overrides saved `/focus` and `verbose` without writing user files.
- **Detailed sets no view mode**, as for omp.
- **One value per harness.** The harnesses differ in what each value does, so the user chooses them separately. The existing stored value stays with omp.
- **Sessions tab by subject.** It holds the settings about how sessions run; General keeps the app-wide ones.

## UX/UI decisions

- **Sessions page.** Route `#settings/sessions`. Built like General: sidebar link with no extra decoration, `h2` "Sessions", cards in the requirement 10 order. All four cards, Tool activity included, are inside the page load gate: while the page settings load, the loading placeholder stands in place of them; if the read fails, the error with Retry does; no card and no description shows then. The save error banner is below the cards, as on General.
- **One Tool activity card, two blocks.** Heading "Tool activity", the intro, then block "omp" and block "Claude Code" (subheadings), then the Cursor note. Each block: segmented control (order Detailed, Concise, Hidden; default Concise), then the three value descriptions. The controls are named "Tool activity for omp" and "Tool activity for Claude Code".
- **All descriptions visible.** A static description list per block (value name, behaviour, "Sets:" line), independent of the selection, so values can be compared before picking. No tooltip, disclosure or selected-item highlight. Keys, variables, `/focus` and `verbose` in `code`.
- **Accessibility and layout.** Native headings and description list, not focusable. A control's description is the intro plus its own error, not the list. Text wraps; nothing is truncated.
- **Text styles** (existing tokens). Block subheading `h4`: `--text-group`. Value name (`dt`): `--text-emphasis`. Behaviour: `--text-body`. "Sets:" line: `--text-caption` in `--color-muted`, as `.help`; intro and notes use `.help`. `dd` has no indent; `--space-2` between values.
- **States.** Once the page has loaded, each Tool activity control loads, saves and reports its read or save error on its own, inside its block, as in 088. Descriptions show in each of these control states. The two read-error buttons show "Retry" and are named "Retry Tool activity for omp" and "Retry Tool activity for Claude Code".
- **Copy** (plain English constants; replaces the 088 help paragraph):
  - Intro: "How much new and resumed sessions show. Running sessions keep their current view."
  - omp, Detailed: "Your own omp display settings apply." / "Sets: nothing."
  - omp, Concise (default): "One row per tool call; thinking is hidden. Ctrl+O shows or hides tool details; Ctrl+T shows thinking." / "Sets: `display.toolActivity: concise`, `hideThinkingBlock: true`."
  - omp, Hidden: "No tool rows; thinking is hidden. Ctrl+O does not show tool rows; Ctrl+T shows thinking." / "Sets: `display.toolActivity: hidden`, `hideThinkingBlock: true`."
  - Claude Code, Detailed: "Your own view settings apply, including a saved `/focus`." / "Sets: no `viewMode`."
  - Claude Code, Concise (default): "Normal view with shortened tool output, also if you saved `/focus` or `verbose`. Ctrl+O opens the full transcript and back." / "Sets: `viewMode: \"default\"`."
  - Claude Code, Hidden: "Focus view: your last prompt, a one-line summary of tool calls with edit counts, and the final response. Ctrl+O opens the full transcript and back." / "Sets: `viewMode: \"focus\"`."
  - Under the Claude Code list: "Claude Code sessions run fullscreen with every value: the app sets `CLAUDE_CODE_NO_FLICKER=1`. Claude Code's own screen reader mode (not the Terminal card's setting) and `CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN` keep the classic renderer."
  - End of card: "This setting does not affect Cursor Agent sessions."
- **Live check wins.** The Claude Code behaviour and shortcut sentences come from Claude Code's documentation, not from the app. The live check records what it observed in the task's feature log. Where that differs, the card shows the observed text and this section is updated to it.
- **Card scope.** Mouse, scrollbar, "Search history" and archive contents are in the user guide, not in the card.
