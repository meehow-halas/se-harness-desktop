// Shared ANSI SGR parser (006 thumbnails; 014 reuses it for stored scrollback). Input is the text of
// `capture-pane -e -p`: lines with SGR sequences. Output is plain data: lines of styled spans, no DOM.
// Only SGR (`ESC [ ... m`, `;` and `:` sub-parameter forms) is interpreted. Other CSI sequences, and private-marker
// ones (`ESC [ ? ... m`), are dropped, so no cursor movement reaches the view. OSC sequences (capture-pane -e emits OSC 8
// for hyperlinks) are dropped, keeping the text between them. Other non-CSI escapes (charset) are not supported: only
// their ESC is removed, as for a lone ESC.

export interface AnsiStyle {
  fg: string | null;
  bg: string | null;
  bold: boolean;
  dim: boolean;
  italic: boolean;
  underline: boolean;
  inverse: boolean;
}

export interface AnsiSpan extends AnsiStyle {
  text: string;
}

export type AnsiLine = AnsiSpan[];

const DEFAULT_STYLE: AnsiStyle = { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false };

// Standard 16-colour names. The renderer maps them to theme tokens; the parser keeps the name.
const BASIC_NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'] as const;

function color256(raw: number): string {
  const n = clamp255(raw);
  if (n < 8) return BASIC_NAMES[n];
  if (n < 16) return `bright-${BASIC_NAMES[n - 8]}`;
  if (n < 232) {
    const i = n - 16;
    const r = Math.floor(i / 36);
    const g = Math.floor((i % 36) / 6);
    const b = i % 6;
    const level = (v: number): number => (v === 0 ? 0 : 55 + v * 40);
    return rgb(level(r), level(g), level(b));
  }
  const v = 8 + (n - 232) * 10;
  return rgb(v, v, v);
}

// Operands outside 0–255 are clamped, so a malformed sequence still yields a valid colour.
function clamp255(v: number): number {
  return Math.min(255, Math.max(0, Number.isFinite(v) ? Math.trunc(v) : 0));
}

