import type { MenuItem } from '../ui/Menu';

// The menus of a project and of a workspace (017). The workspace menu is the same in the tree and on the frame; the
// destructive item is last, after a separator.

export type ProjectAction = 'newWorkspace' | 'edit' | 'details' | 'archive' | 'delete';
export type WorkspaceAction = 'newSession' | 'edit' | 'position' | 'delete';

export function projectMenuItems(run: (action: ProjectAction) => void): MenuItem[] {
  return [
    { key: 'newWorkspace', label: 'New workspace', onSelect: () => run('newWorkspace') },
    { key: 'edit', label: 'Edit…', onSelect: () => run('edit') },
    { key: 'details', label: 'Project details', onSelect: () => run('details') },
    // Non-destructive (019 D1): reversible from the Archived projects list.
    { key: 'archive', label: 'Archive project…', onSelect: () => run('archive') },
    { key: 'delete', label: 'Delete project…', danger: true, separatorBefore: true, onSelect: () => run('delete') },
  ];
}

export function workspaceMenuItems(run: (action: WorkspaceAction) => void): MenuItem[] {
  return [
    { key: 'newSession', label: 'New session…', onSelect: () => run('newSession') },
    { key: 'edit', label: 'Edit…', onSelect: () => run('edit') },
    { key: 'position', label: 'Position and size…', onSelect: () => run('position') },
    { key: 'delete', label: 'Delete workspace…', danger: true, separatorBefore: true, onSelect: () => run('delete') },
  ];
}
