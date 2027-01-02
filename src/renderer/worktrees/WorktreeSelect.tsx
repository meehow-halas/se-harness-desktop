import { useEffect, useRef, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { shortHead, type WorktreeEntryDto, type WorktreesSnapshotDto } from '../../shared/worktrees';
import { heldWorktrees, worktreesKey } from '../heldContents';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Select } from '../ui/Forms';
import { takeViewSelectFocus } from './viewKey';

// What the select knows about the shown entry (113), for the bar under the header.
export interface ViewPlace {
  other: boolean;
  // The project whose directory is the starting place; null when that is the session's folder.
  toProject: string | null;
}

// The "Worktree" select of the Files and Changes headers (061). It lists the worktrees of the session's repository (the
// list the Worktrees tab reads). The value is the chosen worktree's path; null is the session's own root (the entry
// marked current). Changing it is a view change only: the session, its shell and its harness stay as they are.
export function WorktreeSelect({
  scope,
  value,
  onChange,
  onResolved,
  vanishedNotice = false,
  onVanished,
  files,
  signal,
}: {
  scope: ShellScopeDto;
  value: string | null;
  onChange(path: string | null): void;
  // The entry the view shows, once the list is read (null while unknown or for the session's root without a list).
  onResolved?(entry: WorktreeEntryDto | null, place: ViewPlace): void;
  // A seh project's Files (113). `own`: the project holds, or is held by, the view's directory. `shown` (124): the tree
  // shows the view's own directory; `onSession` is the choice of it. Absent in Changes and the Terminal.
  files?: { own: boolean; shown?: boolean; onSession?(): void };
  // Changes when a repository comes or goes; the list is then read again (124).
  signal?: string;
  // The alert "Worktree not available" (D14). Owned by the caller, so it survives the pane's remount on the reset.
  vanishedNotice?: boolean;
  // The chosen worktree is no longer in the list: the caller returns the view to the session's root and shows the alert.
  onVanished?(): void;
}) {
  // What this mount has read. Until then the last list of the view is shown (137).
  const listKey = worktreesKey(scope);
  const readKey = `${listKey}\0${value ?? ''}\0${signal ?? ''}`;
  const [read, setRead] = useState<{ key: string; list: string; snap: WorktreesSnapshotDto | null; failed: boolean } | null>(null);
  const [announce, setAnnounce] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  // The list is read once per mount: per scope, and per chosen root (the pane remounts when the root changes).
  useEffect(() => {
    let cancelled = false;
    const done = (res: WorktreesSnapshotDto | null): void => {
      if (cancelled) return;
      const failed = res === null || res.state === 'error';
      if (!failed) heldWorktrees.set(listKey, res);
      setRead({ key: readKey, list: listKey, snap: res, failed });
    };
    // An answer that cannot be read counts as a failed call.
    window.seh.worktrees
      .list(scope)
      .then(done)
      .catch(() => done(null));
    return () => {
      cancelled = true;
    };
  }, [scope.kind, scope.id, scope.project, value, signal, listKey, readKey]);

  const own = read !== null && read.list === listKey ? read : null;
  // As before 137: an error answer replaces the list, a rejected call leaves the last one.
  const snap = own?.snap ?? heldWorktrees.get(listKey) ?? null;
  // A failure belongs to the read that made it; `fresh` is a read of this visit that worked.
  const failed = own !== null && own.key === readKey && own.failed;
  const fresh = own !== null && own.key === readKey && !own.failed;

  const entries = snap !== null && snap.state === 'ok' ? snap.entries : [];
  const chosen = value === null ? null : (entries.find((e) => e.path === value) ?? null);
  const current = entries.find((e) => e.current) ?? null;
  // Where the view starts: the entry that "no worktree chosen" stands for. '' is the "Session directory" option.
  const seh = scope.project === undefined ? undefined : snap?.seh;
  // Whether Files shows the view's own directory; a shown session directory stays in the list (124).
  const ownShown = files !== undefined && (files.shown ?? files.own);
  const sessionOption = seh !== undefined && files !== undefined && (files.own || ownShown) && current === null;
  const startPath = seh === undefined ? (current?.path ?? null) : files === undefined ? (current?.path ?? seh.start) : !ownShown ? seh.dir : sessionOption ? '' : (current?.path ?? seh.dir);
  const shown = value === null ? (entries.find((e) => e.path === startPath) ?? null) : chosen;
  // Another entry than the starting one is "another worktree"; where the start is the project's directory, say so.
  // The directory of a project without git is a place, not another worktree (124).
  const plainDir = snap?.state === 'project-plain' ? (snap.seh?.dir ?? null) : null;
  const place: ViewPlace = {
    other: value !== null && value !== startPath && value !== plainDir,
    toProject: seh !== undefined && current === null && !ownShown ? (scope.project ?? null) : null,
  };

  // Beside Files a chosen worktree of a project that cannot be read stays in the list (113).
  const keptPath = files !== undefined && value !== null && (snap?.state === 'project-missing' || snap?.state === 'project-not-repo') ? value : null;

  // The entry is not a dependency: a new object for the same path must not re-run the caller's callback.
  useEffect(() => {
    onResolved?.(shown, place);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown?.path ?? null, place.other, place.toProject]);

  // A chosen worktree that the list no longer holds: the caller resets the view and shows the alert.
  // A worktree chosen before the repository became a seh directory's own (110) is gone from the view too.
  const vanished = fresh && value !== null && value !== plainDir && snap !== null && ((snap.state === 'ok' && chosen === null) || snap.state === 'seh-dir' || snap.state === 'project-plain');
  useEffect(() => {
    if (vanished) onVanished?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vanished]);

  // No list at all: the select is hidden for a non-repository and a seh directory's own one (110), disabled with the message otherwise (D9).
  const unavailable = failed || (snap !== null && snap.state !== 'ok');
  // A row action asked for focus on this select (D12): it is taken only once the select is enabled, so a disabled
  // trigger never consumes the request.
  const enabled = snap !== null && snap.state === 'ok' && !failed;
  useEffect(() => {
    if (!enabled || !takeViewSelectFocus(scope.id)) return;
    rootRef.current?.querySelector<HTMLElement>('button.select__trigger')?.focus();
  }, [enabled, scope.id]);

  // "Worktree not available" stands in the select's place where the select is hidden (124).
  if (snap !== null && (snap.state === 'no-repo' || snap.state === 'seh-dir' || snap.state === 'project-plain')) return vanishedNotice ? <WorktreeGone /> : null;
  const errorText = !unavailable
    ? null
    : snap?.problem !== undefined
      ? STRINGS.tasks.sehDirectoryError(snap.problem)
      : snap?.state === 'no-git'
        ? STRINGS.worktrees.gitMissing
        : STRINGS.worktreeView.error;

  // A user choice: the current entry (or nothing) is the session's root; any other entry is that worktree.
  function choose(path: string | null): void {
    const picked = path === null ? undefined : entries.find((e) => e.path === path);
    const target = picked ?? current;
    const session = path === '';
    // The session directory beside a tree of the project's directory is another directory, not another worktree (124).
    if (session && !ownShown) files?.onSession?.();
    else onChange(picked === undefined || picked.path === startPath ? null : picked.path);
    setAnnounce(session ? STRINGS.worktreeView.showingSessionDirectory : STRINGS.worktreeView.showing(target ? (target.branch ?? shortHead(target.head)) : ''));
  }

  // The header (061): the select alone. Its trigger shows the active worktree (branch and path, ellipsis when narrow);
  // "Worktree" is the placeholder while the list is read.
  return (
    <div className="worktree-select" ref={rootRef}>
      <span className="worktree-select__label" aria-hidden="true">
        {STRINGS.worktreeView.label}
      </span>
      <Select
        id={`worktree-select-${scope.kind}-${scope.id}`}
        label={STRINGS.worktreeView.label}
        hideLabel
        className="worktree-select__control"
        placeholder={STRINGS.worktreeView.label}
        disabled={snap === null || (unavailable && !sessionOption && keptPath === null)}
        selectedKey={value ?? startPath}
        options={[
          ...(sessionOption ? [{ id: '', label: STRINGS.worktreeView.sessionDirectory(seh.own) }] : []),
          ...(keptPath === null ? [] : [{ id: keptPath, label: keptPath }]),
          ...entries.map((entry) => ({ id: entry.path, label: optionText(entry), disabled: !entry.current && entry.prunable })),
        ]}
        onSelectionChange={(path) => choose(path)}
      />
      {errorText !== null ? <span className="worktree-select__error">{errorText}</span> : null}
      <span role="status" aria-live="polite" className="visually-hidden">
        {announce}
      </span>
      {vanishedNotice ? <WorktreeGoneBanner /> : null}
    </div>
  );
}

