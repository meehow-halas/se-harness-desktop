import type { ShellScopeDto } from '../../shared/api';
import type { SehProjectPick } from '../seh/sehPick';

// The directory a session's Files shows for its seh project when no worktree is chosen (124). Taken when Files is first
// shown and at a project switch, then kept: it is not worked out again from whether the project has git.
export interface FilesPlace {
  project: string;
  // The session's own directory, else the project's.
  own: boolean;
  // The project's directory is asked for by its path, so it stays the root when a repository comes or goes.
  byPath: boolean;
}

export function startingFilesPlace(pick: SehProjectPick): FilesPlace {
  const { project } = pick;
  const plain = pick.noRepo?.includes(project) === true;
  const own = plain ? pick.nearest === project : pick.filesOwn;
  return { project, own, byPath: !own && (plain || pick.filesOwn) };
}

// Whether the file lies in the session folder of a project without git but not in its directory, which Files shows:
// Files then switches to the session folder to show it (124).
export async function onlyInSessionFolder(pick: SehProjectPick, place: FilesPlace | null, chosen: string | null, session: ShellScopeDto, absolutePath: string): Promise<boolean> {
  // A chosen worktree shows its directory, whatever the place says.
  if (pick.noRepo?.includes(pick.project) !== true || place === null || (place.own && chosen === null)) return false;
  const dir = pick.dirs[pick.project];
  if (dir === undefined || (chosen !== null && chosen !== dir)) return false;
  const read = (scope: ShellScopeDto, root: string | null): Promise<string | null> => window.seh.files.relativeTo(scope, absolutePath, root).catch(() => null);
  return (await read(session, null)) !== null && (await read({ ...session, project: pick.project }, dir)) === null;
}
