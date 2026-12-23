import { useEffect, useRef, useState } from 'react';
import { SESSION_LIMIT_GLOBAL_KEY, globalSessionLimit } from '../../shared/sessionLimit';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { TextField } from '../ui/Forms';
import { SkeletonRows } from '../ui/Skeleton';
import { STRINGS } from '../projects/strings';
import { planLimitSave } from '../projects/sessionLimitView';

type State =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; saved: number; text: string; error: string | null; saveError: string | null };

// Settings > Sessions "Session limit" card (045). The global value; saved on Enter or blur.
export function SessionLimitCard() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  // The last value the main process confirmed, and the sequence of the latest save request (C3.9).
  const confirmedRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    window.seh.settings
      .get(SESSION_LIMIT_GLOBAL_KEY, null)
      .then((stored) => {
        if (cancelled) return;
        const saved = globalSessionLimit(stored);
        confirmedRef.current = saved;
        setState({ kind: 'ready', saved, text: String(saved), error: null, saveError: null });
      })
      .catch(() => {
        if (!cancelled) setState({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Invalid text stays in the box with the error; nothing is saved. A save failure restores the last saved value.
  function save() {
    if (state.kind !== 'ready') return;
    const plan = planLimitSave(state.text, state.saved);
    if (plan.kind === 'invalid') {
      setState({ ...state, error: STRINGS.sessionLimit.invalid, saveError: null });
      return;
    }
    if (plan.kind === 'same') {
      setState({ ...state, text: String(state.saved), error: null });
      return;
    }
    const value = plan.value;
    const seq = ++seqRef.current;
    setState({ ...state, saved: value, text: String(value), error: null, saveError: null });
    window.seh.settings
      .set(SESSION_LIMIT_GLOBAL_KEY, value)
      .then(() => {
        confirmedRef.current = value;
      })
      .catch(() => {
        // Only the latest request decides the field; an earlier failure must not overwrite a newer write.
        if (seq !== seqRef.current) return;
        const restored = confirmedRef.current;
        setState((current) =>
          current.kind === 'ready' && restored !== null
            ? { ...current, saved: restored, text: String(restored), saveError: STRINGS.sessionLimit.saveFailed }
            : current,
        );
      });
  }

  return (
    <section aria-labelledby="session-limit-heading" className="card">
      <h3 id="session-limit-heading">{STRINGS.sessionLimit.cardTitle}</h3>
      {state.kind === 'loading' ? <SkeletonRows count={1} label={STRINGS.sessionLimit.loading} /> : null}
      {state.kind === 'error' ? (
        <Banner tone="error" role="alert">
          <span>{STRINGS.sessionLimit.readFailed}</span>
          <Button type="button" onPress={() => setAttempt((n) => n + 1)}>
            {STRINGS.sessionLimit.retry}
          </Button>
        </Banner>
      ) : null}
      {state.kind === 'ready' ? (
        <>
          {state.saveError !== null ? (
            <Banner tone="error" role="alert">
              <span>{state.saveError}</span>
            </Banner>
          ) : null}
          <TextField
            id="session-limit"
            label={STRINGS.sessionLimit.globalLabel}
            value={state.text}
            onChange={(next) => setState((current) => (current.kind === 'ready' ? { ...current, text: next, error: null } : current))}
            inputMode="numeric"
            inputRef={inputRef}
            hint={STRINGS.sessionLimit.hint}
            error={state.error}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save();
            }}
          />
        </>
      ) : null}
    </section>
  );
}
