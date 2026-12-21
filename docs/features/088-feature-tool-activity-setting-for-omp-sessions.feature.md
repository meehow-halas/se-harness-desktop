---
id: 088-feature-tool-activity-setting-for-omp-sessions
title: Tool activity setting for omp sessions
status: todo
type: feature
depends: []
relates: [036-resume-coding-agent-sessions-after-reboot, 037-live-git-branch-status-line-in-omp-and-claude-code-sessions, 087-feature-restart-harness-from-the-session-menu]
tracker:
ui: true
---

# Tool activity setting for omp sessions

## Abstract

omp prints a full card for every tool call and its thinking blocks, so the conversation is hard to read. A new app setting, "Tool activity", limits what omp sessions started by the app print. The default, Concise, shows one row per tool call, and Ctrl+O expands the details in the same terminal. It is for engineers who want to read the conversation and check the details only when needed.

## Requirements

1. Settings > General has a "Tool activity" setting with the values Detailed, Concise and Hidden. The default is Concise, also when the stored value is missing or unknown.
2. For omp sessions the app starts or resumes:
   - Concise: `display.toolActivity: concise` and `hideThinkingBlock: true`.
   - Hidden: `display.toolActivity: hidden` and `hideThinkingBlock: true`.
   - Detailed: the app sets neither key, so the user's own omp settings apply.
3. Concise and Hidden override the user's own values of these two keys, in sessions the app starts only.
4. The setting works whether or not omp's git segment is hidden (037). When `statusLine.showHookStatus` is false or cannot be read, the tool activity keys are still passed and the git keys are not.
5. A change applies to new sessions and to a session's next resume. Running sessions do not change.
6. The setting's description says that: it applies to omp sessions; in Concise, Ctrl+O shows and hides the tool details; in Hidden, Ctrl+O does not show them; Ctrl+T shows thinking; a change applies to new and resumed sessions.
7. Nothing is written to `~/.omp`, `~/.claude`, or a project's `.omp` or `.claude`.
8. A session starts on the minimum supported omp version (19.4.0). If that version rejects the keys, the app does not pass them to versions that reject them.
9. If the overlay cannot be written, the session still starts, without it.
10. The user guide (settings and harnesses pages) describes the setting and the keys.

Out of scope: a side tab or panel, an own chat view, folding text that is already printed, any change to Claude Code or Cursor sessions, per-session or per-profile values.

## Acceptance criteria

- With no stored value, a new omp session gets one `--config=<file>` whose content sets `concise` and `hideThinkingBlock: true`.
- With Hidden, the file sets `hidden` and `hideThinkingBlock: true`. With Detailed, neither key is in any overlay.
- With Concise and `showHookStatus` false, failing or timing out, the overlay has the tool activity keys and no `statusLine` key.
- With Detailed and `showHookStatus` true, the overlay content is the same as before this task. With Detailed and `showHookStatus` not true, there is no `--config`.
- After the setting changes, a resumed omp session gets the new value. The overlay file of an earlier session is still there and unchanged.
- Claude Code and Cursor session commands are the same for all three values.
- The user's omp and Claude config files are byte-identical before and after a session.
- An omp 19.4.0 session starts with each value.
- Live in the app: in Concise, a tool call takes one row, Ctrl+O expands the tool details and pressing it again collapses them, and Ctrl+T shows thinking.
- The chosen value is still selected after an app restart. A failed save restores the previous value and shows an error.
- UX: Settings > General has a card with the `h3` "Tool activity" and a `SegmentedControl` (single-select toggle group) with the accessible label "Tool activity display" and items in the order Detailed, Concise, Hidden. Concise is selected when nothing is stored or the stored value is unknown.
- UX: Arrow keys move the choice; a pick is saved at once with no Save button. While the value loads and after a failed read the control is disabled and shows Concise.
- UX: A failed read shows `ThemeReadError` (message and Retry) inside the card; Retry re-reads the value. A failed save restores the previous value and shows "Could not save this setting. Try again." in `<p id="tool-activity-error" class="field-error" role="alert">` inside the card, not in the General bottom banner.
- UX: The help text is one visible paragraph with `id="tool-activity-help"` under the control, with exactly the wording given under "Help text" in UX/UI decisions. The control's `aria-describedby` lists `tool-activity-help`, and `tool-activity-error` only while the error is shown.
- UX: The card sits in General after Terminal and before Side pane, uses the `card` and `help` styles, adds no new tab, panel or colour, and is shown whether or not the user has omp sessions.

## Architectural decisions

- **omp's own display modes, not output filtering.** The harness redraws its own screen, so only omp can expand details in place. Filtering terminal text would break the display and lose the details.
- **The existing per-session overlay (037).** One overlay file holds the git keys and the tool activity keys. Each part is decided on its own. The file stays named by its content and kept, so resume (036) works.
- **Detailed sets nothing.** It gives users a way to keep their own omp display settings.
- **Claude Code is left alone.** Its default view already collapses tool calls. Its focus view needs the alternate screen, where tmux keeps no history, which would break history search and the session archive.
- **One global setting** in the existing settings store. No per-session control, to keep the app uncluttered.

## UX/UI decisions

- **Placement: a new `card` "Tool activity" in Settings > General, after Terminal, before Side pane, always shown (also with no omp sessions).** It is a terminal-display setting, so it sits with the terminal; its own card keeps its longer help text apart. No new tab (Q1: user rejected tabs and panels).
- **Control: `SegmentedControl` (a single-select toggle group, `src/renderer/ui/Forms.tsx`) with Detailed / Concise / Hidden.** The card heading is an `h3` "Tool activity"; the control's accessible label is "Tool activity display" (heading and label differ, as in the Side pane card). Own read and save in a new `ToolActivitySetting`, like `ThemeSetting`, not in the shared General load. Three mutually exclusive named values fit a single-select group, not a checkbox. Order runs from most to least output. Concise is the default, also for a missing or unknown stored value.
- **Save and states.** Saved at once on a pick, no Save button. Loading and failed read: the control is disabled and shows Concise (the component cannot show an empty selection and no new component is added). A failed read also shows `ThemeReadError` (message and Retry) inside the card, not the General bottom banner. Failed save: the previous value is restored and `<p id="tool-activity-error" class="field-error" role="alert">` shows "Could not save this setting. Try again." (the `THEME_SAVE_ERROR` string) under the help text. A newer pick wins over a late failure of an older one. No success message.
- **Help text.** One paragraph, `<p id="tool-activity-help" class="help">`, always visible (not a tooltip), in this order: scope, Detailed, Concise, Hidden, shortcuts, timing. The control's `describedBy` is `tool-activity-help`, plus `tool-activity-error` only while the error is shown. Exact text: "Applies to omp sessions only. Detailed leaves omp's own display settings as they are. Concise shows one row per tool call, and hides thinking; Ctrl+O shows or hides the tool details. Hidden shows no tool rows and hides thinking; Ctrl+O does not show them. In both, Ctrl+T shows thinking. A change applies to new and resumed sessions; running sessions keep their current view." This is the only discoverability of the shortcuts, so it stays in the card.
- **No per-session UI, no live indicator.** A badge or banner would add clutter the user rejected.
- **Labels.** Detailed / Concise / Hidden are the user-facing names; the omp keys appear only in the guide.
- **Accessibility.** Keyboard arrows move the choice, the error is an alert, no information by colour alone. No new tokens or components.
