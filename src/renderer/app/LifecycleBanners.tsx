import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { StartupReportDto } from '../../shared/lifecycle';
import { Banner } from '../ui/Banner';
import { useToastPause, useToastTarget } from '../ui/ToastRegion';

export function restoredText(restored: number, ended: number): string {
  const first = `Restored ${restored} ${restored === 1 ? 'session' : 'sessions'}.`;
  return ended > 0 ? `${first} ${ended} ended while the app was closed.` : first;
}

// The restore notice is only information, so it leaves on its own; longer than a toast, as it appears during startup.
export const RESTORED_NOTICE_MS = 8000;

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

  const restored = report?.restored != null;
  // The restored notice leaves on its own unless the pointer or focus is on it (020 D7).
  const pause = useToastPause(Boolean(report?.restored || report?.unreachable));
  const target = useToastTarget();
  useEffect(() => {
    if (!restored || pause.paused) return;
    const timer = window.setTimeout(() => void window.seh.app.dismissStartupReport(), RESTORED_NOTICE_MS);
    return () => window.clearTimeout(timer);
  }, [restored, pause.paused]);

  function retry() {
    setRetrying(true);
    window.seh.app
      .retryStartupReport()
      .catch(() => undefined)
      .finally(() => setRetrying(false));
  }

  if (!target) return null;
  return createPortal(
    <div role="status" className="toast-stack" {...pause.bind}>
      {report?.unreachable ? (
        <Banner className="toast" role="alert">
          <span>{`Could not check background sessions. ${report.unreachable}`}</span>{' '}
          <button type="button" onClick={retry} disabled={retrying} aria-busy={retrying}>
            {retrying ? 'Checking…' : 'Retry'}
          </button>
        </Banner>
      ) : null}
      {report?.restored ? (
        <Banner className="toast">
          <span>{restoredText(report.restored.restored, report.restored.ended)}</span>{' '}
          <button type="button" onClick={() => void window.seh.app.dismissStartupReport()}>
            Dismiss
          </button>
        </Banner>
      ) : null}
    </div>,
    target,
  );
}
