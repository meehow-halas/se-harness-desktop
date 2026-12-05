import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { HarnessProfileDto, ProjectDeleteResultDto, SessionDto, WorkspaceDto } from '../../shared/api';
import { defaultNewSessionHarness, selectableHarnesses } from '../harnessChoices';
import { DirectoryField, Field, Modal } from '../projects/dialogs';
import { viewportCells } from './viewportCells';
import { Banner } from '../ui/Banner';
import { reasonOf } from '../projects/reasonOf';
import { SkeletonRows } from '../ui/Skeleton';
import { Select } from '../ui/Select';

// Blank names are refused (006 D21); surrounding spaces are trimmed on save.
export function validateSessionName(name: string): string | null {
  return name.trim() === '' ? 'Enter a session name.' : null;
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
          <Banner tone="error" role="alert">
            <p>{error}</p>
            <button className="primary" type="submit">Try again</button>
          </Banner>
        ) : null}
        <div className="dialog-actions">
          <button className="dialog-cancel" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={fieldError !== null || saving} aria-busy={saving}>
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
        <Banner tone="error" role="alert">
          <p>{error}</p>
        </Banner>
      ) : null}
      <div className="dialog-actions">
        <button className="dialog-cancel" type="button" onClick={onClose} disabled={ending}>
          Cancel
        </button>
        <button className="destructive" type="button" onClick={() => void end()} disabled={ending} aria-busy={ending}>
          {ending ? 'Ending…' : error !== null ? 'Try again' : 'End session'}
        </button>
      </div>
    </Modal>
  );
}

// Delete session (014): the session moves to the archive; its cost history and stored output stay. No undo in v1.
// Cancel has the initial focus; the destructive button is "Delete session".
export function DeleteSessionDialog({ session, onDeleted, onClose }: { session: SessionDto; onDeleted(): void; onClose(): void }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await window.seh.sessions.archive(session.id);
      onDeleted();
    } catch (err) {
      setError(`Could not delete "${session.name}". ${reasonOf(err)}. The session was not changed.`);
    } finally {
      setDeleting(false);
    }
  }

  const running = session.status === 'running';
  return (
    <Modal title={`Delete session "${session.name}"?`} onClose={onClose} busy={deleting}>
      <p>
        {running
          ? 'This stops the process and moves the session to the archive. Its cost history is kept and its output stays readable in project details. It cannot be restored in this version.'
          : 'This moves the session to the archive. Its cost history is kept and its output stays readable in project details. It cannot be restored in this version.'}
      </p>
      {error !== null ? (
        <Banner tone="error" role="alert">
          <p>{error}</p>
        </Banner>
      ) : null}
      <div className="dialog-actions">
        <button className="dialog-cancel" type="button" ref={cancel} onClick={onClose} disabled={deleting}>
          Cancel
        </button>
        <button className="destructive" type="button" onClick={() => void remove()} disabled={deleting} aria-busy={deleting}>
          {deleting ? 'Deleting…' : error !== null ? 'Try again' : 'Delete session'}
        </button>
      </div>
    </Modal>
  );
}

// Delete workspace (014): soft. Running sessions stop first and are listed (up to 10). Cancel has the initial focus.
export function DeleteWorkspaceDialog({
  workspace,
  sessionCount,
  runningNames,
  onDeleted,
  onClose,
}: {
  workspace: WorkspaceDto;
  sessionCount: number;
  runningNames: string[];
  onDeleted(): void;
  onClose(): void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);
  const shown = runningNames.slice(0, 10);
  const more = runningNames.length - shown.length;

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await window.seh.projects.archiveWorkspace(workspace.id);
      onDeleted();
    } catch (err) {
      setError(`Could not delete "${workspace.name}". ${reasonOf(err)}. Sessions already stopped stay stopped and keep their output.`);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal title={`Delete workspace "${workspace.name}"?`} onClose={onClose} busy={deleting}>
      {runningNames.length > 0 ? (
        <>
          <p>{`${runningNames.length} running sessions will be stopped:`}</p>
          <ul>
            {shown.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          {more > 0 ? <p>{`and ${more} more`}</p> : null}
        </>
      ) : null}
      <p>{`The workspace and its ${sessionCount} sessions move to the archive. Cost history is kept and output stays readable in project details. You can restore the workspace from the Archive list in project details.`}</p>
      {error !== null ? (
        <Banner tone="error" role="alert">
          <p>{error}</p>
        </Banner>
      ) : null}
      <div className="dialog-actions">
        <button className="dialog-cancel" type="button" ref={cancel} onClick={onClose} disabled={deleting}>
          Cancel
        </button>
        <button className="destructive" type="button" onClick={() => void remove()} disabled={deleting} aria-busy={deleting}>
          {deleting ? 'Deleting…' : error !== null ? 'Try again' : 'Delete workspace'}
        </button>
      </div>
    </Modal>
  );
}

