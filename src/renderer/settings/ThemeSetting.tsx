import { useEffect, useRef, useState } from 'react';
import { THEME_CHOICES, THEME_KEY, parseThemeChoice, type ThemeChoice } from '../../shared/theme';
import { Banner } from '../ui/Banner';

export const THEME_SAVE_ERROR = 'Could not save this setting. Try again.';

const LABEL: Record<ThemeChoice, string> = { system: 'System', light: 'Light', dark: 'Dark' };

export function ThemeReadError({ reason, onRetry }: { reason: string; onRetry(): void }) {
  return (
    <Banner tone="error" role="alert">
      <p>{`Could not read this setting. ${reason}`}</p>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </Banner>
  );
}

// Settings > General > Appearance (017): three native radios, applied and saved on a click. The main process applies
// the saved value (nativeTheme), and the page follows it; a failed save restores the previous choice.
export function ThemeSetting() {
  // null while loading and after a failed read: the control is disabled with nothing checked, so no guess is shown.
  const [choice, setChoice] = useState<ThemeChoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const saved = useRef<ThemeChoice>('system');
  const latest = useRef(0);

  useEffect(() => {
    let live = true;
    window.seh.settings.get(THEME_KEY, 'system').then(
      (value) => {
        if (!live) return;
        saved.current = parseThemeChoice(value);
        setChoice(saved.current);
      },
      (err: unknown) => {
        if (!live) return;
        setReadError(err instanceof Error ? err.message : String(err));
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  function pick(next: ThemeChoice) {
    const request = ++latest.current;
    setChoice(next);
    setError(null);
    window.seh.settings.set(THEME_KEY, next).then(
      () => {
        saved.current = next;
      },
      () => {
        // An earlier save that fails after a newer choice changes nothing on screen.
        if (request !== latest.current) return;
        setChoice(saved.current);
        setError(THEME_SAVE_ERROR);
      },
    );
  }

  return (
    <section aria-labelledby="appearance-heading" className="card">
      <h3 id="appearance-heading">Appearance</h3>
      <fieldset className="segmented-field" disabled={choice === null} aria-describedby={error !== null ? 'theme-help theme-error' : 'theme-help'}>
        <legend>Theme</legend>
        <div className="segmented">
          {THEME_CHOICES.map((value) => (
            <label key={value} className="segmented__item">
              <input type="radio" name="theme" value={value} checked={choice === value} onChange={() => pick(value)} />
              <span>{LABEL[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p id="theme-help" className="help">
        System follows your computer&apos;s appearance.
      </p>
      {readError !== null ? (
        <ThemeReadError
          reason={readError}
          onRetry={() => {
            setReadError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
      {error !== null ? (
        <p id="theme-error" className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
