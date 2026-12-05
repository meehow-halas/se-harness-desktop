// History search (006 D17): case-insensitive substring over the full history text (`capture-pane -p -J -S -`, plain).
// Line numbers count from the oldest history line (0), the same numbering `copy-mode` goto-line uses.

import { HISTORY_RESULT_CAP, type HistoryMatchDto } from '../../shared/api';

export const MAX_HISTORY_RESULTS = HISTORY_RESULT_CAP;
const SNIPPET_BEFORE = 40;
const SNIPPET_CHARS = 160;

export type HistoryMatch = HistoryMatchDto;

export interface HistorySearchResult {
  // Every line that matched, even past the cap.
  total: number;
  // The first MAX_HISTORY_RESULTS matches, in line order.
  matches: HistoryMatch[];
}

function escapeForRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The line around a match at [start, start + length) of the ORIGINAL line, cut to a window with ellipses.
function snippetOf(text: string, start: number, length: number, line: number): HistoryMatch {
  const from = Math.max(0, start - SNIPPET_BEFORE);
  const to = Math.min(text.length, from + SNIPPET_CHARS);
  const windowText = text.slice(from, to);
  const at = start - from;
  return {
    line,
    before: (from > 0 ? '…' : '') + windowText.slice(0, at),
    match: windowText.slice(at, at + length),
    after: windowText.slice(at + length) + (to < text.length ? '…' : ''),
  };
}

// A whitespace-only query is empty: it finds nothing (the panel says so too).
export function searchHistory(historyText: string, query: string): HistorySearchResult {
  if (query.trim() === '') return { total: 0, matches: [] };
  // A regular expression with the case-insensitive flag matches in the original line, so the offsets it reports
  // are the original line's offsets (lower-casing can change a string's length, which would shift them).
  const pattern = new RegExp(escapeForRegExp(query), 'iu');
  const matches: HistoryMatch[] = [];
  let total = 0;
  const lines = historyText.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const hit = pattern.exec(lines[i]);
    if (hit === null) continue;
    total += 1;
    if (matches.length < MAX_HISTORY_RESULTS) {
      matches.push(snippetOf(lines[i], hit.index, hit[0].length, i));
    }
  }
  return { total, matches };
}
