---
paths:
  - "docs/**/*.md"
  - "docs/**/*.mdx"
---

# Documentation content

These rules do not apply to seh's own files when they sit in the docs directory: `features/`, `prompt/`, `feature-log/`, `designs/`, `tests/`, `brainstorm/`, `lessons/`, `run-reports/`, `prd.md`.

- A page is one kind of document (tutorial, how-to, reference or explanation; Diátaxis). Link to the other kind, do not mix it in.
- Do not copy reference content that another page already holds. Link to it.
- A command, option, code sample or API name matches what the project's source supports today (code, OpenAPI file, CLI `--help`). Do not invent one.
- A statement you cannot confirm from the source of truth is not written as fact. Ask, or leave it out.
- Follow the project's prose and Markdown linters (`vale`, `markdownlint`) when it has them. Do not add one or relax its configuration to pass.
