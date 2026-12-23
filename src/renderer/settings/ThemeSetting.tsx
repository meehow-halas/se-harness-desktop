import { useEffect, useRef, useState } from 'react';
import { THEME_CHOICES, THEME_KEY, parseThemeChoice, type ThemeChoice } from '../../shared/theme';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/Forms';

export const THEME_SAVE_ERROR = 'Could not save this setting. Try again.';

const LABEL: Record<ThemeChoice, string> = { system: 'System', light: 'Light', dark: 'Dark' };

// `retryLabel` names the button where one card can show more than one of these (094).
export function ThemeReadError({ reason, onRetry, retryLabel }: { reason: string; onRetry(): void; retryLabel?: string }) {
  return (
    <Banner tone="error" role="alert">
      <p>{`Could not read this setting. ${reason}`}</p>
      <Button type="button" onPress={onRetry} aria-label={retryLabel}>
        Retry
      </Button>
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
      <SegmentedControl
        label="Theme"
        value={choice ?? 'system'}
        onChange={pick}
        items={THEME_CHOICES.map((value) => ({ id: value, label: LABEL[value] }))}
        isDisabled={choice === null}
        describedBy={error !== null ? 'theme-help theme-error' : 'theme-help'}
      />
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
