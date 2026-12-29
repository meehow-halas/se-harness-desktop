import { useEffect, useRef } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { STRINGS } from '../projects/strings';
import { Select } from '../ui/Forms';
import { requestViewSelectFocus, takeViewSelectFocus } from '../worktrees/viewKey';

// The "Directory" select of a session's Files of a project without git (124): the project's directory and the session
// folder, whatever their relation.
export function DirectorySelect({ scope, own, dir, shown, onChoose }: { scope: ShellScopeDto; own: string; dir: string; shown: boolean; onChoose(own: boolean): void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  // The panel is remounted with the other directory: the choice keeps its focus.
  useEffect(() => {
    if (takeViewSelectFocus(scope.id)) rootRef.current?.querySelector<HTMLElement>('button.select__trigger')?.focus();
  }, [scope.id, shown]);
  const options = [
    { id: 'project', label: STRINGS.worktreeView.projectDirectory(dir) },
    { id: 'session', label: STRINGS.worktreeView.sessionDirectory(own) },
  ];
  const selected = options[shown ? 1 : 0];
  return (
    <div className="worktree-select" ref={rootRef}>
      <span className="worktree-select__label" aria-hidden="true">
        {STRINGS.worktreeView.directoryLabel}
      </span>
      <Select
        id={`directory-select-${scope.kind}-${scope.id}`}
        label={STRINGS.worktreeView.directoryLabel}
        hideLabel
        className="worktree-select__control"
        placeholder={STRINGS.worktreeView.directoryLabel}
        selectedKey={selected.id}
        triggerTitle={selected.label}
        options={options}
        onSelectionChange={(key) => {
          if ((key === 'session') === shown) return;
          requestViewSelectFocus(scope.id);
          onChoose(key === 'session');
        }}
      />
    </div>
  );
}
