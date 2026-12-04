// Project `.cursor/hooks.json` for Cursor status tracking (010). Pure functions: no file I/O. The caller reads the file,
// shows the plan (diff preview, consent) and writes the returned text. Only the app's own entries are added or removed.
// Every other byte of the file stays as it was: adds insert text, removals rebuild only the `hooks` object.

// The Cursor hook events the app listens to (010, brainstorming/poc/risk-tests/cursor-env-hooks/hooks.json).
export const CURSOR_HOOK_EVENTS = [
  'sessionStart',
  'beforeSubmitPrompt',
  'preToolUse',
  'beforeShellExecution',
  'afterShellExecution',
  'stop',
  'sessionEnd',
] as const;

export type CursorHookEvent = (typeof CURSOR_HOOK_EVENTS)[number];

// The hook harness name the status endpoint receives for Cursor (008 contract `sehd-hook <harness> <event>`).
export const CURSOR_HOOK_HARNESS = 'cursor';

// The app entry for one event. It runs only when the app's environment sets SEHD_HOOK, so a Cursor started outside the
// app sends nothing.
export function cursorHookCommand(event: CursorHookEvent): string {
  return `sh -c '[ -n "$SEHD_HOOK" ] && exec "$SEHD_HOOK" ${CURSOR_HOOK_HARNESS} ${event} || echo {}'`;
}

const APP_COMMAND_PATTERN = new RegExp(
  `^sh -c '\\[ -n "\\$SEHD_HOOK" \\] && exec "\\$SEHD_HOOK" ${CURSOR_HOOK_HARNESS} ([A-Za-z]+) \\|\\| echo \\{\\}'$`,
);

export class CursorHooksFileError extends Error {
  constructor(
    readonly reason: 'invalid-json' | 'unexpected-shape',
    message: string,
    readonly line: number | null,
  ) {
    super(message);
  }
}

export interface DiffLine {
  // '+' added, '-' removed, ' ' context (merges show at most 2 context lines around each change).
  mark: '+' | '-' | ' ';
  // The real file text of the line.
  text: string;
}

export interface CursorHooksPlan {
  // 'create': no file. 'merge': file exists and changes. 'unchanged': all app entries already present.
  kind: 'create' | 'merge' | 'unchanged';
  // The complete new file text (not written here).
  text: string;
  // Events that got an app entry (add) or lost one (remove) in this plan.
  changedEvents: CursorHookEvent[];
  diff: DiffLine[];
  // The diff is capped at 200 lines (010 D3); `totalLines` is the uncapped count.
  truncated: boolean;
  totalLines: number;
}

export const DIFF_LINE_CAP = 200;

// Plans the file that adds the app's entries. `existingText` is the current file's text, or null when there is none.
// Throws CursorHooksFileError when the existing file cannot be merged (invalid JSON, or an unexpected shape).
export function planCursorHooksAdd(existingText: string | null): CursorHooksPlan {
  if (existingText === null) {
    const root = { version: 1, hooks: Object.fromEntries(CURSOR_HOOK_EVENTS.map((e) => [e, [appEntry(e)]])) };
    const text = `${JSON.stringify(root, null, 2)}\n`;
    return finishPlan('create', text, [...CURSOR_HOOK_EVENTS], lineDiff('', text));
  }
  const root = parseRoot(existingText);
  const hooks = ensureHooksObject(root);
  const doc = Locator.parse(existingText) as ObjectNode;
  const unit = indentUnit(existingText);
  const edits: Edit[] = [];
  const addedEvents: CursorHookEvent[] = [];
  const missing: Array<[string, unknown]> = [];
  const hooksMember = doc.members.find((m) => m.key === 'hooks');
  const hooksNode = hooksMember ? (hooksMember.value as ObjectNode) : null;

  for (const event of CURSOR_HOOK_EVENTS) {
    const list = hooks[event] === undefined ? [] : hooks[event];
    if (!Array.isArray(list)) throw shapeError(`The "${event}" entry has an unexpected shape.`);
    if (list.some((entry) => isAppEntry(entry, event))) continue;
    addedEvents.push(event);
    const member = hooksNode?.members.find((m) => m.key === event);
    if (member === undefined) missing.push([event, [appEntry(event)]]);
    else edits.push(appendItems(existingText, member.value as ArrayNode, [appEntry(event)], unit));
  }
  if (addedEvents.length === 0) return finishPlan('unchanged', existingText, [], []);

  if (hooksNode === null) {
    const pairs: Array<[string, unknown]> = [];
    if (root.version === undefined) pairs.push(['version', 1]);
    pairs.push(['hooks', Object.fromEntries(missing)]);
    edits.push(appendMembers(existingText, doc, pairs, unit));
  } else {
    if (missing.length > 0) edits.push(appendMembers(existingText, hooksNode, missing, unit));
    if (root.version === undefined) edits.push(appendMembers(existingText, doc, [['version', 1]], unit));
  }
  const text = applyEdits(existingText, edits);
  assertJson(text);
  return finishPlan('merge', text, addedEvents, lineDiff(existingText, text));
}

