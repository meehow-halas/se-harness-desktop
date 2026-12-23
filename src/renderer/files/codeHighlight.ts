// Syntax colours for the code view (032 D7). highlight.js gives token classes (`hljs-keyword`, ...); the colours come from
// the theme tokens in sessions.css, never literal colours here. The output is escaped HTML.

import hljs from 'highlight.js/lib/common';

const LANGUAGE_BY_EXTENSION: Readonly<Record<string, string>> = {
  ts: 'typescript', tsx: 'typescript', js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  html: 'xml', xml: 'xml', css: 'css', cs: 'csharp', py: 'python', go: 'go', rs: 'rust', java: 'java', swift: 'swift', kt: 'kotlin',
  rb: 'ruby', php: 'php', sh: 'bash', yml: 'yaml', yaml: 'yaml', sql: 'sql', c: 'c', h: 'c', cpp: 'cpp',
  json: 'json', toml: 'ini',
};

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Colours `text` as `language` (a highlight.js name or alias). An unknown language gives plain escaped text, never a guess.
export function highlightAs(text: string, language: string): string {
  if (!hljs.getLanguage(language)) return escapeHtml(text);
  return hljs.highlight(text, { language, ignoreIllegals: true }).value;
}

// Markdown (`md`) is not in the map on purpose: the Changes diff highlights line by line through this function, and one
// line does not say whether it is inside front matter or a fence. Markdown source has its own highlighter.
export function highlightCode(text: string, fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const ext = dot > 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  return highlightAs(text, LANGUAGE_BY_EXTENSION[ext] ?? '');
}