function rgb(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => clamp255(v).toString(16).padStart(2, '0')).join('')}`;
}

// Applies one SGR parameter list (already split on ';') to the style. Extended colours consume their operands.
function applySgr(style: AnsiStyle, params: number[]): AnsiStyle {
  let s = style;
  if (params.length === 0) return DEFAULT_STYLE;
  for (let i = 0; i < params.length; i++) {
    const p = params[i];
    if (p === 0) s = DEFAULT_STYLE;
    else if (p === 1) s = { ...s, bold: true };
    else if (p === 2) s = { ...s, dim: true };
    else if (p === 3) s = { ...s, italic: true };
    else if (p === 4) s = { ...s, underline: true };
    else if (p === 7) s = { ...s, inverse: true };
    else if (p === 22) s = { ...s, bold: false, dim: false };
    else if (p === 23) s = { ...s, italic: false };
    else if (p === 24) s = { ...s, underline: false };
    else if (p === 27) s = { ...s, inverse: false };
    else if (p >= 30 && p <= 37) s = { ...s, fg: BASIC_NAMES[p - 30] };
    else if (p === 39) s = { ...s, fg: null };
    else if (p >= 40 && p <= 47) s = { ...s, bg: BASIC_NAMES[p - 40] };
    else if (p === 49) s = { ...s, bg: null };
    else if (p >= 90 && p <= 97) s = { ...s, fg: `bright-${BASIC_NAMES[p - 90]}` };
    else if (p >= 100 && p <= 107) s = { ...s, bg: `bright-${BASIC_NAMES[p - 100]}` };
    else if (p === 38 || p === 48) {
      const key = p === 38 ? 'fg' : 'bg';
      const mode = params[i + 1];
      if (mode === 5 && i + 2 < params.length) {
        s = { ...s, [key]: color256(params[i + 2]) };
        i += 2;
      } else if (mode === 2 && i + 4 < params.length) {
        s = { ...s, [key]: rgb(params[i + 2], params[i + 3], params[i + 4]) };
        i += 4;
      } else {
        break;
      }
    }
  }
  return s;
}

// Splits SGR parameters. Colon sub-parameters of an extended colour (`38:5:n`, `38:2:[cs]:r:g:b`) are flattened to the
// semicolon form, so applySgr reads one operand list either way.
function sgrParams(body: string): number[] {
  if (body === '') return [];
  const out: number[] = [];
  for (const segment of body.split(';')) {
    const parts = segment.split(':').map((x) => (x === '' ? 0 : Number(x)));
    const lead = parts[0];
    if ((lead === 38 || lead === 48) && parts.length > 1) {
      if (parts[1] === 5) out.push(lead, 5, parts[2] ?? 0);
      else if (parts[1] === 2) out.push(lead, 2, ...parts.slice(-3));
      else out.push(lead);
    } else {
      // Other colon sub-parameters (underline style `4:3`, underline colour `58:…`) are not used: keep the lead only.
      out.push(lead);
    }
  }
  return out.map((n) => (Number.isFinite(n) ? n : 0));
}

function sameStyle(a: AnsiStyle, b: AnsiStyle): boolean {
  return a.fg === b.fg && a.bg === b.bg && a.bold === b.bold && a.dim === b.dim && a.italic === b.italic && a.underline === b.underline && a.inverse === b.inverse;
}

// Parses one line. OSC sequences and any CSI sequence that is not SGR are removed; a lone ESC is removed.
export function parseAnsiLine(line: string): AnsiLine {
  const spans: AnsiSpan[] = [];
  let style: AnsiStyle = DEFAULT_STYLE;
  let buffer = '';
  const flush = (): void => {
    if (buffer === '') return;
    const last = spans[spans.length - 1];
    if (last && sameStyle(last, style)) last.text += buffer;
    else spans.push({ ...style, text: buffer });
    buffer = '';
  };
  // ESC [ params (0x30–0x3F)* intermediates (0x20–0x2F)* final (0x40–0x7E)
  const csi = /\x1b\[([0-9;:?<=>]*)([ -/]*)([@-~])/y;
  // ESC ] body, ended by BEL or ESC \. An unterminated one ends before the next ESC, or at the end of the line.
  const osc = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?/y;
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '\x1b') {
      csi.lastIndex = i;
      const m = csi.exec(line);
      if (m) {
        // Private-marker SGR (`ESC[?…m`) is not an SGR colour sequence: ignored, not read as a reset.
        if (m[3] === 'm' && m[2] === '' && !/^[?<=>]/.test(m[1])) {
          flush();
          style = applySgr(style, sgrParams(m[1]));
        }
        i = csi.lastIndex;
        continue;
      }
      osc.lastIndex = i;
      if (osc.test(line)) {
        i = osc.lastIndex;
        continue;
      }
      i += 1;
      continue;
    }
    buffer += ch;
    i += 1;
  }
  flush();
  return spans;
}

// Parses a whole capture. Line endings are split on \n; a trailing \r is dropped.
export function parseAnsi(text: string): AnsiLine[] {
  return text.split('\n').map((line) => parseAnsiLine(line.endsWith('\r') ? line.slice(0, -1) : line));
}

// The last `count` lines of a capture (the thumbnail shows the bottom of the screen, D3). Trailing empty lines are
// dropped first, so a screen with a blank tail still shows its content.
export function lastLines(lines: AnsiLine[], count: number): AnsiLine[] {
  let end = lines.length;
  while (end > 0 && lines[end - 1].every((span) => span.text.trim() === '')) end -= 1;
  return lines.slice(Math.max(0, end - count), end);
}

export function plainText(lines: AnsiLine[]): string {
  return lines.map((line) => line.map((span) => span.text).join('')).join('\n');
}
