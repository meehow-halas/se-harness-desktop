# Implementation prompt

## Goal

Markdown is coloured in the formatted and source views of Files, Artifacts and Tasks tracker content; Changes diffs of Markdown files are unchanged.

## Order

1. Formatted view: front matter and fenced code colouring, with styles for tokens, headings, links and quotes.
2. Source views in Files, Artifacts and Tasks tracker content, with review notes still giving correct lines.
3. CHANGELOG entry (new, backward-compatible behaviour).

## New dependencies

None.

## Existing code to reuse

- `src/renderer/files/markdownPreview.ts` — renderer shared by Files and Artifacts
- `src/renderer/files/codeHighlight.ts` — highlight.js wrapper; `markdown` and `yaml` are in `lib/common`
- `src/renderer/files/FilePreviewer.tsx` (`CodeLines`, `TextLines`) and `src/renderer/artifacts/ArtifactPreview.tsx` — source views
- `src/renderer/tasks/TrackerParts.tsx` (`TrackerDocument`) — source view of tracker content; the text is untrusted
- `src/renderer/styles/sessions.css` — `.files-preview__code .hljs-*` rules (Markdown also emits bullet, code, emphasis, strong, link, quote, section)
- `src/renderer/styles/tokens.css` — `--syntax-*`

## What not to change

- `src/renderer/changes/ChangesPanel.tsx` behaviour: it calls `highlightCode`, so mapping `md` there must not colour diffs
- Sanitiser settings and `data-src-start` / `data-src-end` attributes in `markdownPreview.ts`
- `package.json` dependencies