// Plans the file without the app's entries (010 D11, hard delete with consent). Other entries stay byte-identical.
// Returns null when the file has no app entries (nothing to remove).
export function planCursorHooksRemove(existingText: string): CursorHooksPlan | null {
  const root = parseRoot(existingText);
  const hooks = ensureHooksObject(root);
  const doc = Locator.parse(existingText) as ObjectNode;
  const hooksMember = doc.members.find((m) => m.key === 'hooks');
  if (hooksMember === undefined) return null;
  const hooksNode = hooksMember.value as ObjectNode;
  const unit = indentUnit(existingText);
  const ind0 = lineIndent(existingText, hooksNode.start);
  const ind1 = ind0 + unit;
  const removedEvents: CursorHookEvent[] = [];
  const keptMembers: string[] = [];

  for (const member of hooksNode.members) {
    const event = member.key;
    if (!(CURSOR_HOOK_EVENTS as readonly string[]).includes(event)) {
      keptMembers.push(existingText.slice(member.keyStart, member.end));
      continue;
    }
    const list = hooks[event];
    if (list !== undefined && !Array.isArray(list)) throw shapeError(`The "${event}" entry has an unexpected shape.`);
    const appEvent = event as CursorHookEvent;
    if (!Array.isArray(list) || !list.some((e) => isAppEntry(e, appEvent))) {
      keptMembers.push(existingText.slice(member.keyStart, member.end));
      continue;
    }
    removedEvents.push(appEvent);
    const keptItems = (member.value as ArrayNode).items
      .filter((_, idx) => !isAppEntry(list[idx], appEvent))
      .map((item) => existingText.slice(item.start, item.end));
    if (keptItems.length === 0) continue; // the whole event member goes
    const arrInd = ind1 + unit;
    const body = keptItems.map((t) => `${arrInd}${t}`).join(',\n');
    keptMembers.push(`${JSON.stringify(event)}: [\n${body}\n${ind1}]`);
  }
  if (removedEvents.length === 0) return null;

  const hooksText = keptMembers.length === 0 ? '{}' : `{\n${keptMembers.map((m) => `${ind1}${m}`).join(',\n')}\n${ind0}}`;
  const text = applyEdits(existingText, [{ start: hooksNode.start, end: hooksNode.end, text: hooksText }]);
  assertJson(text);
  return finishPlan('merge', text, removedEvents, lineDiff(existingText, text));
}

// True when the text holds an app entry for this event (exact command as the app writes it).
export function hasAppEntry(existingText: string, event: CursorHookEvent): boolean {
  const root = parseRoot(existingText);
  const list = ensureHooksObject(root)[event];
  return Array.isArray(list) && list.some((entry) => isAppEntry(entry, event));
}

function appEntry(event: CursorHookEvent): { command: string } {
  return { command: cursorHookCommand(event) };
}

function isAppEntry(entry: unknown, event: CursorHookEvent): boolean {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return false;
  const command = (entry as Record<string, unknown>).command;
  if (typeof command !== 'string') return false;
  const match = APP_COMMAND_PATTERN.exec(command);
  // An app entry is the app's exact command for this event; any other command (even one that looks similar) is not ours.
  return match !== null && match[1] === event && command === cursorHookCommand(event);
}

