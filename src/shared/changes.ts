// The Changes pane (050): git changed files of a session's repository, their diffs and the commit / push actions.
// Shared by the main process (git), the renderer (panel) and the tests. Pure functions only.

// Badge letter of a changed path. U = untracked, C = conflicted (unmerged).
export type ChangeLetter = 'M' | 'A' | 'D' | 'R' | 'U' | 'C';

export interface ChangeEntryDto {
  // Repository-relative path (the new path for a rename).
  path: string;
  // The old path of a rename; null otherwise.
  origPath: string | null;
  letter: ChangeLetter;
  untracked: boolean;
  conflicted: boolean;
  // Line counts against HEAD. null for a binary file or when the count is not known.
  added: number | null;
  removed: number | null;
}

export type ChangesStateDto = 'ok' | 'no-repo' | 'no-git' | 'error';
export type GitOperationDto = 'merge' | 'rebase' | null;

export interface ChangesSnapshotDto {
  state: ChangesStateDto;
  // The git error text for the error state; null otherwise.
  message: string | null;
  // The current branch name; null when HEAD is detached or there is no repository.
  branch: string | null;
  // Upstream branch name (e.g. origin/main); null when the branch has none.
  upstream: string | null;
  hasRemote: boolean;
  operation: GitOperationDto;
  // Absolute git top-level of the session's repository (054): the base of every entry's path. null when there is none.
  top: string | null;
  entries: ChangeEntryDto[];
}

// The absolute path of a changed entry: its repository-relative path under the absolute top-level (054).
export function changePathAbsolute(top: string, relPath: string): string {
  return `${top.replace(/\/+$/, '')}/${relPath}`;
}

export type DiffLineType = 'add' | 'remove' | 'context' | 'hunk' | 'meta';
export interface DiffLineDto {
  type: DiffLineType;
  // Line text without the leading marker (+, -, space).
  text: string;
  // Line number in the old and new file (from the @@ headers, 058). null where the side has no line (add: old; remove: new; hunk/meta: both).
  oldLine: number | null;
  newLine: number | null;
}

export type ChangeDiffDto =
  | { kind: 'text'; lines: DiffLineDto[]; added: number; removed: number }
  | { kind: 'binary' }
  | { kind: 'large'; size: number | null; limit: number };

export type ChangeActionCode =
  | 'empty-message'
  | 'no-repo'
  | 'operation'
  | 'conflicts'
  | 'no-upstream'
  | 'no-remote'
  | 'git';

export type ChangeActionResultDto = { ok: true } | { ok: false; code: ChangeActionCode; message: string };

// Diffs above this many bytes are not sent: a placeholder with the size is shown (050 cost guard).
export const DIFF_BYTE_LIMIT = 512 * 1024;
// Expand all opens at most this many items (050 cost guard).
export const EXPAND_ALL_CAP = 20;

const LETTER_BY_CODE: Readonly<Record<string, ChangeLetter>> = { M: 'M', T: 'M', A: 'A', D: 'D', R: 'R', C: 'R' };

// The badge letter for the two-character porcelain status XY (X index, Y worktree). Unmerged pairs are conflicts.
export function letterForCodes(x: string, y: string): ChangeLetter {
  if (x === 'U' || y === 'U' || (x === 'A' && y === 'A') || (x === 'D' && y === 'D')) return 'C';
  const primary = y !== '.' ? y : x;
  return LETTER_BY_CODE[primary] ?? 'M';
}

