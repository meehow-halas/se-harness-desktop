import { useEffect, useRef, useState } from 'react';
import { DEFAULT_TOOL_ACTIVITY, TOOL_ACTIVITY_CHOICES, TOOL_ACTIVITY_KEY, parseToolActivity, type ToolActivity } from '../../shared/toolActivity';
import { SegmentedControl } from '../ui/Forms';
import { THEME_SAVE_ERROR, ThemeReadError } from './ThemeSetting';

const LABEL: Record<ToolActivity, string> = { detailed: 'Detailed', concise: 'Concise', hidden: 'Hidden' };

const TOOL_ACTIVITY_HELP =
  "Applies to omp sessions only. Detailed leaves omp's own display settings as they are. Concise shows one row per tool call, and hides thinking; Ctrl+O shows or hides the tool details. Hidden shows no tool rows and hides thinking; Ctrl+O does not show them. In both, Ctrl+T shows thinking. A change applies to new and resumed sessions; running sessions keep their current view.";

// Settings > General > Tool activity (088): saved at once on a pick; a failed save restores the previous choice.
export function ToolActivitySetting() {
  // null while loading and after a failed read: the control is disabled and shows the default.
  const [choice, setChoice] = useState<ToolActivity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const saved = useRef<ToolActivity>(DEFAULT_TOOL_ACTIVITY);
  const savedRequest = useRef(0);
  const latest = useRef(0);

  useEffect(() => {
    let live = true;
    window.seh.settings.get(TOOL_ACTIVITY_KEY, DEFAULT_TOOL_ACTIVITY).then(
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
  }, [attempt]);

  function pick(next: ToolActivity) {
    const request = ++latest.current;
    setChoice(next);
    setError(null);
    window.seh.settings.set(TOOL_ACTIVITY_KEY, next).then(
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
    <section aria-labelledby="tool-activity-heading" className="card">
      <h3 id="tool-activity-heading">Tool activity</h3>
      <SegmentedControl
        label="Tool activity display"
        value={choice ?? DEFAULT_TOOL_ACTIVITY}
        onChange={pick}
        items={TOOL_ACTIVITY_CHOICES.map((value) => ({ id: value, label: LABEL[value] }))}
        isDisabled={choice === null}
        describedBy={error !== null ? 'tool-activity-help tool-activity-error' : 'tool-activity-help'}
      />
      <p id="tool-activity-help" className="help">
        {TOOL_ACTIVITY_HELP}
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
        <p id="tool-activity-error" className="field-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
