import type { MenuItem } from '../ui/Menu';
import { STRINGS } from './strings';

// The menus of a project and of a workspace (017). The workspace menu is the same in the tree and on the frame; the
// destructive item is last, after a separator.

export type ProjectAction = 'newWorkspace' | 'edit' | 'details' | 'shell' | 'archive' | 'delete';
export type WorkspaceAction = 'newSession' | 'shell' | 'edit' | 'position' | 'delete';

// `shellDisabled`: the scope has no directory (029 D5): the shell entry is shown disabled with its reason.
function shellItem(run: () => void, shellDisabled: boolean): MenuItem {
  return {
    key: 'shell',
    label: STRINGS.shell.open,
    disabled: shellDisabled,
    detail: shellDisabled ? STRINGS.shell.noDirectory : undefined,
    onSelect: run,
  };
}

export function projectMenuItems(run: (action: ProjectAction) => void, shellDisabled = false): MenuItem[] {
  return [
    { key: 'newWorkspace', label: 'New workspace', onSelect: () => run('newWorkspace') },
    { key: 'edit', label: 'Edit…', onSelect: () => run('edit') },
    { key: 'details', label: 'Project details', onSelect: () => run('details') },
    shellItem(() => run('shell'), shellDisabled),
    // Non-destructive (019 D1): reversible from the Archived projects list.
    { key: 'archive', label: 'Archive project…', onSelect: () => run('archive') },
    { key: 'delete', label: 'Delete project…', danger: true, separatorBefore: true, onSelect: () => run('delete') },
  ];
}

export function workspaceMenuItems(run: (action: WorkspaceAction) => void, shellDisabled = false): MenuItem[] {
  return [
    { key: 'newSession', label: 'New session…', onSelect: () => run('newSession') },
    shellItem(() => run('shell'), shellDisabled),
    { key: 'edit', label: 'Edit…', onSelect: () => run('edit') },
    { key: 'position', label: 'Position and size…', onSelect: () => run('position') },
    { key: 'delete', label: 'Delete workspace…', danger: true, separatorBefore: true, onSelect: () => run('delete') },
  ];
}