export function sortEntries(entries: readonly ChangeEntryDto[]): ChangeEntryDto[] {
  return [...entries].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

// Expand all: the first EXPAND_ALL_CAP paths of the sorted list, and whether the list was cut.
export function expandAllPaths(entries: readonly ChangeEntryDto[]): { paths: string[]; capped: boolean } {
  const sorted = sortEntries(entries).map((e) => e.path);
  return { paths: sorted.slice(0, EXPAND_ALL_CAP), capped: sorted.length > EXPAND_ALL_CAP };
}

export type ActionReason = 'running' | 'no-repo' | 'operation' | 'conflicts' | 'no-changes' | 'empty-message' | 'no-upstream' | 'no-remote';
export interface ActionState {
  enabled: boolean;
  reason: ActionReason | null;
}

const ENABLED: ActionState = { enabled: true, reason: null };
const disabled = (reason: ActionReason): ActionState => ({ enabled: false, reason });

// The first reason that applies wins, so the one shown is the most basic one.
function firstReason(checks: ReadonlyArray<[boolean, ActionReason]>): ActionState {
  for (const [failed, reason] of checks) if (failed) return disabled(reason);
  return ENABLED;
}

function repoChecks(snapshot: ChangesSnapshotDto, running: boolean): Array<[boolean, ActionReason]> {
  return [
    [running, 'running'],
    [snapshot.state !== 'ok', 'no-repo'],
    [snapshot.operation !== null, 'operation'],
    [snapshot.entries.some((e) => e.conflicted), 'conflicts'],
  ];
}

// Commit button: enabled when there is something to commit. The message is asked for in the commit form.
export function commitReadyState(snapshot: ChangesSnapshotDto, running: boolean): ActionState {
  return firstReason([...repoChecks(snapshot, running), [snapshot.entries.length === 0, 'no-changes']]);
}

// Commit in the form: the button's checks and a non-empty message.
export function commitState(snapshot: ChangesSnapshotDto, message: string, running: boolean): ActionState {
  const ready = commitReadyState(snapshot, running);
  if (!ready.enabled) return ready;
  return firstReason([[message.trim() === '', 'empty-message']]);
}

export function pushState(snapshot: ChangesSnapshotDto, running: boolean): ActionState {
  return firstReason([
    ...repoChecks(snapshot, running),
    [snapshot.entries.length === 0, 'no-changes'],
    [snapshot.upstream === null, 'no-upstream'],
    [!snapshot.hasRemote, 'no-remote'],
  ]);
}

// Commit+Push button: the commit's readiness and a push that can succeed. The message is asked for in the form.
export function commitPushReadyState(snapshot: ChangesSnapshotDto, running: boolean): ActionState {
  const ready = commitReadyState(snapshot, running);
  if (!ready.enabled) return ready;
  return firstReason([[snapshot.upstream === null, 'no-upstream'], [!snapshot.hasRemote, 'no-remote']]);
}

// Commit+Push in the form: the button's checks and a non-empty message.
export function commitPushState(snapshot: ChangesSnapshotDto, message: string, running: boolean): ActionState {
  const ready = commitPushReadyState(snapshot, running);
  if (!ready.enabled) return ready;
  return firstReason([[message.trim() === '', 'empty-message']]);
}

export const EMPTY_SNAPSHOT: ChangesSnapshotDto = {
  state: 'ok',
  message: null,
  branch: null,
  upstream: null,
  hasRemote: false,
  operation: null,
  top: null,
  entries: [],
};

// One diff line from one line of `git diff` output. `inHunk` says whether the header block of the file has ended.
// Line numbers are not known here: parseUnifiedDiff fills them from the @@ headers.
export function classifyDiffLine(line: string, inHunk: boolean): DiffLineDto | null {
  if (line.startsWith('@@')) return { type: 'hunk', text: line, oldLine: null, newLine: null };
  if (!inHunk) {
    // File headers before the first hunk (diff --git, index, ---, +++): not shown.
    return null;
  }
  const marker = line.charAt(0);
  const text = line.slice(1);
  if (marker === '+') return { type: 'add', text, oldLine: null, newLine: null };
  if (marker === '-') return { type: 'remove', text, oldLine: null, newLine: null };
  if (marker === ' ') return { type: 'context', text, oldLine: null, newLine: null };
  if (marker === '\\') return { type: 'meta', text: line, oldLine: null, newLine: null };
  return null;
}

// The old and new start line of a hunk header `@@ -a[,b] +c[,d] @@`; null when the line is not a hunk header.
export function parseHunkHeader(line: string): { oldStart: number; newStart: number } | null {
  const match = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
  if (match === null) return null;
  return { oldStart: Number(match[1]), newStart: Number(match[2]) };
}

// Parses unified diff output into displayed lines and counts. Lines of the file headers are dropped.
// Each line gets its old and new line numbers from the hunk headers (058).
export function parseUnifiedDiff(output: string): { lines: DiffLineDto[]; added: number; removed: number } {
  const lines: DiffLineDto[] = [];
  let inHunk = false;
  let added = 0;
  let removed = 0;
  let oldNext = 0;
  let newNext = 0;
  for (const raw of output.split('\n')) {
    if (raw.startsWith('@@')) inHunk = true;
    const parsed = classifyDiffLine(raw, inHunk);
    if (parsed === null) continue;
    if (parsed.type === 'hunk') {
      const header = parseHunkHeader(raw);
      if (header !== null) {
        oldNext = header.oldStart;
        newNext = header.newStart;
      }
    } else if (parsed.type === 'add') {
      added += 1;
      parsed.newLine = newNext;
      newNext += 1;
    } else if (parsed.type === 'remove') {
      removed += 1;
      parsed.oldLine = oldNext;
      oldNext += 1;
    } else if (parsed.type === 'context') {
      parsed.oldLine = oldNext;
      parsed.newLine = newNext;
      oldNext += 1;
      newNext += 1;
    }
    lines.push(parsed);
  }
  return { lines, added, removed };
}
