// Automatic session names from the first prompt (021). Pure functions: no store, no harness, no model.

export const AUTO_NAME_MAX_LENGTH = 40;
const ELLIPSIS = '…';

// The first non-empty line of the prompt, with control characters removed and whitespace collapsed. Stops at that line.
function firstLine(prompt: string): string | null {
  for (const raw of prompt.split(/\r\n|\r|\n/)) {
    const line = raw
      .replace(/[\t\v\f]/g, ' ')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (line !== '') return line;
  }
  return null;
}

// A whole prompt wrapped in one tag: `<name attr…>` at the start and its matching `</name>` at the end (038 R1). Quoted
// attribute values may hold `>`.
const WRAPPER_TAG = /^\s*<([A-Za-z][\w.:-]*)(\s(?:[^>"']|"[^"]*"|'[^']*')*)?>([\s\S]*)<\/\1\s*>\s*$/;

// The prompt with its wrapper tags removed, one or more nested (038 R1). Tags inside the text stay, and so does a prompt
// whose first tag closes before its end (`<b>x</b> and <b>y</b>`).
function unwrapTags(prompt: string): string {
  let text = prompt;
  while (true) {
    const match = WRAPPER_TAG.exec(text);
    const inner = match?.[3];
    if (match === null || inner === undefined || inner.includes(`</${match[1]}`)) return text;
    text = inner;
  }
}

// The name for a session from its first prompt (021): the first non-empty line, whitespace collapsed, control characters
// removed, at most 40 characters (code points) cut at the last word boundary (hard cut when there is none), with '…' when
// shortened. Wrapper tags around the whole prompt are removed first (038 R1). A line that is a harness slash command (`/`)
// or a 016 wake message (`[sehd]`) does not name the session. Null when the prompt has no text or does not qualify.
export function deriveAutoName(prompt: string): string | null {
  const line = firstLine(unwrapTags(prompt));
  if (line === null || line.startsWith('/') || line.startsWith('[sehd]')) return null;
  const chars = Array.from(line);
  if (chars.length <= AUTO_NAME_MAX_LENGTH) return line;
  const head = chars.slice(0, AUTO_NAME_MAX_LENGTH);
  // The first 40 characters end on a word boundary when the next character is a space.
  let keep = head.length;
  if (chars[AUTO_NAME_MAX_LENGTH] !== ' ') {
    const boundary = head.lastIndexOf(' ');
    if (boundary > 0) keep = boundary;
  }
  return `${head.slice(0, keep).join('').trimEnd()}${ELLIPSIS}`;
}

// The prompt text of a turn-start hook payload (Claude Code UserPromptSubmit, Cursor beforeSubmitPrompt: `prompt`).
// Null when the payload has no prompt text.
export function promptFromPayload(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null || !('prompt' in payload)) return null;
  return typeof payload.prompt === 'string' ? payload.prompt : null;
}
