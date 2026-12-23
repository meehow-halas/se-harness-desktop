import { useEffect, useRef, useState } from 'react';
import { TILES_PER_ROW_DEFAULT, TILES_PER_ROW_KEY, TILES_PER_ROW_MAX, TILES_PER_ROW_MIN, clampTilesPerRow, parseTilesPerRowInput } from '../../shared/canvasLayout';
import { KEEP_AWAKE_KEY, type KeepAwakeState } from '../../shared/lifecycle';
import { ThemeSetting } from './ThemeSetting';
import { HiddenPathsSetting } from './HiddenPathsSetting';
import { KeyboardSetting } from './KeyboardSetting';
import { Banner } from '../ui/Banner';
import { SkeletonRows } from '../ui/Skeleton';
import { createSerialSaver, type MaxChildrenSaveResult } from '../sessions/orchestrationView';
import { Button } from '../ui/Button';
import { Checkbox, NumberField, SegmentedControl } from '../ui/Forms';
import { STRINGS } from '../projects/strings';
import { DEFAULT_SIDE_PANE_MODE, SIDE_PANE_MODE_KEY, sidePaneModeFrom, type ShellLayoutMode } from '../shells/sessionLayout';

const SIDE_PANE_MODE_ITEMS: readonly { id: ShellLayoutMode; label: string }[] = [
  { id: 'replace', label: STRINGS.shell.fullView },
  { id: 'split', label: STRINGS.shell.splitView },
];

type Load =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; tilesPerRow: number; keepAwakeOn: boolean; keepAwakeState: KeepAwakeState; sidePaneMode: ShellLayoutMode };

// The line under the keep-awake checkbox (007). Nothing when the setting is off.
export function keepAwakeStatusText(on: boolean, state: KeepAwakeState): string {
  if (!on) return '';
  if (state === 'active') return 'Currently keeping the system awake.';
  if (state === 'failed') return 'Could not keep the system awake.';
  return 'Not active: no session is working.';
}

const TILES_PER_ROW_ERROR = `Enter a whole number from ${TILES_PER_ROW_MIN} to ${TILES_PER_ROW_MAX}.`;

