import { useMemo, useState } from 'react';
import type { WorktreeEntryDto } from '../../shared/worktrees';
import type { ShellScopeDto } from '../../shared/api';
import { shellChannel, TerminalView, type TerminalChannel } from '../terminal/TerminalView';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { STRINGS } from '../projects/strings';
import { shellScopeKey } from '../../shared/shellScope';
import { ChosenWorktreeNote, ForeignWorktreeBar, WorktreeSelect } from '../worktrees/WorktreeSelect';
import type { SehPick } from '../seh/sehPick';
import { TerminalWorktrees } from './TerminalWorktrees';

// Message without the IPC wrapper Electron adds to a rejected invoke.
function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
}

// The shell's content (029 D6–D8): the terminal, the start status, the start failure with its action, and the exit
// banner. The bar and the pane frame belong to SidePane. A start that fails draws no terminal.
// The Terminal's worktree (061): a session's terminal can show a worktree's own shell, chosen with the select; each choice is
// a new shell in that worktree (its own tmux session), and the session's shell stays as it was.
export function ShellPanel({
  scope,
  name,
  screenReaderMode,
  onHide,
  worktree = null,
  onWorktreeChange,
  vanished = false,
  onWorktreeVanished,
  keepFocus = false,
  onAttached,
  seh = null,
  worktreeProject = null,
}: {
  scope: ShellScopeDto;
  name: string;
  screenReaderMode: boolean;
  onHide(): void;
  worktree?: string | null;
  onWorktreeChange?(path: string | null, project?: string | null): void;
  vanished?: boolean;
  onWorktreeVanished?(): void;
  // The terminal attaches without taking focus (091); `onAttached` says that decision has been made.
  keepFocus?: boolean;
  onAttached?(): void;
  // A session in a seh directory (113): the select lists every project's worktrees, and the chosen one names its project.
  seh?: SehPick;
  worktreeProject?: string | null;
}) {
  const target: ShellScopeDto = { kind: scope.kind, id: scope.id, worktree, ...(worktree !== null && worktreeProject !== null ? { project: worktreeProject } : {}) };
  const [attempt, setAttempt] = useState(0);
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // The chosen worktree's entry, for the branch in the note below the select (061).
  const [viewEntry, setViewEntry] = useState<WorktreeEntryDto | null>(null);
  const key = shellScopeKey(target);
  const viewKey = `${key}#${attempt}`;
  // A new worktree is a new shell: the previous shell's exit, start and failure state do not carry over. Reset during render,
  // so the terminal's own start (its child effect) is not undone.
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    setExitCode(null);
    setStarted(false);
    setFailure(null);
    setViewEntry(null);
  }

  // The shell channel reports its start: the status line goes when it attaches, the banner when it fails.
  const channel: TerminalChannel = useMemo(() => {
    const base = shellChannel(target);
    return {
      ...base,
      open: (cols, rows) =>
        base.open(cols, rows).then(
          (result) => {
            setStarted(true);
            return result;
          },
          (err: unknown) => {
            setFailure(reasonOf(err));
            throw err;
          },
        ),
    };
    // The attempt is part of the key: a retry gets a fresh channel and a fresh start.
  }, [key, attempt]);

  function retry() {
    setExitCode(null);
    setStarted(false);
    setFailure(null);
    setAttempt((n) => n + 1);
  }

  return (
    <>
      {scope.kind === 'session' && seh === null && onWorktreeChange !== undefined && onWorktreeVanished !== undefined ? (
        <WorktreeSelect
          scope={{ kind: scope.kind, id: scope.id }}
          value={worktree}
          onChange={onWorktreeChange}
          onResolved={setViewEntry}
          vanishedNotice={vanished}
          onVanished={onWorktreeVanished}
        />
      ) : null}
      {scope.kind === 'session' && seh?.state === 'ready' && onWorktreeChange !== undefined && onWorktreeVanished !== undefined ? (
        <TerminalWorktrees
          scope={{ kind: scope.kind, id: scope.id }}
          names={seh.names}
          value={worktree}
          project={worktreeProject}
          onChange={onWorktreeChange}
          vanishedNotice={vanished}
          onVanished={onWorktreeVanished}
          nearest={seh.nearest}
          shown={seh.project}
          signal={seh.signal}
        />
      ) : null}
      {/* Without a usable registry there is no list; a shell in another worktree still leads back. */}
      {seh?.state === 'registry' && worktree !== null && onWorktreeChange !== undefined ? <ForeignWorktreeBar branch={worktree} text={STRINGS.worktreeView.viewingPath(worktree)} onBack={() => onWorktreeChange(null)} /> : null}
      {scope.kind === 'session' && seh === null && onWorktreeChange !== undefined ? (
        <ChosenWorktreeNote worktree={worktree} entry={viewEntry} onBack={() => onWorktreeChange(null)} />
      ) : null}
      {failure !== null ? (
        <Banner tone="error" role="alert">
          <span>{STRINGS.shell.failed(failure)}</span>
          {failure.includes('no longer exists') ? (
            <Button type="button" className="compact" onPress={onHide}>
              {STRINGS.shell.hide}
            </Button>
          ) : (
            <Button type="button" className="compact" onPress={retry}>
              {STRINGS.shell.tryAgain}
            </Button>
          )}
        </Banner>
      ) : null}
      {failure === null && !started ? (
        <p role="status" className="shell-panel__starting">
          {STRINGS.shell.starting}
        </p>
      ) : null}
      {exitCode !== null ? (
        <Banner role="status">
          <span>{`${STRINGS.shell.exited} (${exitCode}).`}</span>
          <Button type="button" className="compact" onPress={retry}>
            {STRINGS.shell.startNew}
          </Button>
        </Banner>
      ) : null}
      {failure === null ? (
        <div className="shell-panel__terminal">
          <TerminalView
            key={viewKey}
            sessionId={viewKey}
            channel={channel}
            name={name}
            screenReaderMode={screenReaderMode}
            readOnly={exitCode !== null}
            // Shells have no focus target outside their bar and no history search (029): both are left as no-ops.
            onBack={onHide}
            onFocusBar={() => undefined}
            onSearch={() => undefined}
            onExited={setExitCode}
            keepFocus={keepFocus}
            onAttached={onAttached}
          />
        </div>
      ) : null}
    </>
  );
}
