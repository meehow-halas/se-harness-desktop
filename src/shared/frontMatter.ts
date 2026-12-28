import type { SehTaskDto } from './sehTasks';

// What both processes read from a spec's front matter (121), so a link and the `depends` gate read an entry the same way.

export const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/;

export interface FrontMatterEntry {
  // Without quotes, brackets, commas, `- ` and comments.
  value: string;
  // Where `value` stands in the given text.
  start: number;
  end: number;
}

// The entries of a list value of the front matter: `[a, b]`, also over several lines, or `- a` lines.
export function frontmatterEntries(text: string, key: string): FrontMatterEntry[] {
  const block = FRONTMATTER.exec(text);
  const value = block && new RegExp(`^${key}:((?:.*)(?:\\r?\\n(?![A-Za-z_][\\w-]*:).*)*)`, 'm').exec(block[1]);
  if (!block || !value) return [];
  const raw = value[1];
  let offset = block[0].indexOf('\n') + 1 + value.index + value[0].length - raw.length;

  // The lines without comments and `- `, joined by commas. `places[i]` is where `joined[i]` stands in `text`; an added
  // comma has none (-1), and no entry reaches one, because entries are split at commas.
  let joined = '';
  const places: number[] = [];
  const parts = raw.split(/(\r?\n)/);
  for (let i = 0; i < parts.length; i += 2) {
    let line = parts[i];
    const comment = /(^|\s+)#.*$/.exec(line);
    if (comment) line = line.slice(0, comment.index);
    const dash = /^\s*-\s+/.exec(line)?.[0].length ?? 0;
    for (let at = dash; at < line.length; at += 1) places.push(offset + at);
    joined += `${line.slice(dash)},`;
    places.push(-1);
    offset += parts[i].length + (parts[i + 1]?.length ?? 0);
  }

  const entries: FrontMatterEntry[] = [];
  let from = 0;
  for (const segment of joined.split(/[[\],]/)) {
    let found = segment.trim();
    let at = from + segment.length - segment.trimStart().length;
    from += segment.length + 1;
    const quoted = /^(["'])(.*)\1$/.exec(found);
    if (quoted) {
      found = quoted[2];
      at += 1;
    }
    // An indented mapping under the key is not a list entry.
    if (found === '' || /^[\w-]+:(\s|$)/.test(found)) continue;
    entries.push({ value: found, start: places[at], end: places[at + found.length - 1] + 1 });
  }
  return entries;
}

export function frontmatterList(text: string, key: string): string[] {
  return frontmatterEntries(text, key).map((entry) => entry.value);
}

// A task is named by its basename or by the key of its tracker item.
export function isTaskKey(task: Pick<SehTaskDto, 'key' | 'tracker'>, name: string): boolean {
  return task.key === name || task.tracker?.key === name;
}
