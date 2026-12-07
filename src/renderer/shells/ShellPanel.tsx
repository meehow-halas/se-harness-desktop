import { useMemo, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { shellChannel, TerminalView, type TerminalChannel } from '../terminal/TerminalView';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { STRINGS } from '../projects/strings';

// Message without the IPC wrapper Electron adds to a rejected invoke.
function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
}

// The shell's content (029 D6–D8): the terminal, the start status, the start failure with its action, and the exit
// banner. The bar and the pane frame belong to SidePane. A start that fails draws no terminal.
export function ShellPanel({
  scope,
  name,
  screenReaderMode,
  onHide,
}: {
  scope: ShellScopeDto;
  name: string;
  screenReaderMode: boolean;
  onHide(): void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [started, setStarted] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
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

  return (
    <>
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
          />
        </div>
      ) : null}
    </>
  );
}
