---
id: 103-feature-colour-the-markdown-preview-and-source-views
title: Colour the Markdown preview and source views
status: done
type: feature
depends: []
relates: [101-feature-tracker-only-task-content-in-the-tasks-tab, 032-preview-files-in-the-side-pane, 059-feature-session-review-notes-files, 075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle, 077-feature-review-notes-on-artifact-previews]
tracker:
ui: true
---

# Colour the Markdown preview and source views

## Abstract

Markdown in the Files previewer, the Artifacts pane and tracker content in the Tasks tab is mostly one colour, so front matter, code and structure are hard to tell apart. This task colours the formatted and source views with the libraries already in use (markdown-it, highlight.js), for people reading agent-written files.

## Requirements

- Formatted view (Files, Artifacts, Tasks tracker content): the leading YAML front matter block is coloured as YAML.
- Formatted view: a fenced code block with a language that the bundled highlight.js knows is coloured by that language. No language or an unknown one: plain text, no guessing.
- Formatted view: headings, links and block quotes each have their own colour.
- Source view of Markdown (`.md` / `.markdown` in Files and Artifacts, tracker content in the Tasks tab): Markdown syntax is coloured; the front matter block is coloured as YAML, not as Markdown.
- Colours work in the light and dark themes.
- Changes diffs of `.md` / `.markdown` files stay as today (no syntax colours).
- Unchanged: source text and line numbers, selection and review notes, sanitising (no raw HTML, images or navigable links), and the other preview kinds.

## Acceptance criteria

- A formatted view of a file with front matter shows YAML token classes inside the front matter block, and its text is unchanged.
- A ```` ```ts ```` fence shows token classes; a fence with no language or an unknown one shows none; HTML inside any fence stays text.
- Headings, links and quotes in the formatted view differ in colour from body text in both themes.
- The source view of a `.md` file in Files and in Artifacts shows token classes for headings and YAML keys, and its text equals the file text.
- The source view of tracker content in the Tasks tab shows token classes for headings and YAML keys, its text equals the tracker text, and HTML in it stays text.
- A review note on a selection in a coloured source view, also one that crosses coloured spans, gets the same line range as in plain text.
- A diff line of a `.md` file in Changes has no token classes.
- Coloured text keeps at least 4.5:1 contrast against its background in both themes.
- No new dependency.
- UX: in the formatted view headings use `--syntax-keyword`, links `--color-accent` with an underline, block quotes `--syntax-comment` with a left bar, and body text `--color-fg`.
- UX: a YAML or code token class has the same colour in front matter (formatted and source views) and in formatted fenced blocks, in both themes.
- UX: in a Markdown source view headings are semibold and in `--syntax-keyword`, strong is bold, emphasis is italic, quotes are `--syntax-comment`, link text is `--syntax-string`, link URLs are `--color-accent`, and list bullets and inline code differ in colour from body text.
- UX: every line of a Markdown source view has the same font size and line height; in Files and Artifacts the line numbers stay aligned with their lines.
- UX: the front matter box keeps its border and background, and keys differ in colour from string values.
- UX: a `.yaml` or `.ini` file preview looks as before.
- UX: in a Markdown source view front matter keys and values are coloured as YAML, no front matter line or closing `---` looks like a heading, and a fenced block is one colour.
- UX: the source view of tracker content in the Tasks tab uses the same colours as the source view in Files.

## Architectural decisions

- Colouring stays in markdown-it's `highlight` option and highlight.js: no new library, and the output still passes through DOMPurify.
- Colours come only from the existing theme tokens (`--syntax-*`, and accent where already used for links); no literal colours.
- Front matter is highlighted apart from the body, because the highlight.js Markdown grammar does not know it.
- Markdown source colouring must not reach the Changes diff: per-line highlighting cannot know it is inside front matter or a fence.
- This replaces the rule from 032 that Markdown source looks like plain text.

## UX/UI decisions

- One colour map for all Markdown views: a YAML or code token class has the same colour as in today's code view, wherever tokens appear: front matter in both views, and fenced blocks in the formatted view. Reason: one visual language.
- Covered views: Markdown in Files, Artifacts and Tasks tab documents, and tracker content in the Tasks tab, whose source view is coloured too. The Changes diff is not covered and looks as today.
- Formatted view: body text stays `--color-fg`; headings `--syntax-keyword`; links `--color-accent`, underlined as today; block quotes `--syntax-comment` with a left bar in `--color-border-strong`. Headings do not use `--syntax-function`: in the light theme it is too close to the link blue. The quote bar is 3px with `--space-3` of padding beside it. A link inside a heading or a quote stays `--color-accent`.
- Markdown source: headings `--syntax-keyword` and semibold; list bullets `--syntax-type`; inline and code-block text `--syntax-builtin`; link text `--syntax-string`, link URL `--color-accent`; quotes `--syntax-comment`; strong is bold and emphasis italic, with no colour of their own. One font size and line height, so line numbers and review notes stay aligned. The leading front matter is coloured as YAML, its `---` lines in `--syntax-comment`, and no line in it or its closing `---` looks like a heading. A fenced block, with or without a language, is one colour (`--syntax-builtin`), fence lines included, with no per-language tokens.
- Rules added for Markdown do not change how other file types look.
- Front matter keeps its current box (border, background, wrapping); only the tokens inside are coloured.
- Fenced blocks in the formatted view keep their current box; a block with a known language gets token colours, one with no language or an unknown one stays `--color-fg`. No language label and no new control.
- No new UI text, control or state. The tracker source view stays without a line-number gutter.
- Colour is never the only cue: headings by size and weight (source: `#`), links by underline (source: link syntax), quotes by the bar (source: `>`). Token spans add no roles or ARIA.
