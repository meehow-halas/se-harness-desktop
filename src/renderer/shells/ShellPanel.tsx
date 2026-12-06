import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { shellChannel, TerminalView, type TerminalChannel } from '../terminal/TerminalView';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { STRINGS } from '../projects/strings';

// Message without the IPC wrapper Electron adds to a rejected invoke.
function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
}

// The docked panel's height (D1): about 35% of the session view, moved with the arrow keys.
const DEFAULT_PCT = 35;
const MIN_PCT = 15;
const MAX_PCT = 70;
const STEP_PCT = 5;

export function clampShellHeight(pct: number): number {
  return Math.min(MAX_PCT, Math.max(MIN_PCT, pct));
}

// The in-app shell (029): the same terminal as a session, with a bar on top. Docked under a session's terminal, or
// full-body for a workspace or project. Hide keeps the shell running; an exited shell stays read-only until a new one
// is started. A start that fails shows the reason with Try again (D6, D7); no terminal is drawn then.
export function ShellPanel({
  scope,
  name,
  docked,
  hideLabel,
  screenReaderMode,
  onHide,
}: {
  scope: ShellScopeDto;
  name: string;
  docked: boolean;
  hideLabel: string;
  screenReaderMode: boolean;
  onHide(): void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [heightPct, setHeightPct] = useState(DEFAULT_PCT);
  const panelRef = useRef<HTMLElement | null>(null);
  const key = `${scope.kind}:${scope.id}`;
  const viewKey = `${key}#${attempt}`;

  // The shell channel reports its start: the status line goes when it attaches, the banner when it fails.
  const channel: TerminalChannel = useMemo(() => {
    const base = shellChannel(scope);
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
  }, [scope.kind, scope.id, attempt]);

  function retry() {
    setExitCode(null);
    setStarted(false);
    setFailure(null);
    setAttempt((n) => n + 1);
  }

  // Arrow keys move the splitter (D10); the panel keeps its height while the session terminal shrinks to fit.
  function onSplitterKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    setHeightPct((pct) => clampShellHeight(pct + (e.key === 'ArrowUp' ? STEP_PCT : -STEP_PCT)));
  }

  return (
    <section
      ref={panelRef}
      className={docked ? 'shell-panel shell-panel--docked' : 'shell-panel shell-panel--full'}
      style={docked ? { flexBasis: `${heightPct}%` } : undefined}
      aria-label={STRINGS.shell.region(name)}
    >
      {docked ? (
        <div
          className="shell-splitter"
          role="separator"
          aria-orientation="horizontal"
          aria-label={STRINGS.shell.resize}
          aria-valuemin={MIN_PCT}
          aria-valuemax={MAX_PCT}
          aria-valuenow={heightPct}
          tabIndex={0}
          onKeyDown={onSplitterKey}
        />
      ) : null}
      <div className="shell-panel__bar">
        <span className="shell-panel__title">{STRINGS.shell.title}</span>
        <span className="shell-panel__name">{name}</span>
        <span className="shell-panel__spacer" />
        <Button type="button" className="ghost compact" onPress={onHide}>
          {hideLabel}
        </Button>
      </div>
      {failure !== null ? (
        <Banner tone="error" role="alert">
          <span>{STRINGS.shell.failed(failure)}</span>
          {failure.includes('no longer exists') ? (
            <Button type="button" className="compact" onPress={onHide}>
              {hideLabel}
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
          />
        </div>
      ) : null}
    </section>
  );
}
