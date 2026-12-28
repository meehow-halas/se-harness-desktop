import { readdir, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { SehItemDto, SehSnapshotDto } from '../../shared/sehTasks';
import { relativeUnder } from '../../shared/revealPath';
import { frontmatterList } from '../../shared/frontMatter';
import { frontmatter, isItemName } from './sehProject';

// The parked items of `docs/backlog/` (115). Read only for the view that shows them, apart from the tasks. Read-only.

export const backlogFolder = (base: string): string => path.join(base, 'docs', 'backlog');

// The directories with a backlog in a seh directory: its own first, whose items are shared, then the projects'.
export function sehBacklogBases(sehDir: string, projects: readonly { dir: string; taskDir: string }[]): string[] {
  return [...new Set([sehDir, ...projects.flatMap((p) => [p.dir, p.taskDir])])];
}

const codeOf = (err: unknown): string => (err as NodeJS.ErrnoException).code ?? '';
const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

// A `date` that names a real day, as written; else null.
function validDate(raw: string): string | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (found === null || Number.isNaN(Date.parse(raw))) return null;
  const [, year, month, day] = found.map(Number);
  const at = new Date(Date.UTC(year, month - 1, day));
  return at.getUTCMonth() === month - 1 && at.getUTCDate() === day ? raw : null;
}

// Newest first, items without a date last, equal ones by file name.
function order(a: SehItemDto, b: SehItemDto): number {
  const time = (item: SehItemDto): number => (item.date === null ? -Infinity : Date.parse(item.date));
  const [first, second] = [time(a), time(b)];
  if (first !== second) return second > first ? 1 : -1;
  return a.fileName.localeCompare(b.fileName, 'en') || a.absolutePath.localeCompare(b.absolutePath, 'en');
}

// The items of the backlog folders of `bases`. A folder reached in two ways is read once, as the first one names it.
async function readItems(
  bases: readonly { base: string; shared: boolean }[],
  directory: string,
  // In a seh directory: the project's task directory.
  taskDir: string | null,
): Promise<{ items: SehItemDto[]; errors: { path: string; reason: string }[] }> {
  const viewDir = await realpath(directory).catch(() => directory);
  const items: SehItemDto[] = [];
  const errors: { path: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const { base, shared } of bases) {
    const folder = backlogFolder(base);
    let names: string[];
    let real: string;
    try {
      real = await realpath(folder);
      if (seen.has(real)) continue;
      seen.add(real);
      names = (await readdir(folder, { withFileTypes: true })).filter((e) => e.isFile() && isItemName(e.name)).map((e) => e.name);
    } catch (err) {
      if (codeOf(err) !== 'ENOENT') errors.push({ path: folder, reason: messageOf(err) });
      continue;
    }
    for (const fileName of names) {
      const file = path.join(folder, fileName);
      // An item that cannot be read is still listed; its document says why.
      let unreadable = false;
      const text = await readFile(file, 'utf8').catch(() => {
        unreadable = true;
        return '';
      });
      const relative = relativeUnder(viewDir, file);
      items.push({
        fileName,
        path: relative ?? file,
        absolutePath: relative === null ? file : path.join(directory, relative),
        title: frontmatter(text, 'title') || fileName.slice(0, -'.md'.length),
        type: frontmatter(text, 'type'),
        date: validDate(frontmatter(text, 'date')),
        tags: frontmatterList(text, 'tags'),
        shared,
        realPath: path.join(real, fileName),
        ...(unreadable ? { unreadable } : {}),
        ...(taskDir === null || base === taskDir ? {} : { outsideTaskDir: true }),
      });
    }
  }
  return { items: items.sort(order), errors };
}

// The snapshot of a view with the items of its project; in a seh directory also the shared ones of its own folder.
export async function withItems(snapshot: SehSnapshotDto, directory: string): Promise<SehSnapshotDto> {
  if (snapshot.state !== 'ok') return snapshot;
  const { seh, root } = snapshot;
  if (seh !== undefined && seh.project === null) return snapshot;
  const bases =
    seh === undefined
      ? [{ base: root, shared: false }]
      : sehBacklogBases(seh.dir, [{ dir: seh.projectDir, taskDir: root }]).map((base) => ({ base, shared: base === seh.dir }));
  const { items, errors } = await readItems(bases, directory, seh === undefined ? null : root);
  const said = seh === undefined ? errors : errors.map((e) => ({ ...e, path: path.relative(seh.dir, e.path) }));
  return { ...snapshot, folderErrors: [...snapshot.folderErrors, ...said], ...(items.length === 0 ? {} : { items }) };
}