export function GeneralView() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [saveError, setSaveError] = useState<string | null>(null);
  // The session tiles per row field (047): same pattern as max child sessions on Sessions, with its own saver.
  const [tilesText, setTilesTextState] = useState('');
  // The text as typed, read by the blur/Enter save: state set during the same blur is not visible to that handler yet.
  const tilesTextRef = useRef('');
  const setTilesText = (text: string) => {
    tilesTextRef.current = text;
    setTilesTextState(text);
  };
  const [tilesError, setTilesError] = useState<string | null>(null);
  const tilesSaverRef = useRef<ReturnType<typeof createSerialSaver> | null>(null);
  const tilesLatestRef = useRef<number | null>(null);

  const [attempt, setAttempt] = useState(0);
  function read() {
    setLoad({ state: 'loading' });
    setAttempt((n) => n + 1);
  }
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      window.seh.settings.get(KEEP_AWAKE_KEY, false),
      window.seh.app.keepAwakeState(),
      window.seh.settings.get(SIDE_PANE_MODE_KEY, DEFAULT_SIDE_PANE_MODE),
      window.seh.settings.get(TILES_PER_ROW_KEY, null),
    ])
      .then(([keepStored, keepState, sidePaneStored, tilesStored]) => {
        if (cancelled) return;
        const tilesPerRow = clampTilesPerRow(tilesStored);
        setTilesText(String(tilesPerRow));
        tilesSaverRef.current = createSerialSaver((value) => window.seh.settings.set(TILES_PER_ROW_KEY, value), tilesPerRow);
        setLoad({ state: 'ready', tilesPerRow, keepAwakeOn: keepStored === true, keepAwakeState: keepState, sidePaneMode: sidePaneModeFrom(sidePaneStored) });
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoad({ state: 'error', message: err instanceof Error ? err.message : 'Settings could not be read.' });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Saved at once on change (007). On failure the box reverts and says so.
  function onKeepAwake(next: boolean) {
    if (load.state !== 'ready') return;
    const previous = load.keepAwakeOn;
    setLoad({ ...load, keepAwakeOn: next });
    setSaveError(null);
    window.seh.settings
      .set(KEEP_AWAKE_KEY, next)
      .then(() => window.seh.app.keepAwakeState())
      .then((state) => setLoad((current) => (current.state === 'ready' ? { ...current, keepAwakeState: state } : current)))
      .catch(() => {
        setLoad((current) => (current.state === 'ready' ? { ...current, keepAwakeOn: previous } : current));
        setSaveError('Could not save this setting. Try again.');
      });
  }

  // Default side-pane mode (038 R5, D4): saved at once on change. On failure the control reverts and says so.
  function onSidePaneMode(next: ShellLayoutMode) {
    if (load.state !== 'ready' || next === load.sidePaneMode) return;
    const previous = load.sidePaneMode;
    setLoad({ ...load, sidePaneMode: next });
    setSaveError(null);
    window.seh.settings.set(SIDE_PANE_MODE_KEY, next).catch(() => {
      setLoad((current) => (current.state === 'ready' && current.sidePaneMode === next ? { ...current, sidePaneMode: previous } : current));
      setSaveError('Could not save this setting. Try again.');
    });
  }

  // While the setting is on, the status line follows the assertion (007).
  const keepAwakeOn = load.state === 'ready' ? load.keepAwakeOn : false;
  useEffect(() => {
    if (!keepAwakeOn) return;
    const timer = setInterval(() => {
      window.seh.app
        .keepAwakeState()
        .then((state) => setLoad((current) => (current.state === 'ready' ? { ...current, keepAwakeState: state } : current)))
        .catch(() => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [keepAwakeOn]);

  // The result of a tiles save decides the field only when it is the last value asked for (C5.5).
  function settleTilesPerRow(requested: number, result: MaxChildrenSaveResult) {
    if (requested !== tilesLatestRef.current) return;
    setLoad((current) => (current.state === 'ready' ? { ...current, tilesPerRow: result.value } : current));
    if (result.error !== null) {
      setTilesText(String(result.value));
      setTilesError(result.error);
    }
  }

  // Saved on blur or Enter (047). Empty or out-of-range input keeps the last saved value and shows the error; nothing is clamped.
  function saveTilesPerRow() {
    if (load.state !== 'ready') return;
    const value = parseTilesPerRowInput(tilesTextRef.current);
    if (value === null) {
      setTilesError(TILES_PER_ROW_ERROR);
      return;
    }
    setTilesError(null);
    if (value === load.tilesPerRow) {
      setTilesText(String(value));
      return;
    }
    tilesLatestRef.current = value;
    setLoad((current) => (current.state === 'ready' ? { ...current, tilesPerRow: value } : current));
    setTilesText(String(value));
    const save = tilesSaverRef.current;
    if (save !== null) void save(value, (result) => settleTilesPerRow(value, result));
  }

  return (
    <section aria-labelledby="general-heading" className="settings-page">
      <h2 id="general-heading">General</h2>
      <ThemeSetting />
      <KeyboardSetting />
      {load.state === 'loading' ? <SkeletonRows count={3} label="Loading settings" /> : null}
      {load.state === 'error' ? (
        <Banner tone="error" role="alert">
          <span>Settings could not be read. {load.message}</span>
          <Button type="button" onPress={read}>
            Retry
          </Button>
        </Banner>
      ) : null}
      {load.state === 'ready' ? (
        <>
          <section aria-labelledby="power-heading" className="card">
            <h3 id="power-heading">Power</h3>
            <Checkbox isSelected={load.keepAwakeOn} onChange={onKeepAwake}>
              Keep the system awake while agents are working
            </Checkbox>
            <p className="help">Prevents the system from sleeping when idle while any session is working. Does not prevent sleep when you close the lid.</p>
            <p role="status" className="power-status">{keepAwakeStatusText(load.keepAwakeOn, load.keepAwakeState)}</p>
          </section>

          <section aria-labelledby="canvas-heading" className="card">
            <h3 id="canvas-heading">Canvas</h3>
            <NumberField
              id="tiles-per-row"
              label="Session tiles per row"
              value={tilesText === '' ? null : Number(tilesText)}
              onChange={(next) => {
                setTilesText(next === null ? '' : String(next));
                setTilesError(null);
              }}
              step={1}
              hint={`How many session tiles fill a row before a new row starts. ${TILES_PER_ROW_MIN} to ${TILES_PER_ROW_MAX}, default ${TILES_PER_ROW_DEFAULT}. Applies to new sessions only.`}
              error={tilesError}
              onEdit={() => setTilesError(null)}
              onBlur={saveTilesPerRow}
              onEnter={saveTilesPerRow}
            />
          </section>

          <section aria-labelledby="side-pane-heading" className="card">
            <h3 id="side-pane-heading">Side pane</h3>
            <SegmentedControl
              label="Default side-pane mode"
              value={load.sidePaneMode}
              onChange={onSidePaneMode}
              items={SIDE_PANE_MODE_ITEMS}
              describedBy="side-pane-help"
            />
            <p id="side-pane-help" className="help">
              Used by sessions that have not changed their own mode.
            </p>
          </section>
          <HiddenPathsSetting />
          {saveError !== null ? (
            <Banner tone="error" role="alert">
              <span>{saveError}</span>
            </Banner>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
