# Implementation prompt

Files tracker path: `docs/prompt/032-preview-files-in-the-side-pane.prompt.md`. Reference files by path. The Implementer still writes their own plan.

## Goal

The Files side pane (031) shows a read-only preview of the selected file on the left, with the tree on the right. Both columns resize by drag and keyboard; the split persists. Text, Markdown (Source / Formatted), source code with syntax colours, and images are previewed; binary, too-large and unreadable files get the states from the spec.

## Order

1. Main process: `files.readPreview` IPC in `src/main/files/` — reuse `resolveInsideRoot` and the symlink checks in `fileTree.ts`; size limit 1 MB; NUL-byte check on the first 8 KB; return text, image data URL with MIME type, or metadata-only "no preview". Tests in `tests/main/filesIpc.test.ts` style.
2. Shared types in `src/shared/api.ts` (preview DTO) and preload wiring in `src/preload/preload.ts`.
3. Renderer previewer component next to `src/renderer/files/FilesPanel.tsx`: loading / empty / error states; Source / Formatted icon-button switch for Markdown; discard stale responses when selection changes.
4. Markdown rendering and code highlighting, using the library chosen in D-L1 (see the spec). Sanitise Markdown HTML; no scripts, no remote loads. JSON (Pretty / Raw, invalid-JSON fallback) and CSV (Table / Raw, RFC 4180 parser, 5 000-row cap, field-count marker) are pure functions with direct unit tests; no new dependency for them.
5. Layout: vertical split inside the Files area, drag and keyboard splitter, clamp with `MIN_PANE_PX`, `MIN_WIDTH_PCT`, `MAX_WIDTH_PCT` from `src/renderer/shells/sessionLayout.ts`; persist the value in the settings key-value store.
6. CSS in `src/renderer/styles/sessions.css` (Files area) using tokens from `src/renderer/styles/tokens.css`; no new hex colours.
7. Shortcuts: add a macOS-only Cmd+J `toggleShell` row to `SHORTCUT_BINDINGS` in `src/shared/shortcuts.ts`, before the Cmd+Shift+T row, which stays (D-K1, decided). Tests in `tests/renderer/shortcuts.test.ts` (Cmd+J, Ctrl+J, Cmd+Shift+J, Cmd+Shift+T, chord text, menu accelerator). Linux rows unchanged: Ctrl+Shift+T, Ctrl+Shift+E, Ctrl+Shift+F search; Ctrl+J not taken (D-K2, D-K3, decided).
8. Changelog and version (decided, Q7): no bump; the 032 line is in the untagged `[0.8.0]` entry of `CHANGELOG.md`, `package.json` stays 0.8.0.
9. Decisions taken after the first run (all built): icon-only view switches with tooltip (Q6); splitter `open-view__splitter`, refresh in the tree column corner, `--term-bg` background, border under every side-pane bar, no session name in the pane bar or Files area (Q8); Markdown default Formatted, JSON Pretty coloured (Q9); JSON Raw without colours (Q10).

## New dependencies

Approved (D-L1 option A, Q5), already in `package.json`: `markdown-it`, `dompurify`, `highlight.js`; dev `@types/markdown-it`. Renderer CSP `img-src` includes `data:` (`src/renderer/index.html`).

## Remaining work

See the spec section "Open items after implementation": D-M1 app-wide Markdown view, middle truncation of the header path, arrow-key preview vs the `aria-selected` marking, and a run of the built Electron app.

## Existing code to reuse

- `src/main/files/fileTree.ts` — `resolveInsideRoot`, symlink checks, `FileEntry` contract.
- `src/main/files/ipc.ts` — IPC registration pattern and `rootFor` scope rule.
- `src/renderer/files/FilesPanel.tsx`, `src/renderer/files/filesModel.ts` — tree, selection state.
- `src/renderer/shells/sessionLayout.ts` — splitter constants and clamping (`clampPct`, `KEY_STEP_PCT`).
- `src/renderer/shells/SidePane.tsx` — pane bar and icon-button pattern.
- `src/shared/ansiRender.ts` — example of a pure parser that returns data, not DOM (model for a pure highlighter output).
- `src/renderer/styles/tokens.css` — `--font-mono`, text and colour tokens.

## What not to change

- `src/main/files/fileTree.ts` listing behaviour — the tree contract stays.
- `src/shared/filesSettings.ts` hidden-pattern behaviour.
- Layout format in `sessionLayout.ts` `SessionLayout` (only read the constants).
- Insert-path behaviour (Enter and drag) in the tree.
- `src/renderer/terminal/chords.ts` and the terminal key handler in `src/renderer/terminal/TerminalView.tsx`: Ctrl+J must keep reaching the PTY.
- `togglePane` rule in `src/renderer/shells/sessionLayout.ts` and the Linux chords (Ctrl+Shift+T, Ctrl+Shift+E, Ctrl+Shift+F search).
