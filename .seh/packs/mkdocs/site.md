---
paths:
  - "docs/**/*.md"
  - "mkdocs.yml"
---

# MkDocs

These rules do not apply to seh's own files when they sit in the docs directory: `features/`, `prompt/`, `feature-log/`, `designs/`, `tests/`, `brainstorm/`, `lessons/`, `run-reports/`, `prd.md`.

- Pages and media live under `docs_dir` from `mkdocs.yml` (default `docs/`).
- When `mkdocs.yml` has a `nav`, adding, moving or removing a page updates it, unless `not_in_nav` or `exclude_docs` covers the page. Without a `nav`, do not introduce one.
- A link to a page targets the `.md` file with a relative path (`../guide/install.md#requirements`). No root-absolute `/path` links unless `validation.links.absolute_links` is `relative_to_docs`.
- Admonitions and other extension syntax are used only when `markdown_extensions` or a plugin in `mkdocs.yml` enables them (`admonition` is not on by default).
- Check anchors yourself: a broken anchor fails `mkdocs build --strict` only when `validation.links.anchors` is `warn`.
- When the project builds with `mkdocs build --strict`, that is the build check. Do not drop `--strict` or lower a `validation` level to pass.
