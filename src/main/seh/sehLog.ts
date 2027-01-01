// seh's rule for an open change (107), mirrored from `.seh/scripts/task-state.cjs`; a contract test compares the two.
// The app runs no project script, so it reads the log itself. Pure.

import type { SehTaskDates } from '../../shared/sehTasks';

export interface LogEntry {
  agent: string;
  action: string;
  items: string[];
}

const splitItems = (text: string): string[] => text.split(/<br\s*\/?>/i).map((i) => i.trim()).filter(Boolean);

// The day that starts a date cell, without a time; null unless it names a real day.
function day(cell: string): string | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(cell);
  if (found === null) return null;
  const [year, month, date] = found.slice(1).map(Number);
  const at = new Date(Date.UTC(year, month - 1, date));
  return at.getUTCMonth() === month - 1 && at.getUTCDate() === date ? found[0] : null;
}

// Only rows of the file table carry a date; a tracker's entries have none in their text.
type DatedEntry = LogEntry & { date: string | null };

function parseDated(text: string): DatedEntry[] {
  const entries: DatedEntry[] = [];
  let current: DatedEntry | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('|')) {
      current = null;
      const cells = line.replace(/\|$/, '').split(/(?<!\\)\|/).slice(1);
      if (cells.length < 4) continue;
      entries.push({ date: day(cells[0].trim()), agent: cells[1].trim().toLowerCase(), action: cells[2].trim().toLowerCase(), items: splitItems(cells.slice(3).join('|')) });
      continue;
    }
    const head = /^(architect|designer|critic|implementer|consultant|reviewer) · (.+)$/i.exec(line);
    if (head) {
      current = { date: null, agent: head[1].toLowerCase(), action: head[2].trim().toLowerCase(), items: [] };
      entries.push(current);
    } else if (current && line) {
      current.items.push(...splitItems(line));
    }
  }
  return entries;
}

// Entries in log order, from the file table or the "<agent> · <entry kind>" entries of a tracker.
export function parseLog(text: string): LogEntry[] {
  return parseDated(text).map(({ agent, action, items }) => ({ agent, action, items }));
}

// The days a log gives its task (125): the first and last dated row, and the day it was accepted (else the last one).
export function logDates(text: string): SehTaskDates {
  const dated = parseDated(text).filter((e) => e.date !== null);
  const modified = dated.at(-1)?.date ?? null;
  const accepted = dated.filter((e) => e.agent === 'reviewer' && e.items.some((i) => /^review:\s*accepted\b/i.test(i)));
  return { created: dated[0]?.date ?? null, modified, finished: accepted.at(-1)?.date ?? modified };
}

// An item that starts with one of these is not part of the change before it.
const NEXT_ITEM = /^(C\d|spec change:|ux change:|open:|design:|target:|repro:|Q\d|D\d|review:|phases:|❌)/;
const CHANGE: Record<string, RegExp | undefined> = { architect: /^spec change:/i, designer: /^ux change:/i };

const isReport = (e: LogEntry): boolean => e.agent === 'reviewer' && e.items.some((i) => /^review:\s*(accepted|rejected)\b/i.test(i));
const isCloseOut = (e: LogEntry): boolean => e.agent === 'implementer' && e.action === 'implemented';

// The texts of the open changes, in log order, without the prefix; empty when no change is open.
// With `onlyAfterBuild`, a log that holds no close-out or review report yet has no open change: nothing was built (130).
export function openChanges(text: string, onlyAfterBuild = false): string[] {
  const entries = parseLog(text);
  const closed = entries.reduce((last, e, i) => (isCloseOut(e) || isReport(e) ? i : last), -1);
  if (onlyAfterBuild && closed < 0) return [];
  const changes: string[] = [];
  for (const { agent, items } of entries.slice(closed + 1)) {
    const prefix = Object.prototype.hasOwnProperty.call(CHANGE, agent) ? CHANGE[agent] : undefined;
    if (prefix === undefined) continue;
    items.forEach((item, at) => {
      if (!prefix.test(item)) return;
      const lines = [item.replace(prefix, '').trim()];
      for (const more of items.slice(at + 1)) {
        if (NEXT_ITEM.test(more)) break;
        lines.push(more);
      }
      changes.push(lines.filter(Boolean).join('\n').replace(/\\\|/g, '|'));
    });
  }
  return changes;
}
