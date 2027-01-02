import { useEffect, useRef, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { shortHead, type WorktreeEntryDto, type WorktreesSnapshotDto } from '../../shared/worktrees';
import { heldWorktrees, worktreesKey } from '../heldContents';
import { countOf } from '../projects/reasonOf';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { SkeletonRows } from '../ui/Skeleton';
import { useKeptFocus } from '../ui/useKeptFocus';
import { activateEntry, isActivatable } from './worktreeRows';
import { Menu, useMenu, type MenuItem, type MenuState } from '../ui/Menu';
import { ProjectSelect, SehNamedNotice, SehRegistryState, takeRepoAnnouncement, takeShownAnnouncement, type SehPick } from '../seh/sehPick';

// The Worktrees pane (051): the git worktrees of the session's repository, read-only. The list is read when the pane is
// shown and on Refresh (no watcher). A reload keeps the list on screen; a failed reload puts an error banner above it.
export function WorktreesPanel(props: Parameters<typeof WorktreesPanelBody>[0]) {
  const { seh = null, scope } = props;
  if (seh?.state === 'loading' || seh?.state === 'registry') {
    return (
      <div className="worktrees-panel" data-seh-view={`${scope.kind}:${scope.id}`}>
        {seh.state === 'loading' ? (
          <div role="status" className="worktrees-panel__state">
            <p>{STRINGS.worktrees.loading}</p>
            <SkeletonRows count={3} label={STRINGS.worktrees.loading} status={null} />
          </div>
        ) : (
          <SehRegistryState pick={seh} />
        )}
      </div>
    );
  }
  // Another session or project is another list.
  return <WorktreesPanelBody key={worktreesKey(scope)} {...props} />;
}

function WorktreesPanelBody({
  scope,
  seh = null,
  onChoose,
  onOpenInTerminal,
  onOpenView,
}: {
  scope: ShellScopeDto;
  // A row click or Enter: the owner chooses the row's worktree for the session and opens its terminal (061).
  onChoose(entry: WorktreeEntryDto): void;
  onOpenInTerminal(directory: string): void;
  // The row's Files / Changes action (061): the owner switches the side pane and selects the row's worktree.
  onOpenView?(kind: 'files' | 'changes', entry: WorktreeEntryDto): void;
  // A view in a seh directory (113): the scope then names the shown project.
  seh?: SehPick;
}) {
  const pick = seh?.state === 'ready' ? seh : null;
  const view = `${scope.kind}:${scope.id}`;
  const [announce, setAnnounce] = useState('');
  // The last list of this view is shown at once (137).
  const [snap, setSnap] = useState<WorktreesSnapshotDto | null>(() => heldWorktrees.get(worktreesKey(scope)) ?? null);
  // The first read behind a held list shows no sign of itself.
  const quiet = useRef(snap !== null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const runSeq = useRef(0);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useKeptFocus(panelRef);
  const refreshButton = useRef<HTMLButtonElement | null>(null);
  // One menu for the pane's rows (061, D6/D7): right-click, the menu key, Shift+F10 or the row's trigger.
  const menu = useMenu();
  const [menuEntry, setMenuEntry] = useState<WorktreeEntryDto | null>(null);
  // The entry a closed menu was opened for is dropped, so a later refresh never shows its items for a stale row.
  useEffect(() => {
    if (!menu.isOpen) setMenuEntry(null);
  }, [menu.isOpen]);

  // The row's menu (061): Files and Changes (when the owner can show them) and Open in terminal. For a missing row all
  // three are disabled with the same reason (the menu's hint is its accessible description).
  function rowItems(entry: WorktreeEntryDto): MenuItem[] {
    const missing = !isActivatable(entry);
    // The reason is visible text under each disabled item (detail) and also the accessible hint.
    const hint = missing ? STRINGS.worktreeView.rowMissingReason : undefined;
    const items: MenuItem[] = [];
    if (onOpenView !== undefined) {
      items.push({ key: 'files', menuKey: 'F', label: STRINGS.worktreeView.rowFiles, disabled: missing, hint, detail: hint, onSelect: () => onOpenView('files', entry) });
      items.push({ key: 'changes', menuKey: 'C', label: STRINGS.worktreeView.rowChanges, disabled: missing, hint, detail: hint, onSelect: () => onOpenView('changes', entry) });
    }
    items.push({ key: 'terminal', menuKey: 'T', label: STRINGS.worktreeView.openInTerminal, disabled: missing, hint, detail: hint, onSelect: () => onOpenInTerminal(entry.path) });
    return items;
  }

  async function run(): Promise<void> {
    const seq = ++runSeq.current;
    if (!quiet.current) setBusy(true);
    quiet.current = false;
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
    const switched = takeShownAnnouncement(view);
    if (switched !== null) {
      const plain = next?.state === 'project-plain' ? ` ${STRINGS.tasks.sehNoRepoWorktrees(scope.project ?? '')}` : '';
      setAnnounce(errored ? STRINGS.worktrees.readError : plain === '' ? switched : `${switched}.${plain}`);
    }
    // A repository that came or went (124), said with the list that shows it.
    const change = takeRepoAnnouncement(view, scope.project, null, { state: next?.state });
    if (change !== null) setAnnounce(change.has ? STRINGS.worktreeView.repositoryAdded(change.project) : STRINGS.tasks.sehNoRepoWorktrees(change.project));
    if (next !== null) {
      heldWorktrees.set(worktreesKey(scope), next);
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
  }, [scope.kind, scope.id, scope.project, pick?.signal]);

  // Retry leaves the DOM when the banner goes; focus then returns to Refresh so the keyboard position is kept.
  async function retry(): Promise<void> {
    if (busy) return;
    await run();
    refreshButton.current?.focus();
  }

  const entries = snap !== null && snap.state === 'ok' ? snap.entries : [];
  const countText = snap !== null && snap.state === 'ok' ? countOf(entries.length, 'worktree', 'worktrees') : '';

  const problem = snap?.problem;
  const count = <span className="worktrees-panel__count">{countText}</span>;
  const refresh = (
    <Button
      ref={refreshButton}
      iconOnly
      compact
      aria-label={STRINGS.worktrees.refresh}
      title={STRINGS.worktrees.refresh}
      aria-disabled={busy}
      aria-busy={busy}
      onPress={() => {
        if (!busy) void run();
      }}
    >
      <Icon name="refresh" />
    </Button>
  );

  return (
    <div ref={panelRef} className="worktrees-panel" data-seh-view={view}>
      {pick !== null ? (
        <header className="worktrees-panel__head seh-head seh-head--bar">
          <div className="seh-head__row">
            <div className="seh-head__selects">
              <ProjectSelect view={view} pick={pick} />
            </div>
            {count}
            {refresh}
          </div>
          <SehNamedNotice pick={seh} />
          <span role="status" aria-live="polite" className="visually-hidden">
            {announce}
          </span>
        </header>
      ) : snap?.state === 'seh-dir' ? null : (
        // A seh directory's own repository has no count and no Refresh (110).
        <header className="worktrees-panel__head">
          {count}
          <span className="worktrees-panel__spacer" />
          {refresh}
        </header>
      )}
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
        {snap !== null && snap.state === 'seh-dir' ? (
          <div role="status" className="worktrees-panel__state">
            <p>{STRINGS.worktrees.sehDirGit}</p>
          </div>
        ) : null}
        {problem !== undefined ? (
          <div role="status" className="worktrees-panel__state">
            <p>{STRINGS.tasks.sehDirectoryError(problem)}</p>
          </div>
        ) : null}
        {snap !== null && snap.state === 'project-plain' ? (
          <div className="worktrees-panel__state">
            <p>{STRINGS.tasks.sehNoRepoWorktrees(scope.project ?? '')}</p>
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
              <WorktreeRow
                key={entry.path}
                entry={entry}
                onActivate={() => activateEntry(entry, onChoose)}
                menu={menu}
                setMenuEntry={setMenuEntry}
              />
            ))}
          </ul>
        ) : null}
      </div>
      {menuEntry !== null ? <Menu menu={menu} label={STRINGS.worktreeView.menuLabel} items={rowItems(menuEntry)} /> : null}
    </div>
  );
}

