---
paths:
  - "docs/**/*.md"
  - "docs/**/*.mdx"
---

# Documentation structure

These rules do not apply to seh's own files when they sit in the docs directory: `features/`, `prompt/`, `feature-log/`, `designs/`, `tests/`, `brainstorm/`, `lessons/`, `run-reports/`, `prd.md`.

- Follow the structure, tone and terminology of the neighbouring pages before applying a rule below.
- A page has one H1 (or the front matter `title` where the project uses that instead). Heading levels do not skip (no H3 directly under H1).
- The H1, the front matter `title` and the navigation entry of a new page name the same thing.
- A link to an internal page or heading is a relative link to a file and anchor that exist. No full site URL for an internal page.
- Renaming, moving or deleting a page or heading updates the links that pointed to it.
- An informative image has non-empty alt text. A decorative image has empty alt text.
- A fenced code block declares its language (`text` for plain output).
- Link text names the target. No "here" or bare "link".
