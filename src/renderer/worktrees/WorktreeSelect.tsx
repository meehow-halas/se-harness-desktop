import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { shortHead, type WorktreeEntryDto, type WorktreesSnapshotDto } from '../../shared/worktrees';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Select } from '../ui/Forms';
import { takeViewSelectFocus } from './viewKey';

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
  trailing,
}: {
  scope: ShellScopeDto;
  value: string | null;
  onChange(path: string | null): void;
  // Shown at the right edge of the same row (the Files refresh button, 061).
  trailing?: ReactNode;
  // The entry the view shows, once the list is read (null while unknown or for the session's root without a list).
  onResolved?(entry: WorktreeEntryDto | null): void;
  // The alert "Worktree not available" (D14). Owned by the caller, so it survives the pane's remount on the reset.
  vanishedNotice?: boolean;
  // The chosen worktree is no longer in the list: the caller returns the view to the session's root and shows the alert.
  onVanished?(): void;
}) {
  const [snap, setSnap] = useState<WorktreesSnapshotDto | null>(null);
  const [failed, setFailed] = useState(false);
  const [announce, setAnnounce] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  // The list is read once per mount: per scope, and per chosen root (the pane remounts when the root changes).
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    window.seh.worktrees
      .list(scope)
      .then((res) => {
        if (cancelled) return;
        if (res.state === 'error') setFailed(true);
        setSnap(res);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [scope.kind, scope.id, value]);

  const entries = snap !== null && snap.state === 'ok' ? snap.entries : [];
  const chosen = value === null ? null : (entries.find((e) => e.path === value) ?? null);
  const current = entries.find((e) => e.current) ?? null;
  const shown = value === null ? current : chosen;

  // The entry is not a dependency: a new object for the same path must not re-run the caller's callback.
  useEffect(() => {
    onResolved?.(shown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown?.path ?? null]);

  // A chosen worktree that the list no longer holds: the caller resets the view and shows the alert.
  // A worktree chosen before the repository became a seh directory's own (110) is gone from the view too.
  const vanished = value !== null && snap !== null && ((snap.state === 'ok' && chosen === null) || snap.state === 'seh-dir');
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

  if (snap !== null && (snap.state === 'no-repo' || snap.state === 'seh-dir')) return null;
  const errorText = unavailable ? (snap?.state === 'no-git' ? STRINGS.worktrees.gitMissing : STRINGS.worktreeView.error) : null;

  // A user choice: the current entry (or nothing) is the session's root; any other entry is that worktree.
  function choose(path: string | null): void {
    const picked = path === null ? undefined : entries.find((e) => e.path === path);
    const toRoot = picked === undefined || picked.current;
    const target = picked ?? current;
    onChange(toRoot || picked === undefined ? null : picked.path);
    setAnnounce(STRINGS.worktreeView.showing(target ? (target.branch ?? shortHead(target.head)) : ''));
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
        disabled={unavailable || snap === null}
        selectedKey={value ?? current?.path ?? null}
        options={entries.map((entry) => ({ id: entry.path, label: optionText(entry), disabled: !entry.current && entry.prunable }))}
        onSelectionChange={(path) => choose(path)}
      />
      {errorText !== null ? <span className="worktree-select__error">{errorText}</span> : null}
      {trailing}
      <span role="status" aria-live="polite" className="visually-hidden">
        {announce}
      </span>
      {vanishedNotice ? (
        <Banner tone="error" role="alert">
          <p>{STRINGS.worktreeView.notAvailable}</p>
        </Banner>
      ) : null}
    </div>
  );
}

// Option text (D2): branch (or short head) — path, with the markers.
function optionText(entry: WorktreeEntryDto): string {
  const name = entry.branch ?? STRINGS.worktrees.detached(shortHead(entry.head));
  const marks: string[] = [];
  if (entry.current) marks.push(STRINGS.worktreeView.current);
  if (entry.prunable) marks.push(STRINGS.worktreeView.missing);
  const markers = marks.join(', ');
  return `${name} — ${entry.path}${markers ? ` (${markers})` : ''}`;
}

// The persistent note of a foreign worktree (D4): an inline bar, not a toast.
// The note under a pane's header for a chosen worktree other than the session's folder (061): nothing for the folder.
export function ChosenWorktreeNote({ worktree, entry, onBack }: { worktree: string | null; entry: WorktreeEntryDto | null; onBack(): void }) {
  if (worktree === null) return null;
  return <ForeignWorktreeBar branch={entry?.branch ?? worktree} onBack={onBack} />;
}

export function ForeignWorktreeBar({ branch, onBack }: { branch: string; onBack(): void }) {
  return (
    <div className="worktree-foreign" role="note">
      <span>{STRINGS.worktreeView.foreignNote(branch)}</span>
      <Button className="compact" onPress={onBack}>
        {STRINGS.worktreeView.backToSession}
      </Button>
    </div>
  );
}