function WorktreeGoneBanner() {
  return (
    <Banner tone="error" role="alert">
      <p>{STRINGS.worktreeView.notAvailable}</p>
    </Banner>
  );
}

export function WorktreeGone() {
  return (
    <div className="worktree-select">
      <WorktreeGoneBanner />
    </div>
  );
}

// Option text (D2): branch (or short head) — path, with the markers.
export function optionText(entry: WorktreeEntryDto): string {
  const name = entry.branch ?? STRINGS.worktrees.detached(shortHead(entry.head));
  const marks: string[] = [];
  if (entry.current) marks.push(STRINGS.worktreeView.current);
  if (entry.prunable) marks.push(STRINGS.worktreeView.missing);
  const markers = marks.join(', ');
  return `${name} — ${entry.path}${markers ? ` (${markers})` : ''}`;
}

// The persistent note of a foreign worktree (D4): an inline bar, not a toast.
// The note under a pane's header for a chosen worktree other than the session's folder (061): nothing for the folder.
export function ChosenWorktreeNote({ worktree, entry, place, onBack }: { worktree: string | null; entry: WorktreeEntryDto | null; place?: ViewPlace; onBack(): void }) {
  if (worktree === null || place?.other === false) return null;
  return <ForeignWorktreeBar branch={entry?.branch ?? worktree} toProject={place?.toProject ?? null} onBack={onBack} />;
}

export function ForeignWorktreeBar({ branch, toProject = null, ofProject = null, text, onBack }: { branch: string; toProject?: string | null; ofProject?: string | null; text?: string; onBack(): void }) {
  return (
    <div className="worktree-foreign" role="note">
      <span>
        {text !== undefined
          ? text
          : toProject !== null
          ? STRINGS.worktreeView.foreignProject(branch, toProject)
          : ofProject !== null
            ? STRINGS.worktreeView.foreignOfProject(branch, ofProject)
            : STRINGS.worktreeView.foreignNote(branch)}
      </span>
      <Button className="compact" onPress={onBack}>
        {toProject !== null ? STRINGS.worktreeView.backToProject(toProject) : STRINGS.worktreeView.backToSession}
      </Button>
    </div>
  );
}