function parseRoot(text: string): Record<string, unknown> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    const line = errorLine(text, err as Error);
    throw new CursorHooksFileError('invalid-json', `It is not valid JSON${line === null ? '' : ` (line ${line})`}.`, line);
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw shapeError('The file must hold a JSON object.');
  }
  return raw as Record<string, unknown>;
}

function ensureHooksObject(root: Record<string, unknown>): Record<string, unknown> {
  if (root.hooks === undefined) return {};
  const hooks = root.hooks;
  if (typeof hooks !== 'object' || hooks === null || Array.isArray(hooks)) {
    throw shapeError('The "hooks" entry has an unexpected shape.');
  }
  return hooks as Record<string, unknown>;
}

function shapeError(message: string): CursorHooksFileError {
  return new CursorHooksFileError('unexpected-shape', message, null);
}

// Line of the JSON syntax error, from the engine's message "... at position N" (Node and V8 wording).
function errorLine(text: string, err: Error): number | null {
  const match = /position (\d+)/.exec(err.message);
  if (!match) return null;
  const position = Number(match[1]);
  return text.slice(0, position).split('\n').length;
}

function assertJson(text: string): void {
  JSON.parse(text);
}

// ---- text-preserving edits -------------------------------------------------------------------------------------------

interface Span {
  start: number;
  end: number;
}
interface LeafNode extends Span {
  kind: 'leaf';
}
interface ArrayNode extends Span {
  kind: 'array';
  items: Node[];
}
interface Member {
  key: string;
  keyStart: number;
  value: Node;
  end: number;
}
interface ObjectNode extends Span {
  kind: 'object';
  members: Member[];
}
type Node = LeafNode | ArrayNode | ObjectNode;

interface Edit extends Span {
  text: string;
}

// Locates every object, array and member in JSON text that JSON.parse already accepted.
class Locator {
  private i = 0;

  private constructor(private readonly s: string) {}

  static parse(s: string): Node {
    return new Locator(s).value();
  }

  private ws(): void {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i += 1;
  }

  private value(): Node {
    this.ws();
    const start = this.i;
    const c = this.s[this.i];
    if (c === '{') return this.object(start);
    if (c === '[') return this.array(start);
    if (c === '"') {
      this.string();
      return { kind: 'leaf', start, end: this.i };
    }
    while (this.i < this.s.length && !/[\s,\]}]/.test(this.s[this.i])) this.i += 1;
    return { kind: 'leaf', start, end: this.i };
  }

  private string(): string {
    const start = this.i;
    this.i += 1;
    while (this.i < this.s.length && this.s[this.i] !== '"') this.i += this.s[this.i] === '\\' ? 2 : 1;
    this.i += 1;
    return JSON.parse(this.s.slice(start, this.i)) as string;
  }

  private object(start: number): ObjectNode {
    this.i += 1;
    const members: Member[] = [];
    this.ws();
    if (this.s[this.i] === '}') {
      this.i += 1;
      return { kind: 'object', start, end: this.i, members };
    }
    for (;;) {
      this.ws();
      const keyStart = this.i;
      const key = this.string();
      this.ws();
      this.i += 1; // the colon
      const value = this.value();
      members.push({ key, keyStart, value, end: value.end });
      this.ws();
      if (this.s[this.i] === ',') {
        this.i += 1;
        continue;
      }
      this.i += 1; // the closing brace
      return { kind: 'object', start, end: this.i, members };
    }
  }

  private array(start: number): ArrayNode {
    this.i += 1;
    const items: Node[] = [];
    this.ws();
    if (this.s[this.i] === ']') {
      this.i += 1;
      return { kind: 'array', start, end: this.i, items };
    }
    for (;;) {
      items.push(this.value());
      this.ws();
      if (this.s[this.i] === ',') {
        this.i += 1;
        continue;
      }
      this.i += 1; // the closing bracket
      return { kind: 'array', start, end: this.i, items };
    }
  }
}

function applyEdits(text: string, edits: Edit[]): string {
  const sorted = [...edits].sort((a, b) => b.start - a.start);
  let out = text;
  for (const edit of sorted) out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  return out;
}