// Archive project (019): soft and reversible, so the button is not destructive. Running sessions stop first and are
// listed (up to 10). Cancel has the initial focus. The project comes back from the Archived projects list.
export function ArchiveProjectDialog({
  project,
  runningNames,
  onArchived,
  onClose,
}: {
  project: { id: string; name: string };
  runningNames: string[];
  onArchived(result: { workspaces: number; sessions: number }): void;
  onClose(): void;
}) {
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);
  const shown = runningNames.slice(0, 10);
  const more = runningNames.length - shown.length;

  async function archive() {
    if (archiving) return;
    setArchiving(true);
    setError(null);
    try {
      onArchived(await window.seh.projects.archiveProject(project.id));
    } catch (err) {
      setError(`Could not archive "${project.name}". ${reasonOf(err)}. Sessions already stopped stay stopped and keep their output.`);
    } finally {
      setArchiving(false);
    }
  }

  return (
    <Modal title={`Archive project "${project.name}"?`} onClose={onClose} busy={archiving}>
      {runningNames.length > 0 ? (
        <>
          <p>{`${runningNames.length} running sessions will be stopped:`}</p>
          <ul>
            {shown.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          {more > 0 ? <p>{`and ${more} more`}</p> : null}
        </>
      ) : null}
      <p>The project and its workspaces and sessions move to the archive. Cost history is kept and output stays readable. You can restore it from Archived projects.</p>
      {error !== null ? (
        <Banner tone="error" role="alert">
          <p>{error}</p>
        </Banner>
      ) : null}
      <div className="dialog-actions">
        <button className="dialog-cancel" type="button" ref={cancel} onClick={onClose} disabled={archiving}>
          Cancel
        </button>
        <button type="button" onClick={() => void archive()} disabled={archiving} aria-busy={archiving}>
          {archiving ? 'Archiving…' : error !== null ? 'Try again' : 'Archive project'}
        </button>
      </div>
    </Modal>
  );
}

// The typed name matches when it is equal, ignoring surrounding spaces (014). Case matters.
export function typedNameMatches(typed: string, name: string): boolean {
  return typed.trim() === name.trim();
}

// Delete project permanently (014): the counts load first; the button stays disabled until the typed name matches.
export function DeleteProjectDialog({
  project,
  onDeleted,
  onClose,
}: {
  project: { id: string; name: string };
  onDeleted(result: ProjectDeleteResultDto): void;
  onClose(): void;
}) {
  const [counts, setCounts] = useState<{ workspaces: number; sessions: number; archived: number; running: number } | null>(null);
  const [countError, setCountError] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);

  const loadCounts = useCallback(() => {
    setCountError(null);
    window.seh.projects.deleteCounts(project.id).then(setCounts, (err: unknown) => setCountError(reasonOf(err)));
  }, [project.id]);
  useEffect(() => loadCounts(), [loadCounts]);

  const matches = typedNameMatches(typed, project.name);

  async function remove(e?: FormEvent) {
    e?.preventDefault();
    if (deleting || !matches || counts === null) return;
    setDeleting(true);
    setError(null);
    try {
      onDeleted(await window.seh.projects.deleteProject(project.id, typed));
    } catch (err) {
      const reason = reasonOf(err);
      // Step 2 (sessions could not be stopped) arrives with its own text; anything else is the step 3 rollback.
      setError(reason.startsWith('Could not stop') ? reason : `Could not delete the project. ${reason}. Nothing was removed.`);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal title={`Delete project "${project.name}" permanently?`} onClose={onClose} busy={deleting}>
      {countError !== null ? (
        <Banner tone="error" role="alert">
          <p>{`Could not read project data. ${countError}`}</p>
          <button type="button" onClick={loadCounts}>
            Retry
          </button>
        </Banner>
      ) : counts === null ? (
        <SkeletonRows count={1} label="Project data" status="Counting…" />
      ) : (
        <p>{`This stops ${counts.running} running sessions and permanently removes the project, ${counts.workspaces} workspaces, ${counts.sessions} sessions (${counts.archived} archived), their stored output and all cost history. This cannot be undone.`}</p>
      )}
      <form onSubmit={(e) => void remove(e)} noValidate>
        <Field id="project-delete-confirm" label="Type the project name to confirm">
          <input id="project-delete-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </Field>
        {error !== null ? (
          <Banner tone="error" role="alert">
            <p>{error}</p>
          </Banner>
        ) : null}
        <div className="dialog-actions">
          <button className="dialog-cancel" type="button" ref={cancel} onClick={onClose} disabled={deleting}>
            Cancel
          </button>
          <button className="destructive" type="submit" disabled={!matches || counts === null || deleting || countError !== null} aria-busy={deleting}>
            {deleting ? 'Deleting…' : error !== null ? 'Try again' : 'Delete project permanently'}
          </button>
        </div>
      </form>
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

// New session (006 D12): workspace and harness are fixed by the frame. Blank name means the generated default (005).
export function NewSessionDialog({ workspace, workspaces, profiles, profileName, onStarted, onClose }: NewSessionDialogProps) {
  const [name, setName] = useState('');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [harnessId, setHarnessId] = useState(() => defaultNewSessionHarness(profiles, workspace.harnessProfileId));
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
          <Select id="session-new-workspace" value={workspace.id} disabled>
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="session-new-harness" label="Harness">
          <Select id="session-new-harness" value={harnessId} onChange={(e) => setHarnessId(e.target.value)} disabled={starting}>
            {selectableHarnesses(profiles, '').map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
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
          <Banner tone="error" role="alert">
            <p>{`${harnessLabel} is unavailable. Check Settings > Harnesses.`}</p>
          </Banner>
        ) : null}
        {error !== null ? (
          <Banner tone="error" role="alert">
            <p>{error}</p>
          </Banner>
        ) : null}
        <div className="dialog-actions">
          <button className="dialog-cancel" type="button" onClick={onClose} disabled={starting}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={starting || unavailable || directoryMissing} aria-busy={starting}>
            {starting ? 'Starting…' : 'Start session'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
