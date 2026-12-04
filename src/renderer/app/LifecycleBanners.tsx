import { useEffect, useState } from 'react';
import type { StartupReportDto } from '../../shared/lifecycle';

export function restoredText(restored: number, ended: number): string {
  const first = `Restored ${restored} ${restored === 1 ? 'session' : 'sessions'}.`;
  return ended > 0 ? `${first} ${ended} ended while the app was closed.` : first;
}

// Background sessions after an app start (007): what was restored, or that tmux could not be checked.
export function LifecycleBanners() {
  const [report, setReport] = useState<StartupReportDto | null>(null);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    let active = true;
    const read = () => {
      window.seh.app.startupReport().then(
        (value) => {
          if (active) setReport(value);
        },
        () => undefined,
      );
    };
    const off = window.seh.app.onStartupReportChanged(read);
    read();
    return () => {
      active = false;
      off();
    };
  }, []);

  function retry() {
    setRetrying(true);
    window.seh.app
      .retryStartupReport()
      .catch(() => undefined)
      .finally(() => setRetrying(false));
  }

  return (
    <div role="status">
      {report?.unreachable ? (
        <div className="banner">
          <span>{`Could not check background sessions. ${report.unreachable}`}</span>{' '}
          <button type="button" onClick={retry} disabled={retrying} aria-busy={retrying}>
            {retrying ? 'Checking…' : 'Retry'}
          </button>
        </div>
      ) : null}
      {report?.restored ? (
        <div className="banner">
          <span>{restoredText(report.restored.restored, report.restored.ended)}</span>{' '}
          <button type="button" onClick={() => void window.seh.app.dismissStartupReport()}>
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}
