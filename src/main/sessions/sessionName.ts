// Automatic session names from the first prompt (021). Pure functions: no store, no harness, no model.

export const AUTO_NAME_MAX_LENGTH = 40;
// A name built from a seh task (100): most of them would be cut at 40.
export const TASK_NAME_MAX_LENGTH = 80;
const ELLIPSIS = '…';

// Tag attributes: quoted values may hold `>`. A closing tag may carry them too (`</name id="x">`, 073).
const TAG_ATTRS = String.raw`(?:\s(?:[^>"']|"[^"]*"|'[^']*')*)?`;
const TAG_NAME = String.raw`[A-Za-z][\w.:-]*`;
const ANY_TAG = new RegExp(String.raw`<\/?${TAG_NAME}${TAG_ATTRS}\/?>`, 'g');

type TagBlock = { start: number; end: number; inner: string };
type Span = { index: number; end: number };

const NAMED_TAG = new RegExp(String.raw`<(\/?)(${TAG_NAME})${TAG_ATTRS}\/?>`, 'g');
const REST_OF_LINE = /[^\S\r\n]*(?:\r\n|\r|\n|$)/y;

// Only whitespace between the start of the line and the index.
function startsLine(text: string, index: number): boolean {
  for (let i = index - 1; i >= 0; i -= 1) {
    const char = text.charAt(i);
    if (char === '\n' || char === '\r') return true;
    if (!/\s/.test(char)) return false;
  }
  return true;
}

// The tag blocks of a text, outermost first (073): an opening tag that starts a line (after whitespace) and the closing tag
// that pairs with it (same-name nesting counted) when that closing tag ends a line (before whitespace). An opening tag
// without such a closing tag starts no block. One pass over the tags, so the cost stays linear.
function findBlocks(text: string): TagBlock[] {
  const stacks = new Map<string, Span[]>();
  const closeOf = new Map<number, Span>();
  const opens: Span[] = [];
  NAMED_TAG.lastIndex = 0;
  let tag: RegExpExecArray | null;
  while ((tag = NAMED_TAG.exec(text)) !== null) {
    const name = tag[2] ?? '';
    const span: Span = { index: tag.index, end: tag.index + tag[0].length };
    if (tag[1] === '/') {
      const open = stacks.get(name)?.pop();
      if (open !== undefined) closeOf.set(open.index, span);
    } else if (!tag[0].endsWith('/>')) {
      opens.push(span);
      const stack = stacks.get(name);
      if (stack === undefined) stacks.set(name, [span]);
      else stack.push(span);
    }
  }
  const blocks: TagBlock[] = [];
  let blockEnd = 0;
  for (const open of opens) {
    const close = closeOf.get(open.index);
    if (close === undefined || open.index < blockEnd || !startsLine(text, open.index)) continue;
    REST_OF_LINE.lastIndex = close.end;
    if (!REST_OF_LINE.test(text)) continue;
    blocks.push({ start: open.index, end: close.end, inner: text.slice(open.end, close.index) });
    blockEnd = close.end;
  }
  return blocks;
}

// A line with no words: only tags, or tags and an unterminated tag fragment (`<name attr="x"`) (073).
function isMarkupOnly(line: string): boolean {
  const rest = line.replace(ANY_TAG, '').trim();
  return rest === '' || /^<\/?[A-Za-z][\w.:-]*(?:\s[^>]*)?$/.test(rest);
}

const LINE_END = /\r\n|\r|\n/;

function cleanLine(raw: string): string {
  return raw
    .replace(/[\t\v\f]/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// The first line of the text that has words: control characters removed, whitespace collapsed; empty lines and lines made
// only of tag markup are skipped (073).
function firstTextLine(text: string): string | null {
  for (const raw of text.split(LINE_END)) {
    const line = cleanLine(raw);
    if (line !== '' && !isMarkupOnly(line)) return line;
  }
  return null;
}

// The line a name comes from (073): the first text line outside every tag block (the user's own words); only when there is
// none, the first text line inside the first block, by the same rule.
function nameLine(text: string): string | null {
  const blocks = findBlocks(text);
  let outside = '';
  let at = 0;
  for (const block of blocks) {
    outside += `${text.slice(at, block.start)}\n`;
    at = block.end;
  }
  outside += text.slice(at);
  const line = firstTextLine(outside);
  if (line !== null || blocks[0] === undefined) return line;
  return nameLine(blocks[0].inner);
}

// The prompt's first line as it was typed, found by the same rule as the name's line (100): its inner whitespace is kept,
// so a path in it stays exact.
export function firstPromptLine(prompt: string): string | null {
  const line = nameLine(prompt);
  if (line === null) return null;
  return prompt.split(LINE_END).find((raw) => cleanLine(raw) === line)?.trim() ?? line;
}

// One line of at most `max` characters (code points), cut at the last word boundary (hard cut when there is none), with
// '…' when shortened.
export function cutName(text: string, max: number): string {
  const line = cleanLine(text);
  const chars = Array.from(line);
  if (chars.length <= max) return line;
  const head = chars.slice(0, max);
  // The head ends on a word boundary when the next character is a space.
  let keep = head.length;
  if (chars[max] !== ' ') {
    const boundary = head.lastIndexOf(' ');
    if (boundary > 0) keep = boundary;
  }
  return `${head.slice(0, keep).join('').trimEnd()}${ELLIPSIS}`;
}

// The name for a session from its first prompt (021): the first non-empty line, whitespace collapsed, control characters
// removed, at most 40 characters (code points) cut at the last word boundary (hard cut when there is none), with '…' when
// shortened. The line comes from outside tag blocks first, never from tag markup (038 R1, 073). A line that is a harness slash command (`/`)
// or a 016 wake message (`[sehd]`) does not name the session. Null when the prompt has no text or does not qualify.
export function deriveAutoName(prompt: string): string | null {
  const line = nameLine(prompt);
  if (line === null || line.startsWith('/') || line.startsWith('[sehd]')) return null;
  return cutName(line, AUTO_NAME_MAX_LENGTH);
}

// The prompt text of a turn-start hook payload (Claude Code UserPromptSubmit, Cursor beforeSubmitPrompt: `prompt`).
// Null when the payload has no prompt text.
export function promptFromPayload(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null || !('prompt' in payload)) return null;
  return typeof payload.prompt === 'string' ? payload.prompt : null;
}
