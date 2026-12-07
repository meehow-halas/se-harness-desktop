import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_HIDDEN_PATTERN_LIST, HIDDEN_PATTERNS_KEY, hiddenPatternsFrom, patternError, type PatternProblem } from '../../shared/filesSettings';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { TextField } from '../ui/Forms';
import { SkeletonRows } from '../ui/Skeleton';
import { Icon } from '../ui/Icon';

// The Files card of General settings (031 D18, D19): the hidden-path list. Removing needs no confirmation: it only
// changes what is displayed, and adding the pattern back undoes it.
export function HiddenPathsSetting() {
  const [patterns, setPatterns] = useState<readonly string[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [attempt, setAttempt] = useState(0);
  const problem: PatternProblem | null = input !== '' ? patternError(input, patterns ?? []) : null;
  const addError = problem === null ? null : problem === 'empty' ? STRINGS.files.patternEmpty : STRINGS.files.patternDuplicate;

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    window.seh.settings
      .get(HIDDEN_PATTERNS_KEY, undefined)
      .then((stored) => {
        if (!cancelled) setPatterns(hiddenPatternsFrom(stored ?? DEFAULT_HIDDEN_PATTERN_LIST));
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : STRINGS.files.settingsReadFailed);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  function save(next: readonly string[]) {
    const previous = patterns;
    setPatterns(next);
    setSaveError(null);
    window.seh.settings.set(HIDDEN_PATTERNS_KEY, [...next]).catch((err: unknown) => {
      setPatterns(previous);
      setSaveError(err instanceof Error ? err.message : STRINGS.files.hiddenSaveFailed);
    });
  }

  function add(e: FormEvent) {
    e.preventDefault();
    if (patterns === null) return;
    const message = patternError(input, patterns);
    if (message !== null) return;
    save([...patterns, input.trim()]);
    setInput('');
  }

  return (
    <section aria-labelledby="files-heading" className="card">
      <h3 id="files-heading">{STRINGS.files.settingsTitle}</h3>
      {loadError !== null ? (
        <Banner tone="error" role="alert">
          <span>{loadError}</span>
          <Button type="button" className="compact" onPress={() => setAttempt((n) => n + 1)}>
            {STRINGS.files.tryAgain}
          </Button>
        </Banner>
      ) : patterns === null ? (
        <SkeletonRows count={2} label={STRINGS.files.hiddenList} />
      ) : (
        <>
          {patterns.length === 0 ? (
            <p className="help">{STRINGS.files.hiddenEmpty}</p>
          ) : (
            <ul className="hidden-patterns" aria-label={STRINGS.files.hiddenList}>
              {patterns.map((pattern) => (
                <li key={pattern} className="hidden-patterns__row">
                  <code>{pattern}</code>
                  <Button type="button" iconOnly aria-label={STRINGS.files.removePattern(pattern)} className="icon-button compact" onPress={() => save(patterns.filter((p) => p !== pattern))}>
                    <Icon name="close" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={add} className="hidden-patterns__add">
            <TextField
              id="hidden-pattern-input"
              label={STRINGS.files.patternField}
              value={input}
              onChange={setInput}
              error={addError}
            />
            <Button type="submit">{STRINGS.files.add}</Button>
          </form>
        </>
      )}
      <p className="help">{STRINGS.files.hiddenHelp}</p>
      {saveError !== null ? (
        <Banner tone="error" role="alert">
          <span>{saveError}</span>
        </Banner>
      ) : null}
    </section>
  );
}
