import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { HarnessProfileDto, SessionDto, WorkspaceDto } from '../../shared/api';
import { DirectoryField, Field, Modal } from '../projects/dialogs';

// Blank names are refused (006 D21); surrounding spaces are trimmed on save.
export function validateSessionName(name: string): string | null {
  return name.trim() === '' ? 'Enter a session name.' : null;
}

function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
}

interface RenameSessionDialogProps {
  session: SessionDto;
  onSaved(session: SessionDto): void;
  onClose(): void;
}

// Rename session (006 D21): one field, pre-filled and selected.
export function RenameSessionDialog({ session, onSaved, onClose }: RenameSessionDialogProps) {
  const [name, setName] = useState(session.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fieldError = validateSessionName(name);

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (fieldError !== null || saving) return;
    setSaving(true);
    setError(null);
    try {
      onSaved(await window.seh.sessions.rename(session.id, name.trim()));
    } catch (err) {
      setError(`Could not rename the session. ${reasonOf(err)}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Rename session" onClose={onClose} busy={saving}>
      <form onSubmit={(e) => void save(e)} noValidate>
        <Field id="session-name" label="Session name" error={fieldError}>
          <input id="session-name" ref={inputRef} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {error !== null ? (
          <div role="alert" className="banner">
            <p>{error}</p>
            <button type="submit">Try again</button>
          </div>
        ) : null}
        <div className="dialog-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={fieldError !== null || saving} aria-busy={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface EndSessionDialogProps {
  session: SessionDto;
  onEnded(session: SessionDto): void;
  onClose(): void;
}

// End session (006 D13): the harness process stops; the tmux pane is kept. Cancel has the initial focus.
export function EndSessionDialog({ session, onEnded, onClose }: EndSessionDialogProps) {
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function end() {
    if (ending) return;
    setEnding(true);
    setError(null);
    try {
      onEnded(await window.seh.sessions.end(session.id));
    } catch (err) {
      setError(`Could not end the session. ${reasonOf(err)}`);
    } finally {
      setEnding(false);
    }
  }

  return (
    <Modal title={`End session "${session.name}"?`} onClose={onClose} busy={ending}>
      <p>This stops the process. The output so far stays readable (read-only) until you delete the session.</p>
      {error !== null ? (
        <div role="alert" className="banner">
          <p>{error}</p>
        </div>
      ) : null}
      <div className="dialog-actions">
        <button type="button" onClick={onClose} disabled={ending}>
          Cancel
        </button>
        <button type="button" onClick={() => void end()} disabled={ending} aria-busy={ending}>
          {ending ? 'Ending…' : error !== null ? 'Try again' : 'End session'}
        </button>
      </div>
    </Modal>
  );
}

interface NewSessionDialogProps {
  // The workspace the dialog was opened from (pre-selected in the Workspace field).
  workspace: WorkspaceDto;
  workspaces: WorkspaceDto[];
  profiles: HarnessProfileDto[];
  profileName(id: string): string;
  onStarted(session: SessionDto): void;
  onClose(): void;
}

// Terminal size for a new session: estimated from the window until the open view attaches and resizes it.
function viewportCells(): { cols: number; rows: number } {
  return {
    cols: Math.max(20, Math.floor(window.innerWidth / 8)),
    rows: Math.max(10, Math.floor((window.innerHeight - 120) / 17)),
  };
}

// New session (006 D12): workspace and harness are fixed by the frame. Blank name means the generated default (005).
export function NewSessionDialog({ workspace, workspaces, profiles, profileName, onStarted, onClose }: NewSessionDialogProps) {
  const [name, setName] = useState('');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [harnessId, setHarnessId] = useState(workspace.harnessProfileId);
  const profile = profiles.find((p) => p.id === harnessId) ?? null;
  // A harness not found on this machine blocks the start (006 D12); the message names it and Settings.
  const unavailable = profile !== null && profile.resolvedPath === null;
  const harnessLabel = profile === null ? profileName(harnessId) : profile.name;
  // Working directory: empty means the workspace's (or project's) directory; Browse… picks another one for this session.
  const [directory, setDirectory] = useState<string | null>(null);
  const directoryMissing = directory === null && workspace.directoryMissing;
  const directoryHint =
    directory !== null ? 'Used for this session only' : workspace.directory ? `Uses workspace directory: ${workspace.directory}` : 'Uses the project directory';
  const directoryError = directoryMissing ? `The directory does not exist: ${workspace.directory ?? ''}` : null;

  async function start(e: FormEvent) {
    e.preventDefault();
    if (starting || unavailable || directoryMissing) return;
    setStarting(true);
    setError(null);
    try {
      const { cols, rows } = viewportCells();
      onStarted(
        await window.seh.sessions.start({
          workspaceId: workspace.id,
          harnessProfileId: harnessId,
          directory,
          name: name.trim() === '' ? null : name.trim(),
          cols,
          rows,
        }),
      );
    } catch (err) {
      setError(`Could not start the session. ${reasonOf(err)}`);
    } finally {
      setStarting(false);
    }
  }

  return (
    <Modal title="New session" onClose={onClose} busy={starting}>
      <form onSubmit={(e) => void start(e)} noValidate>
        <Field id="session-new-workspace" label="Workspace">
          <select id="session-new-workspace" value={workspace.id} disabled>
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </Field>
        <Field id="session-new-harness" label="Harness">
          <select id="session-new-harness" value={harnessId} onChange={(e) => setHarnessId(e.target.value)} disabled={starting}>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <DirectoryField id="session-new-directory" value={directory} onChange={setDirectory} hint={directoryHint} />
        {directoryError !== null ? (
          <p role="alert" className="field-error">
            {directoryError}
          </p>
        ) : null}
        <Field id="session-new-name" label="Session name (optional)" hint="Empty: a generated name is used.">
          <input id="session-new-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={`${harnessLabel} <n>`} />
        </Field>
        {unavailable ? (
          <div role="alert" className="banner">
            <p>{`${harnessLabel} is unavailable. Check Settings > Harnesses.`}</p>
          </div>
        ) : null}
        {error !== null ? (
          <div role="alert" className="banner">
            <p>{error}</p>
          </div>
        ) : null}
        <div className="dialog-actions">
          <button type="button" onClick={onClose} disabled={starting}>
            Cancel
          </button>
          <button type="submit" disabled={starting || unavailable || directoryMissing} aria-busy={starting}>
            {starting ? 'Starting…' : 'Start session'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
