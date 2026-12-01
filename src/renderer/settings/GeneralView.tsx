import { useEffect, useState } from 'react';
import { SCREEN_READER_KEY } from '../terminal/screenReader';

type Load =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; toggleOn: boolean; osReports: boolean };

export function GeneralView() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([window.seh.app.accessibilityEnabled(), window.seh.settings.get(SCREEN_READER_KEY, false)])
      .then(([osReports, stored]) => {
        if (!cancelled) setLoad({ state: 'ready', toggleOn: stored === true, osReports });
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoad({ state: 'error', message: err instanceof Error ? err.message : 'Settings could not be read.' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function onToggle(next: boolean) {
    if (load.state !== 'ready') return;
    const previous = load.toggleOn;
    setLoad({ ...load, toggleOn: next });
    setSaveError(null);
    window.seh.settings.set(SCREEN_READER_KEY, next).catch((err: unknown) => {
      setLoad((current) => (current.state === 'ready' ? { ...current, toggleOn: previous } : current));
      setSaveError(err instanceof Error ? err.message : 'The setting could not be saved.');
    });
  }

  return (
    <section aria-labelledby="general-heading">
      <h2 id="general-heading">General</h2>
      {load.state === 'loading' ? <p>Loading…</p> : null}
      {load.state === 'error' ? (
        <div className="banner" role="alert">
          Settings could not be read. {load.message}
        </div>
      ) : null}
      {load.state === 'ready' ? (
        <>
          <label>
            <input type="checkbox" checked={load.toggleOn} onChange={(e) => onToggle(e.target.checked)} /> Screen reader mode for terminals
          </label>
          <p className="help">
            {load.osReports
              ? 'Your system reports assistive technology, so screen reader mode is on whatever this setting says.'
              : 'Turn this on if you use a screen reader and your system does not report it.'}
          </p>
          {saveError !== null ? (
            <div className="banner" role="alert">
              {saveError}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
