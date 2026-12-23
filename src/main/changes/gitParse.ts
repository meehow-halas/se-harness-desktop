import { letterForCodes, type ChangeEntryDto, type ChangeLetter } from '../../shared/changes';

// Pure parsers of git output for the Changes pane (050). Inputs are `-z` outputs: NUL-terminated records, paths raw.

export interface ParsedStatus {
  branch: string | null;
  upstream: string | null;
  // Commits the upstream lacks; null without an upstream, or when its ref is gone.
  ahead: number | null;
  entries: ChangeEntryDto[];
}

// Splits off the first `count` space-separated fields; the rest of the record (the path, may contain spaces) is returned.
function splitFields(record: string, count: number): { fields: string[]; rest: string } | null {
  const fields: string[] = [];
  let start = 0;
  for (let i = 0; i < count; i += 1) {
    const space = record.indexOf(' ', start);
    if (space < 0) return null;
    fields.push(record.slice(start, space));
    start = space + 1;
  }
  return { fields, rest: record.slice(start) };
}

// `git status --porcelain=v2 -z --branch --untracked-files=all`. A rename record is followed by its old path as a
// separate NUL record.
export function parseStatusV2(output: string): ParsedStatus {
  const records = output.split('\0');
  const result: ParsedStatus = { branch: null, upstream: null, ahead: null, entries: [] };
  let detached = false;
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    if (record === '') continue;
    if (record.startsWith('# ')) {
      if (record.startsWith('# branch.head ')) {
        const head = record.slice('# branch.head '.length);
        detached = head === '(detached)';
        result.branch = detached ? null : head;
      } else if (record.startsWith('# branch.upstream ')) {
        result.upstream = record.slice('# branch.upstream '.length);
      } else if (record.startsWith('# branch.ab ')) {
        const ahead = /^# branch\.ab \+(\d+) /.exec(record);
        if (ahead !== null) result.ahead = Number(ahead[1]);
      }
      continue;
    }
    const kind = record.charAt(0);
    if (kind === '1') {
      const split = splitFields(record, 8);
      if (split === null) continue;
      const xy = split.fields[1];
      result.entries.push(entry(split.rest, null, xy.charAt(0), xy.charAt(1), false));
    } else if (kind === '2') {
      const split = splitFields(record, 9);
      if (split === null) continue;
      const xy = split.fields[1];
      const origPath = records[i + 1] ?? null;
      i += 1;
      result.entries.push(entry(split.rest, origPath, xy.charAt(0), xy.charAt(1), false));
    } else if (kind === 'u') {
      const split = splitFields(record, 10);
      if (split === null) continue;
      const xy = split.fields[1];
      result.entries.push(entry(split.rest, null, xy.charAt(0), xy.charAt(1), false));
    } else if (kind === '?') {
      if (record.length < 3) continue;
      result.entries.push(entry(record.slice(2), null, '?', '?', true));
    }
    // '!' (ignored) records are never requested; any other record is not a change.
  }
  if (detached) result.branch = null;
  return result;
}

function entry(path: string, origPath: string | null, x: string, y: string, untracked: boolean): ChangeEntryDto {
  const conflicted = !untracked && letterForCodes(x, y) === 'C';
  const letter = untracked ? 'U' : letterForCodes(x, y);
  return { path, origPath, letter, untracked, conflicted, added: null, removed: null };
}

const NAME_STATUS_LETTERS: Readonly<Record<string, ChangeLetter>> = { M: 'M', T: 'M', A: 'A', D: 'D', R: 'R', C: 'A', U: 'C' };

// `git diff --name-status -z`: `X\0path\0`; a rename or copy is `R100\0old\0new\0`. Each path is listed once: git lists
// an unmerged path as U and again as M.
export function parseNameStatusZ(output: string): ChangeEntryDto[] {
  const byPath = new Map<string, ChangeEntryDto>();
  const records = output.split('\0');
  for (let i = 0; i + 1 < records.length; ) {
    const code = records[i].charAt(0);
    const pair = code === 'R' || code === 'C';
    const path = records[i + (pair ? 2 : 1)] ?? '';
    const origPath = code === 'R' ? records[i + 1] : null;
    i += pair ? 3 : 2;
    const letter = NAME_STATUS_LETTERS[code];
    if (letter === undefined || path === '') continue;
    if (byPath.get(path)?.conflicted) continue;
    byPath.set(path, { path, origPath, letter, untracked: false, conflicted: letter === 'C', added: null, removed: null });
  }
  return [...byPath.values()];
}

export interface LineCount {
  added: number | null;
  removed: number | null;
}

// `git diff --numstat -z`: `added\tremoved\tpath\0`; a rename is `added\tremoved\t\0old\0new\0`. Binary files count as null.
export function parseNumstatZ(output: string): Map<string, LineCount> {
  const counts = new Map<string, LineCount>();
  const records = output.split('\0');
  for (let i = 0; i < records.length; i += 1) {
    const record = records[i];
    if (record === '') continue;
    const tab1 = record.indexOf('\t');
    const tab2 = record.indexOf('\t', tab1 + 1);
    if (tab1 < 0 || tab2 < 0) continue;
    const added = record.slice(0, tab1);
    const removed = record.slice(tab1 + 1, tab2);
    let path = record.slice(tab2 + 1);
    if (path === '') {
      // Rename: the old path, then the new path, each in its own record.
      path = records[i + 2] ?? '';
      i += 2;
    }
    if (path === '') continue;
    counts.set(path, {
      added: added === '-' ? null : Number(added),
      removed: removed === '-' ? null : Number(removed),
    });
  }
  return counts;
}
