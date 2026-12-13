import { useEffect, useRef, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { shortHead, type WorktreeEntryDto, type WorktreesSnapshotDto } from '../../shared/worktrees';
import { countOf } from '../projects/reasonOf';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { SkeletonRows } from '../ui/Skeleton';
import { activateEntry, isActivatable } from './worktreeRows';

// The Worktrees pane (051): the git worktrees of the session's repository, read-only. The list is read when the pane is
// shown and on Refresh (no watcher). A reload keeps the list on screen; a failed reload puts an error banner above it.
export function WorktreesPanel({ scope, onOpenInTerminal }: { scope: ShellScopeDto; onOpenInTerminal(directory: string): void }) {
  const [snap, setSnap] = useState<WorktreesSnapshotDto | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const runSeq = useRef(0);
  const refreshButton = useRef<HTMLButtonElement | null>(null);

  async function run(): Promise<void> {
    const seq = ++runSeq.current;
    setBusy(true);
    let next: WorktreesSnapshotDto | null = null;
    let errored = false;
    try {
      const res = await window.seh.worktrees.list(scope);
      if (res.state === 'error') errored = true;
      else next = res;
    } catch {
      errored = true;
    }
    // A run that a newer one overtook changes nothing.
    if (seq !== runSeq.current) return;
    if (next !== null) {
      setSnap(next);
      setFailed(false);
    } else {
      setFailed(errored);
    }
    setBusy(false);
  }

  // The list is read when the pane is shown for a scope; a new scope is a new read. Leaving the pane or changing scope
  // makes an unfinished read a no-op.
  useEffect(() => {
    void run();
    return () => {
      runSeq.current += 1;
    };
    // run reads the current scope; the effect is keyed on the scope's identity.
  }, [scope.kind, scope.id]);

  // Retry leaves the DOM when the banner goes; focus then returns to Refresh so the keyboard position is kept.
  async function retry(): Promise<void> {
    if (busy) return;
    await run();
    refreshButton.current?.focus();
  }

  const entries = snap !== null && snap.state === 'ok' ? snap.entries : [];
  const countText = snap !== null && snap.state === 'ok' ? countOf(entries.length, 'worktree', 'worktrees') : '';

  return (
    <div className="worktrees-panel">
      <header className="worktrees-panel__head">
        <span className="worktrees-panel__title">{STRINGS.worktrees.title}</span>
        <span className="worktrees-panel__count">{countText}</span>
        <span className="worktrees-panel__spacer" />
        <button
          ref={refreshButton}
          type="button"
          className="icon-button compact"
          aria-label={STRINGS.worktrees.refresh}
          title={STRINGS.worktrees.refresh}
          aria-disabled={busy}
          aria-busy={busy}
          onClick={() => {
            if (!busy) void run();
          }}
        >
          <Icon name="refresh" />
        </button>
      </header>
      <div className="worktrees-panel__body">
        {failed ? (
          <Banner tone="error" role="alert">
            <p>{STRINGS.worktrees.readError}</p>
            <Button className="compact" onPress={() => void retry()}>
              {STRINGS.worktrees.retry}
            </Button>
          </Banner>
        ) : null}
        {snap === null && !failed ? (
          <div role="status" className="worktrees-panel__state">
            <p>{STRINGS.worktrees.loading}</p>
            <SkeletonRows count={3} label={STRINGS.worktrees.loading} status={null} />
          </div>
        ) : null}
        {snap !== null && snap.state === 'no-repo' ? (
          <div role="status" className="worktrees-panel__state">
            <p>{STRINGS.worktrees.notRepo}</p>
          </div>
        ) : null}
        {snap !== null && snap.state === 'no-git' ? (
          <div role="status" className="worktrees-panel__state">
            <p>{STRINGS.worktrees.gitMissing}</p>
          </div>
        ) : null}
        {snap !== null && snap.state === 'ok' && entries.length === 0 ? (
          <div role="status" className="worktrees-panel__state">
            <p>{STRINGS.worktrees.empty}</p>
          </div>
        ) : null}
        {snap !== null && snap.state === 'ok' && entries.length > 0 ? (
          <ul className="worktrees-list" aria-label={STRINGS.worktrees.title}>
            {entries.map((entry) => (
              <WorktreeRow key={entry.path} entry={entry} onActivate={() => activateEntry(entry, onOpenInTerminal)} />
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function WorktreeRow({ entry, onActivate }: { entry: WorktreeEntryDto; onActivate(): void }) {
  const missing = !isActivatable(entry);
  const branch = entry.branch ?? STRINGS.worktrees.detached(shortHead(entry.head));
  return (
    <li>
      {/* A native button: Enter and Space click it. A missing row keeps focus and announces aria-disabled, but does nothing. */}
      <button
        type="button"
        className="files-row worktrees-row"
        aria-disabled={missing}
        title={entry.path}
        data-current={entry.current ? 'true' : undefined}
        data-missing={missing ? 'true' : undefined}
        onClick={() => {
          if (!missing) onActivate();
        }}
      >
        <span className="worktrees-row__line">
          <span className="worktrees-row__branch" title={branch}>
            {branch}
          </span>
          {/* Badges sit at the right edge; the main/linked badge is always last so that column lines up across rows. */}
          <span className="worktrees-row__badges">
            {entry.current ? <span className="chip worktrees-row__badge">{STRINGS.worktrees.currentBadge}</span> : null}
            {entry.locked ? <span className="chip worktrees-row__badge">{STRINGS.worktrees.lockedBadge}</span> : null}
            {missing ? <span className="chip worktrees-row__badge worktrees-row__badge--missing">{STRINGS.worktrees.missingBadge}</span> : null}
            <span className="chip worktrees-row__badge">{entry.main ? STRINGS.worktrees.mainBadge : STRINGS.worktrees.linkedBadge}</span>
          </span>
        </span>
        <span className="worktrees-row__path">{entry.path}</span>
      </button>
    </li>
  );
}
