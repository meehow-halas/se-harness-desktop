---
id: 073-bug-session-auto-name-never-tag-markup
title: Session auto name never taken from tag markup
status: done
type: bug
depends: []
relates: [038-sidebar-session-naming-and-side-pane-ux-fixes]
tracker:
ui: false
---

# Session auto name never taken from tag markup

## Abstract

A session with a default name takes its name from its first prompt (021, 038 R1). When the prompt holds a tag block whose closing tag carries attributes (Claude Code pasted text: `</pasted_content id="22ee">`), the 038 unwrap fails and the session is named after the raw opening tag. Users then see `<pasted_content id="22ee">` in the sidebar instead of words they wrote. No line made only of tag markup may name a session, and the user's own words outside tag blocks come first.

## Requirements

- Steps to reproduce: in sehd start a Claude Code session with a default name; paste a long text so the first prompt reaches the hook as `\n\n<pasted_content id="22ee">[pasted text]</pasted_content id="22ee">\n`.
- Expected: the session is named from text, never from tag markup.
- Actual: the session is named `<pasted_content id="22ee">` (session 568e1d7c).
- Environment: macOS, Claude Code harness, hook payload path (`initial_prompt` null); sehd 0.19.0; Claude Code version unknown.
- A closing tag may carry attributes: `</name attr…>` closes `<name …>` the same as `</name>`.
- A tag block is an opening tag that starts a line (after whitespace) and the closing tag that pairs with it (same-name nesting counted) when that closing tag ends a line (before whitespace). A block may span one line or many and may be nested.
- A line made only of tag markup (opening, closing or self-closing tags and whitespace) never names a session: it is skipped and the next line with text is used.
- Name source order (Q2): the first text line outside every tag block (the user's own words); only when the prompt has no text outside any block, the first text line inside the first block, with the same rule applied inside it. Example: `<pasted_content>log…</pasted_content>\nNapraw to` → `Napraw to`.
- Tags inside the user's own text stay as in 038: `Use <div> here`, `<b>bold</b> is wrong here`, `<b>one</b> and <b>two</b>` keep their names unchanged.
- The 021 / 038 rules still apply to the chosen line: whitespace collapsed, control characters removed, 40-character cut with `…`; a chosen line that is a slash command (`/`) or a `[sehd]` wake message does not name the session (no fallback to a later line).
- Same rule for every harness and both entry points (initial prompt and hook prompt). Names already set are not changed (038 Q6); session 568e1d7c keeps its name until the user renames it.

## Acceptance criteria

- `\n\n<pasted_content id="22ee">Pasted log line one\nline two</pasted_content id="22ee">\n` names the session `Pasted log line one`.
- `<pasted_content id="1">log line</pasted_content id="1">\nNapraw to` names the session `Napraw to`.
- A prompt whose first line is only markup (`<pasted_content id="x">` with no closing tag, or `<a><b>`) followed by `Fix it` names the session `Fix it`; a prompt made only of markup does not name it.
- No derived name is ever a line made only of tag markup.
- Every existing 038 R1 and 021 naming test keeps passing unchanged (wrapped, nested, multi-line, 40-character, inner tags, mismatched closing tag, wrapped slash / wake / empty).
- Unit tests in `tests/main/sessionName.test.ts` fail if a closing tag with attributes is not recognised, if a markup-only line can become the name, or if block text wins over text outside blocks.
- Patch version bump in `package.json` and `package-lock.json` with a `### Fixed` line in `CHANGELOG.md`.

## Architectural decisions

- Q1: one general rule instead of a `pasted_content` special case: closing tags with attributes are accepted and markup-only lines are skipped, so any future tag shape is covered (user's choice).
- Q2: text outside tag blocks wins over text inside them, because it is the user's own words; block text is the fallback (user's choice).
- Q3: the fix stays in the pure, harness-independent name rule (`src/main/sessions/sessionName.ts`); callers, store and hook handling do not change. No new dependency, no HTML parser.
- Q4: the slash-command / wake-message check applies to the chosen line only, without fallback, as in 021, so a prompt that starts with a command still does not name the session.
- Q5: existing names are not repaired, same as 038 Q6.
- Q6: `ui: false`: no screen, interaction or UI copy changes; only the derived name string changes, so no Designer stage.
