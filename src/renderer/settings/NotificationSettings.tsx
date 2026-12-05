import { useCallback, useEffect, useState } from 'react';
import { APP_DISPLAY_NAME, NOTIFY_KEYS, type NotifiedStatus, type TestNotificationResultDto } from '../../shared/notifications';
import { isMacPlatform } from '../terminal/chords';
import { Banner } from '../ui/Banner';

const CHOICES: { status: NotifiedStatus; label: string; help: string }[] = [
  { status: 'needs_input', label: 'Needs input', help: 'An agent is waiting for your answer or approval.' },
  { status: 'idle', label: 'Idle', help: 'An agent finished and is ready for your next prompt.' },
  { status: 'error', label: 'Error', help: 'An agent reported an error.' },
];

type Values = Record<NotifiedStatus, boolean>;

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready' };

export const SAVE_FAILED = 'Could not save this setting. Try again.';
export const ALL_OFF = 'All notifications are off. The badge and the tray still update.';

export function allOffText(values: Values): string {
  return values.needs_input || values.idle || values.error ? '' : ALL_OFF;
}

export function testResultText(result: TestNotificationResultDto): string {
  return result.ok ? 'Test notification sent.' : result.message;
}

// Settings > Notifications (012): which statuses notify, a test, and the banner when the system refuses.
export function NotificationSettings() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [values, setValues] = useState<Values>({ needs_input: true, idle: true, error: true });
  const [saveError, setSaveError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testText, setTestText] = useState('');

  const read = useCallback(() => {
    setLoad({ state: 'loading' });
    Promise.all(CHOICES.map((c) => window.seh.settings.get(NOTIFY_KEYS[c.status], true))).then(
      ([needsInput, idle, error]) => {
        setValues({ needs_input: needsInput !== false, idle: idle !== false, error: error !== false });
        setLoad({ state: 'ready' });
      },
      (err: unknown) => setLoad({ state: 'error', message: err instanceof Error ? err.message : 'Try again.' }),
    );
  }, []);

  useEffect(() => read(), [read]);

  useEffect(() => {
    let active = true;
    const readState = () => {
      window.seh.notifications.state().then(
        (state) => {
          if (active) setFailed(state.failed);
        },
        () => undefined,
      );
    };
    const off = window.seh.notifications.onStateChanged(readState);
    readState();
    return () => {
      active = false;
      off();
    };
  }, []);

  // Saved at once; on failure the box reverts.
  function toggle(status: NotifiedStatus, next: boolean) {
    setValues((v) => ({ ...v, [status]: next }));
    setSaveError(null);
    window.seh.settings.set(NOTIFY_KEYS[status], next).catch(() => {
      setValues((v) => ({ ...v, [status]: !next }));
      setSaveError(SAVE_FAILED);
    });
  }

  function sendTest() {
    setTesting(true);
    setTestText('');
    window.seh.notifications
      .test()
      .then(
        (result) => setTestText(testResultText(result)),
        () => setTestText('Could not send the test notification.'),
      )
      .finally(() => setTesting(false));
  }

  const loading = load.state === 'loading';
  return (
    <section aria-labelledby="notifications-heading" className="notification-settings">
      <h2 id="notifications-heading">Notifications</h2>
      <div role="status">
        {failed && isMacPlatform() ? (
          <Banner>
            <span>{`macOS is not allowing notifications from ${APP_DISPLAY_NAME}. Turn them on in System Settings > Notifications.`}</span>{' '}
            <button type="button" onClick={() => void window.seh.notifications.openSystemSettings().catch(() => undefined)}>
              Open System Settings
            </button>
          </Banner>
        ) : null}
      </div>
      {load.state === 'error' ? (
        <Banner tone="error" role="alert">
          <span>{`Could not load notification settings. ${load.message}`}</span>{' '}
          <button type="button" onClick={read}>
            Retry
          </button>
        </Banner>
      ) : (
        <>
          <div className="card">
          {/* Nothing is shown as chosen before the stored values are read. */}
          <fieldset disabled={loading} aria-busy={loading}>
            <legend>Notify me when a session needs me</legend>
            {CHOICES.map((c) => (
              <div key={c.status}>
                <label>
                  <input
                    type="checkbox"
                    checked={!loading && values[c.status]}
                    aria-describedby={`notify-${c.status}-help`}
                    onChange={(e) => toggle(c.status, e.target.checked)}
                  />{' '}
                  {c.label}
                </label>
                <p id={`notify-${c.status}-help`} className="help">
                  {c.help}
                </p>
              </div>
            ))}
          </fieldset>
          <p className="help">
            Notifications appear only for sessions you are not looking at. The badge and the tray icon are always on and do not
            depend on these settings.
          </p>
          {saveError !== null ? (
            <Banner tone="error" role="alert">
              {saveError}
            </Banner>
          ) : null}
          <p role="status">{loading ? '' : allOffText(values)}</p>
          </div>
          <div className="card">
          <button type="button" onClick={sendTest} disabled={loading || testing} aria-busy={testing}>
            Send test notification
          </button>
          <p role="status">{testText}</p>
          </div>
        </>
      )}
    </section>
  );
}