// One row (061): the record is one line, a native button (click = Open in terminal), and a sibling "..." trigger that opens
// the row menu. Right-click and the menu key / Shift+F10 on the row open the same menu. Chips keep their meaning and sit
// at the right, before the trigger, so the column of triggers lines up across rows.
function WorktreeRow({
  entry,
  onActivate,
  menu,
  setMenuEntry,
}: {
  entry: WorktreeEntryDto;
  onActivate(): void;
  menu: MenuState;
  setMenuEntry(entry: WorktreeEntryDto): void;
}) {
  const missing = !isActivatable(entry);
  const branch = entry.branch ?? STRINGS.worktrees.detached(shortHead(entry.head));
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  // The record (061, reusable pattern): the box is the <li>; the record button and the trigger are siblings inside it.
  // Line 1 is the branch and the chips, line 2 the path (or "Path not found" for a missing worktree).
  const pathLine = missing ? STRINGS.worktreeView.pathNotFound : entry.path;
  const clickTitle = missing ? `${entry.path} — ${STRINGS.worktreeView.rowMissingReason}` : `${entry.path} — ${STRINGS.worktreeView.rowOpenHint}`;
  return (
    <li className="record" data-current={entry.current ? 'true' : undefined} data-missing={missing ? 'true' : undefined}>
      <Button
        className="record__main"
        aria-disabled={missing}
        title={clickTitle}
        onPress={() => {
          if (!missing) onActivate();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuEntry(entry);
          menu.openAtPoint(e.clientX, e.clientY, e.currentTarget);
        }}
        onKeyDown={(e) => {
          // The menu key or Shift+F10 opens the same menu on the focused record; other keys are not handled here.
          if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
          e.preventDefault();
          setMenuEntry(entry);
          menu.openAtElement(e.currentTarget);
        }}
      >
        <span className="record__line">
          <span className="record__title">{branch}</span>
          <span className="record__chips">
            {entry.current ? <span className="chip">{STRINGS.worktrees.currentBadge}</span> : null}
            {entry.locked ? <span className="chip">{STRINGS.worktrees.lockedBadge}</span> : null}
            {missing ? <span className="chip record__chip--missing">{STRINGS.worktrees.missingBadge}</span> : null}
            <span className="chip">{entry.main ? STRINGS.worktrees.mainBadge : STRINGS.worktrees.linkedBadge}</span>
          </span>
        </span>
        <span className="record__meta">{pathLine}</span>
      </Button>
      <Button
        ref={triggerRef}
        iconOnly
        compact
        className="record__trigger"
        aria-label={`${STRINGS.worktreeView.rowMenu}: ${branch}`}
        aria-haspopup="menu"
        aria-expanded={menu.isOpen && menu.anchor?.returnTo === triggerRef.current}
        onPress={() => {
          const trigger = triggerRef.current;
          if (!trigger) return;
          setMenuEntry(entry);
          menu.toggleFrom(trigger);
        }}
      >
        <Icon name="more" />
      </Button>
    </li>
  );
}