// The indentation of the line that holds `pos` (its leading spaces and tabs).
function lineIndent(text: string, pos: number): string {
  const lineStart = pos === 0 ? 0 : text.lastIndexOf('\n', pos - 1) + 1;
  return /^[ \t]*/.exec(text.slice(lineStart))?.[0] ?? '';
}

// The file's own indentation step: the leading whitespace of its first indented line; two spaces when none.
function indentUnit(text: string): string {
  return /\n([ \t]+)\S/.exec(text)?.[1] ?? '  ';
}

// A value as JSON text, its inner lines indented to sit under `ind`.
function render(value: unknown, ind: string, unit: string): string {
  return JSON.stringify(value, null, unit).split('\n').join(`\n${ind}`);
}

// Inserts members after the last one of `obj` (or into an empty object). Existing text stays as it is.
function appendMembers(text: string, obj: ObjectNode, pairs: Array<[string, unknown]>, unit: string): Edit {
  const last = obj.members[obj.members.length - 1];
  const memberInd = last ? lineIndent(text, last.keyStart) : lineIndent(text, obj.start) + unit;
  const body = pairs.map(([k, v]) => `${memberInd}${JSON.stringify(k)}: ${render(v, memberInd, unit)}`);
  if (last) return { start: last.end, end: last.end, text: `,\n${body.join(',\n')}` };
  const closeInd = lineIndent(text, obj.start);
  return { start: obj.start + 1, end: obj.end - 1, text: `\n${body.join(',\n')}\n${closeInd}` };
}

// Appends items after the last one of `arr` (or into an empty array). Existing text stays as it is.
function appendItems(text: string, arr: ArrayNode, items: unknown[], unit: string): Edit {
  const last = arr.items[arr.items.length - 1];
  if (last) {
    const ind = lineIndent(text, last.start);
    return { start: last.end, end: last.end, text: items.map((i) => `,\n${ind}${render(i, ind, unit)}`).join('') };
  }
  const ind = lineIndent(text, arr.start);
  const inner = ind + unit;
  return {
    start: arr.start + 1,
    end: arr.end - 1,
    text: `\n${items.map((i) => inner + render(i, inner, unit)).join(',\n')}\n${ind}`,
  };
}

// ---- diff ------------------------------------------------------------------------------------------------------------

const LCS_CELL_LIMIT = 4_000_000;

// A line diff of the real text, with two context lines around each change. Common leading and trailing lines are cut
// first, so the table only covers the lines that differ.
function lineDiff(before: string, after: string): DiffLine[] {
  const a = before === '' ? [] : before.replace(/\n$/, '').split('\n');
  const b = after.replace(/\n$/, '').split('\n');
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);
  const ops: DiffLine[] = [];
  for (let k = 0; k < prefix; k += 1) ops.push({ mark: ' ', text: a[k] });
  ops.push(...middleOps(midA, midB));
  for (let k = a.length - suffix; k < a.length; k += 1) ops.push({ mark: ' ', text: a[k] });
  const keep = ops.map((_, k) => ops.slice(Math.max(0, k - 2), k + 3).some((o) => o.mark !== ' '));
  return ops.filter((_, k) => keep[k]);
}

function middleOps(a: string[], b: string[]): DiffLine[] {
  const n = a.length;
  const m = b.length;
  if (n * m > LCS_CELL_LIMIT) {
    return [...a.map((text) => ({ mark: '-' as const, text })), ...b.map((text) => ({ mark: '+' as const, text }))];
  }
  const table: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ mark: ' ', text: a[i] });
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ mark: '-', text: a[i] });
      i += 1;
    } else {
      out.push({ mark: '+', text: b[j] });
      j += 1;
    }
  }
  while (i < n) out.push({ mark: '-', text: a[(i += 1) - 1] });
  while (j < m) out.push({ mark: '+', text: b[(j += 1) - 1] });
  return out;
}

function finishPlan(
  kind: CursorHooksPlan['kind'],
  text: string,
  changedEvents: CursorHookEvent[],
  diff: DiffLine[],
): CursorHooksPlan {
  const totalLines = diff.length;
  return {
    kind,
    text,
    changedEvents,
    diff: diff.slice(0, DIFF_LINE_CAP),
    truncated: totalLines > DIFF_LINE_CAP,
    totalLines,
  };
}
