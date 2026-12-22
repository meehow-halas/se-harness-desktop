import { useEffect, useRef, useState } from 'react';
import { MAX_CHILDREN_KEY, MAX_CHILDREN_MAX, MAX_CHILDREN_MIN, clampMaxChildren } from '../../shared/orchestration';
import { TILES_PER_ROW_DEFAULT, TILES_PER_ROW_KEY, TILES_PER_ROW_MAX, TILES_PER_ROW_MIN, clampTilesPerRow, parseTilesPerRowInput } from '../../shared/canvasLayout';
import { SCREEN_READER_KEY } from '../terminal/screenReader';
import { KEEP_AWAKE_KEY, type KeepAwakeState } from '../../shared/lifecycle';
import { ThemeSetting } from './ThemeSetting';
import { ToolActivitySetting } from './ToolActivitySetting';
import { HiddenPathsSetting } from './HiddenPathsSetting';
import { KeyboardSetting } from './KeyboardSetting';
import { SessionLimitCard } from './SessionLimitCard';
import { Banner } from '../ui/Banner';
import { SkeletonRows } from '../ui/Skeleton';
import { MAX_CHILDREN_ERROR, createSerialSaver, planMaxChildrenSave, type MaxChildrenSaveResult } from '../sessions/orchestrationView';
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
  | { state: 'ready'; toggleOn: boolean; osReports: boolean; maxChildren: number; tilesPerRow: number; keepAwakeOn: boolean; keepAwakeState: KeepAwakeState; sidePaneMode: ShellLayoutMode };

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
  // The field's text while it is edited; the saved value stays in `load` until a valid value is saved.
  const [maxText, setMaxText] = useState('');
  const [maxError, setMaxError] = useState<string | null>(null);
  // Saves go one after another; `latest` is the value the user last asked for (C5.5).
  const saverRef = useRef<ReturnType<typeof createSerialSaver> | null>(null);
  const latestRef = useRef<number | null>(null);
  // The session tiles per row field (047): same pattern as max children, with its own saver.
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
      window.seh.app.accessibilityEnabled(),
      window.seh.settings.get(SCREEN_READER_KEY, false),
      window.seh.settings.get(MAX_CHILDREN_KEY, null),
      window.seh.settings.get(KEEP_AWAKE_KEY, false),
      window.seh.app.keepAwakeState(),
      window.seh.settings.get(SIDE_PANE_MODE_KEY, DEFAULT_SIDE_PANE_MODE),
      window.seh.settings.get(TILES_PER_ROW_KEY, null),
    ])
      .then(([osReports, stored, maxStored, keepStored, keepState, sidePaneStored, tilesStored]) => {
        if (cancelled) return;
        // The same clamp as the app uses when it starts a child, so the field shows the value that applies.
        const maxChildren = clampMaxChildren(maxStored);
        setMaxText(String(maxChildren));
        saverRef.current = createSerialSaver((value) => window.seh.settings.set(MAX_CHILDREN_KEY, value), maxChildren);
        const tilesPerRow = clampTilesPerRow(tilesStored);
        setTilesText(String(tilesPerRow));
        tilesSaverRef.current = createSerialSaver((value) => window.seh.settings.set(TILES_PER_ROW_KEY, value), tilesPerRow);
        setLoad({ state: 'ready', toggleOn: stored === true, osReports, maxChildren, tilesPerRow, keepAwakeOn: keepStored === true, keepAwakeState: keepState, sidePaneMode: sidePaneModeFrom(sidePaneStored) });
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

  // The result of a save decides the field only when it is the last value asked for; an earlier one is superseded (C5.5).
  function settleMaxChildren(requested: number, result: MaxChildrenSaveResult) {
    if (requested !== latestRef.current) return;
    setLoad((current) => (current.state === 'ready' ? { ...current, maxChildren: result.value } : current));
    if (result.error !== null) {
      setMaxText(String(result.value));
      setMaxError(result.error);
    }
  }

  // Saved on blur or Enter (D8). An invalid value keeps the last saved one and shows the error next to the field.
  function saveMaxChildren() {
    if (load.state !== 'ready') return;
    const plan = planMaxChildrenSave(maxText, load.maxChildren);
    if (plan.kind === 'invalid') {
      setMaxError(MAX_CHILDREN_ERROR);
      return;
    }
    setMaxError(null);
    if (plan.kind === 'same') {
      setMaxText(String(load.maxChildren));
      return;
    }
    const value = plan.value;
    latestRef.current = value;
    setLoad({ ...load, maxChildren: value });
    setMaxText(String(value));
    const save = saverRef.current;
    if (save !== null) void save(value, (result) => settleMaxChildren(value, result));
  }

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

          <section aria-labelledby="orchestration-heading" className="card">
            <h3 id="orchestration-heading">Agent orchestration</h3>
            <NumberField
              id="max-children"
              label="Max child sessions per orchestrator"
              value={maxText === '' ? null : Number(maxText)}
              onChange={(next) => {
                setMaxText(next === null ? '' : String(next));
                setMaxError(null);
              }}
              minValue={MAX_CHILDREN_MIN}
              maxValue={MAX_CHILDREN_MAX}
              step={1}
              hint={`How many live child sessions one agent can run at once. ${MAX_CHILDREN_MAX} is the maximum. Applies to new sessions only.`}
              error={maxError}
              onBlur={saveMaxChildren}
              onEnter={saveMaxChildren}
            />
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

          <SessionLimitCard />

          <section aria-labelledby="terminal-heading" className="card">
            <h3 id="terminal-heading">Terminal</h3>
            <Checkbox isSelected={load.toggleOn} onChange={onToggle}>
              Screen reader mode for terminals
            </Checkbox>
            <p className="help">
              {load.osReports
                ? 'Your system reports assistive technology, so screen reader mode is on whatever this setting says.'
                : 'Turn this on if you use a screen reader and your system does not report it.'}
            </p>
          </section>

          <ToolActivitySetting />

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
