import type { MenuItem } from '../ui/Menu';
import { primaryChord, type ShortcutPlatform } from '../../shared/shortcuts';
import { STRINGS } from './strings';

// The menus of a project and of a workspace (017). The workspace menu is the same in the tree and on the frame; the
// destructive item is last, after a separator.

export type ProjectAction = 'newWorkspace' | 'edit' | 'details' | 'shell' | 'files' | 'artifacts' | 'archive' | 'delete';
export type WorkspaceAction = 'newSession' | 'shell' | 'files' | 'artifacts' | 'edit' | 'position' | 'delete';

// `shellDisabled`: the scope has no directory (029 D5): the shell entry is shown disabled with its reason.
function shellItem(run: () => void, shellDisabled: boolean, platform?: ShortcutPlatform): MenuItem {
  return {
    key: 'shell',
    menuKey: 'S',
    label: STRINGS.shell.open,
    disabled: shellDisabled,
    hint: shellDisabled ? STRINGS.shell.noDirectory : undefined,
    shortcut: platform === undefined ? undefined : primaryChord('toggleShell', platform),
    onSelect: run,
  };
}

// "Browse files" (031 D1): right after "Open shell", with the same directory rule and the same disabled reason.
function filesItem(run: () => void, filesDisabled: boolean, platform?: ShortcutPlatform): MenuItem {
  return {
    key: 'files',
    menuKey: 'F',
    label: STRINGS.files.browse,
    disabled: filesDisabled,
    hint: filesDisabled ? STRINGS.files.noDirectory : undefined,
    shortcut: platform === undefined ? undefined : primaryChord('files', platform),
    onSelect: run,
  };
}

// "Browse artifacts" (083): after "Browse files". Artifacts live in the app's database, so there is no directory rule:
// the item is never disabled.
function artifactsItem(run: () => void, platform?: ShortcutPlatform): MenuItem {
  return {
    key: 'artifacts',
    label: STRINGS.artifacts.browse,
    shortcut: platform === undefined ? undefined : primaryChord('artifacts', platform),
    onSelect: run,
  };
}

export function projectMenuItems(run: (action: ProjectAction) => void, shellDisabled = false, platform?: ShortcutPlatform): MenuItem[] {
  return [
    { key: 'newWorkspace', menuKey: 'N', label: 'New workspace', onSelect: () => run('newWorkspace') },
    { key: 'edit', menuKey: 'E', label: 'Edit…', onSelect: () => run('edit') },
    { key: 'details', label: 'Project details', onSelect: () => run('details') },
    shellItem(() => run('shell'), shellDisabled, platform),
    filesItem(() => run('files'), shellDisabled, platform),
    artifactsItem(() => run('artifacts'), platform),
    // Non-destructive (019 D1): reversible from the Archived projects list.
    { key: 'archive', label: 'Archive project…', onSelect: () => run('archive') },
    { key: 'delete', label: 'Delete project…', danger: true, separatorBefore: true, onSelect: () => run('delete') },
  ];
}

export function workspaceMenuItems(run: (action: WorkspaceAction) => void, shellDisabled = false, platform?: ShortcutPlatform): MenuItem[] {
  return [
    { key: 'newSession', menuKey: 'N', label: 'New session…', onSelect: () => run('newSession') },
    shellItem(() => run('shell'), shellDisabled, platform),
    filesItem(() => run('files'), shellDisabled, platform),
    artifactsItem(() => run('artifacts'), platform),
    { key: 'edit', menuKey: 'E', label: 'Edit…', onSelect: () => run('edit') },
    { key: 'position', label: 'Position and size…', onSelect: () => run('position') },
    { key: 'delete', label: 'Delete workspace…', danger: true, separatorBefore: true, onSelect: () => run('delete') },
  ];
}
