import { useEffect, useState } from 'react';
import type { StartupReportDto } from '../../shared/lifecycle';
import { useToasts } from '../ui/Toasts';
import { Button } from '../ui/Button';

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
  const toasts = useToasts();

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

  const unreachable = report?.unreachable ?? null;
  const restored = report?.restored ?? null;

  function retry() {
    setRetrying(true);
    window.seh.app
      .retryStartupReport()
      .catch(() => undefined)
      .finally(() => setRetrying(false));
  }

  // The check failed: a toast with Retry until the check succeeds (it shows "Checking…" while the retry runs).
  useEffect(() => {
    if (unreachable === null) return;
    const key = toasts.add({ text: `Could not check background sessions. ${unreachable}`, retry, retryLabel: retrying ? 'Checking…' : undefined });
    return () => toasts.close(key);
    // retry is recreated each render; the toast is replaced when the failure text or the retry state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreachable, retrying]);

  // The restore notice is information only: it leaves on its own (8 s), and the startup report is dismissed with it.
  useEffect(() => {
    if (restored === null) return;
    const key = toasts.add(
      { text: restoredText(restored.restored, restored.ended), dismiss: { label: 'Dismiss', run: () => void window.seh.app.dismissStartupReport() } },
      { timeoutMs: RESTORED_NOTICE_MS },
    );
    const timer = window.setTimeout(() => void window.seh.app.dismissStartupReport(), RESTORED_NOTICE_MS);
    return () => {
      window.clearTimeout(timer);
      toasts.close(key);
    };
    // The notice is keyed by its numbers; a new report with the same numbers keeps the current notice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored?.restored, restored?.ended]);

  return null;
}
