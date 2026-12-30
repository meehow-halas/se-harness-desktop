import { chmod, lstat, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { FRONTMATTER } from '../../shared/frontMatter';
import type { SehTitleReadResult, SehTitleRefusal, SehTitleWriteResult } from '../../shared/sehTasks';
import { normalizeTitle } from '../../shared/sehTitle';
import { PREVIEW_SIZE_LIMIT_BYTES } from '../files/preview';
import { frontmatter } from './sehProject';

// The title of a spec or backlog item (128). The text is replaced in place, never by serialising the YAML, so everything
// else stays byte for byte. What is written is read back exactly by `frontmatter()`.

type Parsed =
  | { ok: false; refusal: SehTitleRefusal }
  // `block`: where the lines of the front matter start; null without front matter.
  | { ok: true; block: number | null; line: { start: number; end: number; quote: string } | null; bodyStart: number };

function parse(text: string): Parsed {
  const bom = text.startsWith('\uFEFF') ? 1 : 0;
  const opening = /^---[ \t]*\r?\n/.exec(text.slice(bom));
  if (opening === null) return { ok: true, block: null, line: null, bodyStart: bom };
  const block = bom + opening[0].length;
  const empty = /^---[ \t]*(?:\r?\n|$)/.exec(text.slice(block));
  if (empty !== null) return { ok: true, block, line: null, bodyStart: block + empty[0].length };
  const found = FRONTMATTER.exec(text);
  if (found === null) return { ok: false, refusal: 'front-matter-open' };
  const bodyStart = found[0].length;
  const key = /^title:[ \t]*/m.exec(found[1]);
  if (key === null) return { ok: true, block, line: null, bodyStart };

  const start = block + key.index + key[0].length;
  const rest = /^[^\r\n]*/.exec(text.slice(start))?.[0] ?? '';
  const quoted = /^(?:'(?:[^']|'')*'|"(?:[^"\\]|\\.)*")/.exec(rest)?.[0];
  // A block scalar, a quote closed on a later line, or an indented line that continues the value.
  const continued = /^(?:\r?\n[ \t]*(?=\r?\n))*\r?\n[ \t]+[^ \t\r\n#]/.test(text.slice(start + rest.length, found[0].length));
  if (/^[|>]/.test(rest) || (quoted === undefined && /^["']/.test(rest)) || continued) {
    return { ok: false, refusal: 'multi-line' };
  }
  // A plain value ends before its comment and the spaces in front of it.
  const value = quoted ?? rest.replace(/(^|[ \t]+)#.*$/, '').trimEnd();
  return { ok: true, block, line: { start, end: start + value.length, quote: quoted?.[0] ?? '' }, bodyStart };
}

// Without quotes only what no YAML reader takes for anything but this string.
const isPlainSafe = (title: string): boolean =>
  /^\p{L}/u.test(title) && !/:(\s|$)|\s#|\t/.test(title) && !/^(true|false|yes|no|on|off|y|n|null)$/i.test(title);

// The value as written, in the file's own quotes when it had them.
function scalar(title: string, quote: string): string {
  if (quote === '"') return `"${title.replace(/["\\]/g, '\\$&')}"`;
  if (quote === '' && isPlainSafe(title)) return title;
  return `'${title.replace(/'/g, "''")}'`;
}

// Where the text of the first level-1 heading of the body stands, fenced code and comments skipped.
function headingAt(text: string, from: number): { start: number; end: number; atx: boolean } | null {
  const lines = text.slice(from).split(/(\r?\n)/);
  let offset = from;
  let fence: string | null = null;
  let comment = false;
  for (let i = 0; i < lines.length; i += 2) {
    const line = lines[i];
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence !== null) {
      if (mark !== undefined && mark.startsWith(fence) && line.trim() === mark) fence = null;
    } else if (comment) comment = !line.includes('-->');
    else if (mark !== undefined) fence = mark;
    else if (/^ {0,3}<!--/.test(line)) comment = !line.includes('-->');
    else {
      const atx = /^( {0,3}#[ \t]+)(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(line);
      if (atx !== null) return { start: offset + atx[1].length, end: offset + atx[1].length + atx[2].length, atx: true };
      // An underlined heading: a paragraph line over `===`.
      if (/^ {0,3}[^ \t#>*+-]/.test(line) && /^ {0,3}=+[ \t]*$/.test(lines[i + 2] ?? '')) {
        const indent = line.length - line.trimStart().length;
        return { start: offset + indent, end: offset + line.trimEnd().length, atx: false };
      }
    }
    offset += line.length + (lines[i + 1]?.length ?? 0);
  }
  return null;
}

// The file's text with the new title; the first level-1 heading follows when it repeats the old one.
export function retitled(text: string, title: string): { ok: true; text: string } | { ok: false; refusal: SehTitleRefusal } {
  const parsed = parse(text);
  if (!parsed.ok) return parsed;
  const { block, line, bodyStart } = parsed;
  const old = frontmatter(text, 'title');
  const eol = /\r?\n/.exec(text)?.[0] ?? '\n';

  let next = text;
  // The heading stands after the front matter, so it is replaced first and the offsets above it stay.
  const heading = old === '' ? null : headingAt(text, bodyStart);
  if (heading !== null && text.slice(heading.start, heading.end) === old) {
    // A title that ends in ` #` would be read as a closing sequence without another one after it.
    const closing = heading.atx && /(^|[ \t])#+$/.test(title) && !/^[ \t]+#/.test(text.slice(heading.end)) ? ' #' : '';
    next = text.slice(0, heading.start) + title + closing + text.slice(heading.end);
  }

  if (line !== null) {
    const written = scalar(title, line.quote);
    const space = /[ \t]/.test(next[line.start - 1]) ? '' : ' ';
    // An empty value stands right before its comment.
    const gap = next[line.end] === '#' ? ' ' : '';
    return { ok: true, text: next.slice(0, line.start) + space + written + gap + next.slice(line.end) };
  }
  const added = `title: ${scalar(title, '')}${eol}`;
  if (block !== null) return { ok: true, text: next.slice(0, block) + added + next.slice(block) };
  return { ok: true, text: next.slice(0, bodyStart) + `---${eol}${added}---${eol}` + next.slice(bodyStart) };
}

type Loaded = { ok: true; text: string; mode: number } | { ok: false; refusal: SehTitleRefusal };

async function load(file: string): Promise<Loaded> {
  if ((await lstat(file)).isSymbolicLink()) return { ok: false, refusal: 'link' };
  const { size, mode } = await stat(file);
  if (size > PREVIEW_SIZE_LIMIT_BYTES) return { ok: false, refusal: 'too-large' };
  const bytes = await readFile(file);
  if (bytes.length > PREVIEW_SIZE_LIMIT_BYTES) return { ok: false, refusal: 'too-large' };
  if (bytes.includes(0)) return { ok: false, refusal: 'not-text' };
  try {
    // The byte order mark stays part of the text, so it is written back.
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes), mode: mode & 0o7777 };
  } catch {
    return { ok: false, refusal: 'not-text' };
  }
}

export async function readTitle(file: string): Promise<SehTitleReadResult> {
  const loaded = await load(file);
  if (!loaded.ok) return loaded;
  const parsed = parse(loaded.text);
  return parsed.ok ? { ok: true, title: frontmatter(loaded.text, 'title') } : parsed;
}

// `from` is the title the edit started from; the file is read again here. Written beside and renamed: a reader or a crash
// never sees half of it.
export async function writeTitle(file: string, from: string, to: string): Promise<SehTitleWriteResult> {
  const title = normalizeTitle(to);
  if (title === '') return { status: 'refused', refusal: 'empty' };
  const loaded = await load(file);
  if (!loaded.ok) return { status: 'refused', refusal: loaded.refusal };
  const next = retitled(loaded.text, title);
  if (!next.ok) return { status: 'refused', refusal: next.refusal };
  const current = frontmatter(loaded.text, 'title');
  if (current !== from) return { status: 'stale', title: current };
  if (title === current) return { status: 'unchanged' };
  const temp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  try {
    await writeFile(temp, next.text, { encoding: 'utf8', flag: 'wx' });
    // Set apart from the write: the umask applies to a new file.
    await chmod(temp, loaded.mode);
    await rename(temp, file);
  } catch (err) {
    await rm(temp, { force: true }).catch(() => undefined);
    throw err;
  }
  return { status: 'written' };
}
