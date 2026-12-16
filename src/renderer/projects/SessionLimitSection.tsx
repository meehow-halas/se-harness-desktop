import { useEffect, useRef, useState } from 'react';
import {
  SESSION_LIMIT_GLOBAL_KEY,
  globalSessionLimit,
  overrideSessionLimit,
  projectSessionLimitKey,
  workspaceSessionLimitKey,
} from '../../shared/sessionLimit';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { TextField } from '../ui/Forms';
import { SkeletonRows } from '../ui/Skeleton';
import { STRINGS } from './strings';
import { inheritedLabel, planLimitSave } from './sessionLimitView';

interface WorkspaceRow {
  id: string;
  name: string;
  override: number | null;
}

interface Data {
  global: number;
  project: number | null;
  workspaces: WorkspaceRow[];
}

type Load = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; data: Data };

// Project details, Overview tab (045): the project limit, then one row per active workspace. Each saves on Enter or blur.
export function SessionLimitSection({ projectId }: { projectId: string }) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [reload, setReload] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Loads the values. A reload (a change while the screen is open) replaces the data without unmounting the rows.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      window.seh.settings.get(SESSION_LIMIT_GLOBAL_KEY, null),
      window.seh.settings.get(projectSessionLimitKey(projectId), null),
      window.seh.projects.listWorkspaces(projectId),
    ])
      .then(async ([globalStored, projectStored, workspaces]) => {
        const rows = await Promise.all(
          workspaces.map(async (w) => ({
            id: w.id,
            name: w.name,
            override: overrideSessionLimit(await window.seh.settings.get(workspaceSessionLimitKey(w.id), null)),
          })),
        );
        if (cancelled) return;
        setLoad({
          kind: 'ready',
          data: { global: globalSessionLimit(globalStored), project: overrideSessionLimit(projectStored), workspaces: rows },
        });
      })
      .catch(() => {
        if (!cancelled) setLoad({ kind: 'error' });
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, reload]);

  // Workspace rows follow changes while the screen is open (a workspace added or archived).
  useEffect(() => window.seh.sessions.onChanged(() => setReload((n) => n + 1)), []);

  // Saves one override (or clears it with null). Resolves true on success; on failure the banner says so.
  async function saveOverride(key: string, value: number | null): Promise<boolean> {
    setSaveError(null);
    try {
      await window.seh.settings.set(key, value);
      setReload((n) => n + 1);
      return true;
    } catch {
      setSaveError(STRINGS.sessionLimit.saveFailed);
      return false;
    }
  }

  return (
    <section aria-labelledby="session-limit-section-heading" className="project-overview__session-limit">
      <h3 id="session-limit-section-heading">{STRINGS.sessionLimit.sectionTitle}</h3>
      {load.kind === 'loading' ? <SkeletonRows count={2} label={STRINGS.sessionLimit.loading} /> : null}
      {load.kind === 'error' ? (
        <Banner tone="error" role="alert">
          <span>{STRINGS.sessionLimit.readFailed}</span>
          <Button type="button" onPress={() => setReload((n) => n + 1)}>
            {STRINGS.sessionLimit.retry}
          </Button>
        </Banner>
      ) : null}
      {load.kind === 'ready' ? (
        <>
          {saveError !== null ? (
            <Banner tone="error" role="alert">
              <span>{saveError}</span>
            </Banner>
          ) : null}
          <LimitRow
            id="session-limit-project"
            label={STRINGS.sessionLimit.projectLabel}
            override={load.data.project}
            inherited={{ source: 'global', value: load.data.global }}
            onSave={(value) => saveOverride(projectSessionLimitKey(projectId), value)}
          />
          {load.data.workspaces.length === 0 ? <p className="help">{STRINGS.sessionLimit.noActiveWorkspaces}</p> : null}
          {load.data.workspaces.map((w) => (
            <LimitRow
              key={w.id}
              id={`session-limit-workspace-${w.id}`}
              label={STRINGS.sessionLimit.workspaceLabel(w.name)}
              override={w.override}
              inherited={
                load.data.project !== null
                  ? { source: 'project', value: load.data.project }
                  : { source: 'global', value: load.data.global }
              }
              onSave={(value) => saveOverride(workspaceSessionLimitKey(w.id), value)}
            />
          ))}
        </>
      ) : null}
    </section>
  );
}

interface RowProps {
  id: string;
  label: string;
  override: number | null;
  inherited: { source: 'project' | 'global'; value: number };
  onSave(value: number | null): Promise<boolean>;
}

// One limit field: it shows the inherited value while no override is set; "Use inherited" appears only while one is.
function LimitRow({ id, label, override, inherited, onSave }: RowProps) {
  const savedText = override === null ? '' : String(override);
  const [text, setText] = useState(savedText);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // The value of the write in flight, so Enter followed by blur (before the reload lands) does not write it twice (C3.10).
  const pendingRef = useRef<number | null>(null);

  // Keep the box in step with the saved value when it changes from outside (a reload, a clear).
  useEffect(() => {
    setText(savedText);
  }, [savedText]);

  async function save() {
    const plan = planLimitSave(text, override);
    if (plan.kind === 'invalid') {
      setError(STRINGS.sessionLimit.invalid);
      return;
    }
    setError(null);
    // Nothing new typed: an emptied box goes back to the saved state (the override still applies).
    if (plan.kind === 'same') {
      setText(savedText);
      return;
    }
    if (pendingRef.current === plan.value) return;
    pendingRef.current = plan.value;
    const ok = await onSave(plan.value);
    pendingRef.current = null;
    if (!ok) setText(savedText);
  }

  async function clear() {
    setError(null);
    const ok = await onSave(null);
    if (ok) inputRef.current?.focus();
  }

  return (
    <div className="project-overview__limit-row">
      <TextField
        id={id}
        label={label}
        value={text}
        onChange={(next) => {
          setText(next);
          setError(null);
        }}
        inputMode="numeric"
        inputRef={inputRef}
        placeholder={override === null ? String(inherited.value) : undefined}
        hint={`${inheritedLabel(inherited.source, inherited.value)} ${STRINGS.sessionLimit.hint}`}
        error={error}
        onBlur={() => void save()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void save();
        }}
      />
      {override !== null ? (
        <Button type="button" onPress={() => void clear()}>
          {STRINGS.sessionLimit.useInherited}
        </Button>
      ) : null}
    </div>
  );
}
