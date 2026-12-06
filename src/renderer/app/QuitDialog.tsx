import { useEffect, useId, useState } from 'react';
import { Modal } from '../ui/Dialog';
import { APP_NAME } from '../status/CursorHooksConsentDialog';
import type { QuitChoice, QuitRequest, QuitResult } from '../../shared/lifecycle';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';

type Failure = { failed: number; total: number; reason: string };

// The Quit dialog (007). The main process opens it when the app is asked to quit with live sessions. "Cancel" and Esc
// keep the app running with every session untouched. "End all sessions" has no second confirmation.
export function QuitDialog() {
  const [request, setRequest] = useState<QuitRequest | null>(null);
  const [busy, setBusy] = useState<QuitChoice | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);

  const textId = useId();

  useEffect(() => {
    const show = (next: QuitRequest) => {
      setRequest(next);
      setBusy(null);
      setFailure(null);
    };
    // A quit asked for while no window was open: this window was opened to ask.
    window.seh.app.pendingQuit().then(
      (waiting) => {
        if (waiting !== null) show(waiting);
      },
      () => undefined,
    );
    return window.seh.app.onQuitRequest(show);
  }, []);

  if (request === null) return null;
  const n = request.live;
  const noun = n === 1 ? 'session' : 'sessions';

  function choose(choice: QuitChoice) {
    setBusy(choice);
    setFailure(null);
    window.seh.app
      .quitChoice(choice)
      .then((result: QuitResult) => {
        if (result.ok) return; // the app quits; the window goes with it
        setFailure({ failed: result.failed, total: result.total, reason: result.reason });
        setBusy(null);
      })
      .catch((err: unknown) => {
        setFailure({ failed: n, total: n, reason: err instanceof Error ? err.message : 'The app could not quit.' });
        setBusy(null);
      });
  }

  function cancel() {
    setRequest(null);
  }

  const progress =
    busy === 'leave' ? 'Leaving sessions in background…' : busy === 'endAll' ? `Ending ${n} ${noun}…` : null;

  return (
    <Modal title={`Quit ${APP_NAME}?`} onClose={cancel} busy={busy !== null} describedBy={textId} wide>
      <div id={textId}>
        <p>{`${n} ${noun} running.`}</p>
        <p>Leave sessions in background: sessions keep running; open the app again to continue.</p>
        <p>{`End all sessions: stops all ${n} ${noun}. Their output stays readable (read-only).`}</p>
      </div>
      {failure !== null ? (
        <Banner tone="error" role="alert">
          <p>{`Could not end ${failure.failed} of ${failure.total} sessions. ${failure.reason}`}</p>
          <Button type="button" onPress={() => choose('endAll')} isDisabled={busy !== null}>
            Try again
          </Button>
        </Banner>
      ) : null}
      {progress !== null ? <p role="status">{progress}</p> : null}
      <div className="dialog-actions">
        <Button className="dialog-cancel" type="button" onPress={cancel} isDisabled={busy !== null}>
          Cancel
        </Button>
        <Button type="button" className="destructive" onPress={() => choose('endAll')} isDisabled={busy !== null}>
          End all sessions
        </Button>
        <Button
          type="button"
          className="primary"
          autoFocus
          onPress={() => choose('leave')}
          isDisabled={busy !== null}
          aria-busy={busy !== null}
        >
          Leave sessions in background
        </Button>
      </div>
    </Modal>
  );
}
