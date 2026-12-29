import { useCallback, useEffect, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import type { WorktreesSnapshotDto } from '../../shared/worktrees';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Select, type SelectOption } from '../ui/Forms';
import { ForeignWorktreeBar, optionText } from '../worktrees/WorktreeSelect';
import { takeRepoAnnouncement } from '../seh/sehPick';

// The Worktree select of a seh session's Terminal (113): the worktrees of every registered project, under its name
// when there are several. It has no project choice and changes none: a shell runs in a place.

type Lists = Record<string, WorktreesSnapshotDto | 'failed'>;

const idOf = (project: string, path: string): string => `${project}\u0000${path}`;

function reasonOf(list: WorktreesSnapshotDto | 'failed'): string {
  if (list === 'failed') return STRINGS.worktreeView.error;
  if (list.problem !== undefined) return STRINGS.tasks.sehDirectoryCause(list.problem);
  if (list.state === 'no-git') return STRINGS.worktrees.gitMissing;
  return list.message ?? STRINGS.worktreeView.error;
}

export function TerminalWorktrees({
  scope,
  names,
  value,
  project,
  onChange,
  vanishedNotice,
  onVanished,
  nearest,
  shown,
  signal,
}: {
  scope: ShellScopeDto;
  names: readonly string[];
  value: string | null;
  project: string | null;
  onChange(path: string | null, project: string | null): void;
  vanishedNotice: boolean;
  onVanished(): void;
  // The nearest project that holds the session's folder (124): only its entry is the current one.
  nearest?: string | null;
  // The project on screen elsewhere in the view: a change of its repository is announced (124).
  shown?: string;
  // Changes when a repository comes or goes; the lists are then read again (124).
  signal?: string;
}) {
  const [lists, setLists] = useState<Lists | null>(null);
  const [announce, setAnnounce] = useState('');
  const { kind, id } = scope;
  const registered = names.join('\u0000');

  const load = useCallback(async (): Promise<Lists> => {
    const read = await Promise.all(
      registered.split('\u0000').map(async (name): Promise<[string, WorktreesSnapshotDto | 'failed']> => {
        try {
          return [name, await window.seh.worktrees.list({ kind, id, project: name })];
        } catch {
          return [name, 'failed'];
        }
      }),
    );
    return Object.fromEntries(read);
  }, [kind, id, registered]);

  useEffect(() => {
    let cancelled = false;
    void load().then((next) => {
      if (!cancelled) setLists(next);
    });
    return () => {
      cancelled = true;
    };
  }, [load, value, signal]);

  useEffect(() => {
    const change = takeRepoAnnouncement(`${kind}:${id}`, shown, project === shown ? value : null);
    if (change !== null) setAnnounce(change.has ? STRINGS.worktreeView.repositoryAdded(change.project) : STRINGS.worktreeView.repositoryGone(change.project));
    // Said once per change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signal]);

  const several = names.length > 1;
  const options: SelectOption[] = [];
  let own: string | null = null;
  let currentId: string | null = null;
  for (const name of names) {
    const list = lists?.[name];
    if (list === undefined) continue;
    const group = several ? name : undefined;
    if (list !== 'failed') own ??= list.seh?.own ?? null;
    // A project without git has one place: its directory (124).
    if (list !== 'failed' && list.state === 'project-plain' && list.seh?.dir != null) {
      const current = name === nearest;
      const text = `${STRINGS.worktreeView.projectDirectory(list.seh.dir)}${current ? ` (${STRINGS.worktreeView.current})` : ''}`;
      const optionId = idOf(name, list.seh.dir);
      if (current) currentId = optionId;
      options.push({ id: optionId, label: text, group, ...(several ? { closed: STRINGS.worktreeView.closedOfProject(name, text) } : {}) });
      continue;
    }
    if (list === 'failed' || list.state !== 'ok') {
      const reason = reasonOf(list);
      const named = reason.startsWith(`${name}:`) || reason.startsWith(`${name}/:`) ? reason : `${name}: ${reason}`;
      options.push({ id: idOf(name, ''), label: reason, group, inert: true, spoken: `${named.replace(/\.$/, '')}, unavailable` });
      continue;
    }
    for (const entry of list.entries) {
      // With nested projects several hold the session's folder: the nearest one's entry stands for it (124).
      const current = entry.current && (nearest === undefined || nearest === name);
      const text = optionText({ ...entry, current });
      if (current) currentId ??= idOf(name, entry.path);
      options.push({
        id: idOf(name, entry.path),
        label: text,
        group,
        disabled: !entry.current && entry.prunable,
        ...(several ? { closed: STRINGS.worktreeView.closedOfProject(name, text) } : {}),
      });
    }
  }
  if (currentId === null && own !== null) options.unshift({ id: '', label: STRINGS.worktreeView.sessionDirectory(own) });

  const chosenList = project === null ? undefined : lists?.[project];
  const read = chosenList === undefined || chosenList === 'failed' ? undefined : chosenList;
  const chosen = value !== null && read?.state === 'ok' ? (read.entries.find((e) => e.path === value) ?? null) : null;
  // The chosen place is the directory of a project without git, which is no worktree (124).
  const plain = value !== null && read?.state === 'project-plain' && read.seh?.dir === value;
  const vanished = value !== null && chosen === null && !plain && (read?.state === 'ok' || read?.state === 'project-plain');
  useEffect(() => {
    if (vanished) onVanished();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vanished]);

  const selectedKey = value !== null && project !== null ? idOf(project, value) : (currentId ?? '');
  const selected = options.find((o) => o.id === selectedKey);

  function choose(key: string): void {
    const [name, path] = key.split('\u0000');
    const list = key === '' ? undefined : lists?.[name];
    const known = list === undefined || list === 'failed' ? undefined : list;
    const entry = known?.entries.find((e) => e.path === path);
    if (key === '' || key === currentId) onChange(null, null);
    else onChange(path, name);
    if (key === '') setAnnounce(STRINGS.worktreeView.showingSessionDirectory);
    else if (known?.state === 'project-plain') setAnnounce(STRINGS.worktreeView.showingProjectDirectory(name));
    else setAnnounce(entry === undefined ? '' : STRINGS.worktreeView.showing(entry.branch ?? entry.path));
  }

  function back(): void {
    onChange(null, null);
    if (plain) setAnnounce(STRINGS.worktreeView.showingSessionDirectory);
  }

  return (
    <>
      <div className="worktree-select">
        <span className="worktree-select__label" aria-hidden="true">
          {STRINGS.worktreeView.label}
        </span>
        <Select
          id={`terminal-worktree-${kind}-${id}`}
          label={STRINGS.worktreeView.label}
          hideLabel
          className="worktree-select__control"
          placeholder={STRINGS.worktreeView.label}
          disabled={lists === null}
          selectedKey={lists === null ? null : selectedKey}
          triggerTitle={selected?.closed ?? selected?.label}
          options={options}
          onSelectionChange={choose}
          onOpenChange={(open) => {
            if (open) void load().then(setLists);
          }}
        />
        <span role="status" aria-live="polite" className="visually-hidden">
          {announce}
        </span>
        {vanishedNotice ? (
          <Banner tone="error" role="alert">
            <p>{STRINGS.worktreeView.notAvailable}</p>
          </Banner>
        ) : null}
      </div>
      {value !== null && selectedKey !== currentId ? (
        <ForeignWorktreeBar
          branch={chosen?.branch ?? value}
          ofProject={several ? project : null}
          text={plain && project !== null ? STRINGS.worktreeView.viewingProjectDirectory(project) : undefined}
          onBack={back}
        />
      ) : null}
    </>
  );
}
