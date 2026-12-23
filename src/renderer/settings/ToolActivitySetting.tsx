import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CLAUDE_TOOL_ACTIVITY_KEY,
  DEFAULT_TOOL_ACTIVITY,
  TOOL_ACTIVITY_CHOICES,
  TOOL_ACTIVITY_KEY,
  parseToolActivity,
  type ToolActivity,
} from '../../shared/toolActivity';
import { SegmentedControl } from '../ui/Forms';
import { THEME_SAVE_ERROR, ThemeReadError } from './ThemeSetting';

const LABEL: Record<ToolActivity, string> = { detailed: 'Detailed', concise: 'Concise', hidden: 'Hidden' };

// What one value shows in the session, and the configuration the app sets for it.
type Description = { shows: ReactNode; sets: ReactNode };

interface Harness {
  id: 'omp' | 'claude';
  name: string;
  storageKey: string;
  descriptions: Record<ToolActivity, Description>;
  note?: ReactNode;
}

const OMP: Harness = {
  id: 'omp',
  name: 'omp',
  storageKey: TOOL_ACTIVITY_KEY,
  descriptions: {
    detailed: { shows: 'Your own omp display settings apply.', sets: 'nothing.' },
    concise: {
      shows: 'One row per tool call; thinking is hidden. Ctrl+O shows or hides tool details; Ctrl+T shows thinking.',
      sets: (
        <>
          <code>display.toolActivity: concise</code>, <code>hideThinkingBlock: true</code>
        </>
      ),
    },
    hidden: {
      shows: 'No tool rows; thinking is hidden. Ctrl+O does not show tool rows; Ctrl+T shows thinking.',
      sets: (
        <>
          <code>display.toolActivity: hidden</code>, <code>hideThinkingBlock: true</code>
        </>
      ),
    },
  },
};

// The behaviour sentences are what the live check of 094 observed (see its feature log).
const CLAUDE: Harness = {
  id: 'claude',
  name: 'Claude Code',
  storageKey: CLAUDE_TOOL_ACTIVITY_KEY,
  descriptions: {
    detailed: {
      shows: (
        <>
          Your own view settings apply, including a saved <code>/focus</code>.
        </>
      ),
      sets: (
        <>
          no <code>viewMode</code>.
        </>
      ),
    },
    concise: {
      shows: (
        <>
          Normal view with shortened tool output, also if you saved <code>/focus</code> or <code>verbose</code>. Ctrl+O opens the full
          transcript and back.
        </>
      ),
      sets: <code>viewMode: &quot;default&quot;</code>,
    },
    hidden: {
      shows: 'Focus view: each prompt, a one-line summary of tool calls with edit counts, and the final response. Ctrl+O opens the full transcript and back.',
      sets: <code>viewMode: &quot;focus&quot;</code>,
    },
  },
  note: (
    <>
      Claude Code sessions run fullscreen with every value: the app sets <code>CLAUDE_CODE_NO_FLICKER=1</code>. Claude Code&apos;s own screen
      reader mode (not the Terminal card&apos;s setting) and <code>CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN</code> keep the classic renderer.
    </>
  ),
};

// One harness's value (088, 094): saved at once on a pick; a failed save restores the previous choice.
function ToolActivityBlock({ harness }: { harness: Harness }) {
  // null while loading and after a failed read: the control is disabled and shows the default.
  const [choice, setChoice] = useState<ToolActivity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const saved = useRef<ToolActivity>(DEFAULT_TOOL_ACTIVITY);
  const savedRequest = useRef(0);
  const latest = useRef(0);
  const { id, name, storageKey, descriptions, note } = harness;
  const errorId = `tool-activity-${id}-error`;

  useEffect(() => {
    let live = true;
    window.seh.settings.get(storageKey, DEFAULT_TOOL_ACTIVITY).then(
      (value) => {
        if (!live) return;
        saved.current = parseToolActivity(value);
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
  }, [attempt, storageKey]);

  function pick(next: ToolActivity) {
    const request = ++latest.current;
    setChoice(next);
    setError(null);
    window.seh.settings.set(storageKey, next).then(
      () => {
        // A save that resolves after a newer one does not replace the newer saved value.
        if (request < savedRequest.current) return;
        savedRequest.current = request;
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
    <div className="tool-activity__block">
      <h4>{name}</h4>
      <SegmentedControl
        label={`Tool activity for ${name}`}
        value={choice ?? DEFAULT_TOOL_ACTIVITY}
        onChange={pick}
        items={TOOL_ACTIVITY_CHOICES.map((value) => ({ id: value, label: LABEL[value] }))}
        isDisabled={choice === null}
        describedBy={error !== null ? `tool-activity-intro ${errorId}` : 'tool-activity-intro'}
      />
      {readError !== null ? (
        <ThemeReadError
          reason={readError}
          retryLabel={`Retry Tool activity for ${name}`}
          onRetry={() => {
            setReadError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
      {error !== null ? (
        <p id={errorId} className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      <dl className="tool-activity__values">
        {TOOL_ACTIVITY_CHOICES.map((value) => (
          <div key={value}>
            <dt>{value === DEFAULT_TOOL_ACTIVITY ? `${LABEL[value]} (default)` : LABEL[value]}</dt>
            <dd>{descriptions[value].shows}</dd>
            <dd className="tool-activity__sets">Sets: {descriptions[value].sets}</dd>
          </div>
        ))}
      </dl>
      {note !== undefined ? <p className="help">{note}</p> : null}
    </div>
  );
}

// Settings > Sessions > Tool activity (088, 094): one value per harness.
export function ToolActivitySetting() {
  return (
    <section aria-labelledby="tool-activity-heading" className="card">
      <h3 id="tool-activity-heading">Tool activity</h3>
      <p id="tool-activity-intro" className="help">
        How much new and resumed sessions show. Running sessions keep their current view.
      </p>
      <ToolActivityBlock harness={OMP} />
      <ToolActivityBlock harness={CLAUDE} />
      <p className="help">This setting does not affect Cursor Agent sessions.</p>
    </section>
  );
}
