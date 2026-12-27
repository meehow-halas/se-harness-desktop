import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { SubmittedItem } from '../../shared/itemPrompt';
import { backlogFolder, sehBacklogBases } from './sehBacklog';
import { frontmatter, isItemName, locateSeh } from './sehProject';
import { locatePlace, readRegistry } from './sehRegistry';

// The parked item a session plans (116): the file of an inserted or submitted "Plan it" text. Read-only.

export interface PlannedItem {
  // The item's backlog folder, resolved, and its file name: what a session is linked to.
  folder: string;
  fileName: string;
  title: string;
  // In a seh directory: the project the item is planned for; `several`: the registry has more than one.
  seh: { dir: string; project: string; several: boolean } | null;
}

// `file` as an item of the project at `directory`; in a seh directory of the named project. null for any other file.
export async function itemAt(directory: string, file: string, project: string | null): Promise<PlannedItem | null> {
  const fileName = path.basename(file);
  if (!isItemName(fileName)) return null;
  const folder = await realpath(path.dirname(file)).catch(() => null);
  if (folder === null) return null;
  const real = path.join(folder, fileName);
  if (!(await lstat(real).then((s) => s.isFile(), () => false))) return null;
  const { sehDir } = await locatePlace(directory);
  let bases: string[];
  let seh: PlannedItem['seh'] = null;
  if (sehDir === null) {
    const { root } = await locateSeh(directory);
    if (root === null) return null;
    bases = [root];
  } else {
    const { entries } = await readRegistry(sehDir);
    const entry = entries.find((e) => e.name === project);
    if (entry === undefined) return null;
    bases = sehBacklogBases(sehDir, [entry]);
    seh = { dir: sehDir, project: entry.name, several: entries.length > 1 };
  }
  const folders = await Promise.all(bases.map((base) => realpath(backlogFolder(base)).catch(() => null)));
  if (!folders.includes(folder)) return null;
  const text = await readFile(real, 'utf8').catch(() => '');
  return { folder, fileName, title: frontmatter(text, 'title') || fileName.slice(0, -'.md'.length), seh };
}

// The item a submitted text names; a relative path is read from where the harness took the prompt.
export function itemOfPrompt(directory: string, submitted: SubmittedItem, cwd: string | null): Promise<PlannedItem | null> {
  return itemAt(directory, path.resolve(cwd ?? directory, submitted.path), submitted.project);
}
