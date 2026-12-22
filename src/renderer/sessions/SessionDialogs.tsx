import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  HarnessProfileDto,
  ProjectDeleteResultDto,
  SessionDto,
  WorkspaceDeleteCountsDto,
  WorkspaceDto,
} from '../../shared/api';
import { STRINGS } from '../projects/strings';
import { defaultNewSessionHarness, selectableHarnesses } from '../harnessChoices';
import { DirectoryField } from '../projects/dialogs';
import { Modal } from '../ui/Dialog';
import { viewportCells } from './viewportCells';
import { RESUME_COLS, RESUME_ROWS } from './useSessionResume';
import { Banner } from '../ui/Banner';
import { reasonOf } from '../projects/reasonOf';
import { SkeletonRows } from '../ui/Skeleton';
import { Select, TextField } from '../ui/Forms';
import { Button } from '../ui/Button';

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
        <TextField id="session-name" label="Session name" value={name} onChange={setName} error={fieldError} inputRef={inputRef} autoFocus />
        {error !== null ? (
          <Banner tone="error" role="alert">
            <p>{error}</p>
            <Button className="primary" type="submit">Try again</Button>
          </Banner>
        ) : null}
        <div className="dialog-actions">
          <Button className="dialog-cancel" type="button" onPress={onClose}>
            Cancel
          </Button>
          <Button className="primary" type="submit" isDisabled={fieldError !== null || saving} aria-busy={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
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
        <Button className="dialog-cancel" type="button" onPress={onClose} isDisabled={ending}>
          Cancel
        </Button>
        <Button className="destructive" type="button" onPress={() => void end()} isDisabled={ending} aria-busy={ending}>
          {ending ? 'Ending…' : error !== null ? 'Try again' : 'End session'}
        </Button>
      </div>
    </Modal>
  );
}

interface RestartSessionDialogProps {
  session: SessionDto;
  // False once the session stopped running by itself: there is nothing left to restart.
  running: boolean;
  // True while the restart call is in flight, false once it returned (whatever the outcome).
  onBusy(busy: boolean): void;
  onRestarted(session: SessionDto): void;
  // The harness was stopped and the new start failed: the session is `killed`.
  onStartFailed(session: SessionDto, reason: string): void;
  onClose(): void;
}

// Restart harness (087): stop and start on the same conversation in one main-process call. Cancel has the initial focus.
export function RestartSessionDialog({ session, running, onBusy, onRestarted, onStartFailed, onClose }: RestartSessionDialogProps) {
  const [restarting, setRestarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);
  const gone = stopped || (!running && !restarting);

  async function restart() {
    if (restarting || gone) return;
    setRestarting(true);
    setError(null);
    onBusy(true);
    try {
      const restarted = await window.seh.sessions.restart(session.id, RESUME_COLS, RESUME_ROWS);
      onBusy(false);
      onRestarted(restarted);
    } catch (err) {
      const reason = reasonOf(err);
      // The row says which half failed: still running (the stop), or `killed` (the new start).
      const row = await window.seh.sessions.list(session.workspaceId).then(
        (list) => list.find((s) => s.id === session.id),
        () => undefined,
      );
      onBusy(false);
      // Ended by itself before anything was signalled: main refuses with this text.
      const endedByItself = `${reason}.` === STRINGS.restart.notRunning;
      if (row?.status === 'killed' && !endedByItself) {
        onStartFailed(row, reason);
        return;
      }
      if (endedByItself || (row !== undefined && row.status !== 'running')) setStopped(true);
      else setError(STRINGS.restart.stopFailed(`${reason}.`));
      setRestarting(false);
    }
  }

  const label = restarting ? STRINGS.restart.restarting : error !== null ? STRINGS.restart.tryAgain : STRINGS.restart.confirm;
  return (
    <Modal title={STRINGS.restart.title(session.name)} onClose={onClose} busy={restarting}>
      <p>{STRINGS.restart.body}</p>
      {gone ? (
        <Banner tone="error" role="alert">
          <p>{STRINGS.restart.notRunning}</p>
        </Banner>
      ) : error !== null ? (
        <Banner tone="error" role="alert">
          <p>{error}</p>
        </Banner>
      ) : null}
      <div className="dialog-actions">
        <Button className="dialog-cancel" type="button" ref={cancel} onPress={onClose} isDisabled={restarting}>
          {STRINGS.restart.cancel}
        </Button>
        <Button className="destructive" type="button" onPress={() => void restart()} isDisabled={restarting || gone} aria-busy={restarting}>
          {/* All three labels take the same grid cell, so the button keeps the width of the longest one. */}
          <span className="button-stack">
            {[STRINGS.restart.confirm, STRINGS.restart.restarting, STRINGS.restart.tryAgain].map((text) => (
              <span key={text} aria-hidden={text !== label} className={text === label ? undefined : 'button-stack__spare'}>
                {text}
              </span>
            ))}
          </span>
        </Button>
      </div>
    </Modal>
  );
}

// Permanent delete of one archived session (048): modelled on DeleteArchivedWorkspaceDialog. Cancel has the initial
// focus; the confirm button is destructive. Irreversible: the session, its stored output and cost rows are removed.
export function DeleteArchivedSessionDialog({ session, onDeleted, onClose }: { session: { id: string; name: string }; onDeleted(): void; onClose(): void }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);

  async function remove() {
    if (deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await window.seh.projects.deleteSessionPermanently(session.id);
      onDeleted();
    } catch (err) {
      setError(`Could not delete "${session.name}" permanently. ${reasonOf(err)}. The session stays archived.`);
      setDeleting(false);
    }
  }

  return (
    <Modal title={`Delete session "${session.name}" permanently?`} onClose={onClose} busy={deleting}>
      <p>
        This removes the session, its stored output and its cost history. This cannot be undone.
      </p>
      {error !== null ? (
        <Banner tone="error" role="alert">
          <p>{error}</p>
        </Banner>
      ) : null}
      <div className="dialog-actions">
        <Button className="dialog-cancel" type="button" ref={cancel} onPress={onClose} isDisabled={deleting}>
          Cancel
        </Button>
        <Button className="destructive" type="button" onPress={() => void remove()} isDisabled={deleting} aria-busy={deleting}>
          {deleting ? 'Deleting…' : error !== null ? 'Try again' : 'Delete permanently'}
        </Button>
      </div>
    </Modal>
  );
}

// Archive session (014, renamed 048): the session moves to the archive; its cost history and stored output stay, and it
// can be restored from the project's Archive tab. Reversible, so the confirm button is not destructive-styled.
// Cancel has the initial focus.
export function ArchiveSessionDialog({ session, onArchived, onClose }: { session: SessionDto; onArchived(): void; onClose(): void }) {
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);

  async function archive() {
    if (archiving) return;
    setArchiving(true);
    setError(null);
    try {
      await window.seh.sessions.archive(session.id);
      onArchived();
    } catch (err) {
      setError(`Could not archive the session. ${reasonOf(err)}`);
    } finally {
      setArchiving(false);
    }
  }

  const running = session.status === 'running';
  return (
    <Modal title={`Archive session "${session.name}"?`} onClose={onClose} busy={archiving}>
      <p>
        {running ? 'The running session is stopped first. ' : ''}
        Its output and cost history are kept. You can restore it from the project&apos;s Archive tab.
      </p>
      {error !== null ? (
        <Banner tone="error" role="alert">
          <p>{error}</p>
        </Banner>
      ) : null}
      <div className="dialog-actions">
        <Button className="dialog-cancel" type="button" ref={cancel} onPress={onClose} isDisabled={archiving}>
          Cancel
        </Button>
        <Button type="button" onPress={() => void archive()} isDisabled={archiving} aria-busy={archiving}>
          {archiving ? 'Archiving…' : error !== null ? 'Try again' : 'Archive session'}
        </Button>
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
        <Button className="dialog-cancel" type="button" ref={cancel} onPress={onClose} isDisabled={deleting}>
          Cancel
        </Button>
        <Button className="destructive" type="button" onPress={() => void remove()} isDisabled={deleting} aria-busy={deleting}>
          {deleting ? 'Deleting…' : error !== null ? 'Try again' : 'Delete workspace'}
        </Button>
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
        <Button className="dialog-cancel" type="button" ref={cancel} onPress={onClose} isDisabled={archiving}>
          Cancel
        </Button>
        <Button type="button" onPress={() => void archive()} isDisabled={archiving} aria-busy={archiving}>
          {archiving ? 'Archiving…' : error !== null ? 'Try again' : 'Archive project'}
        </Button>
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
          <Button type="button" onPress={loadCounts}>
            Retry
          </Button>
        </Banner>
      ) : counts === null ? (
        <SkeletonRows count={1} label="Project data" status="Counting…" />
      ) : (
        <p>{`This stops ${counts.running} running sessions and permanently removes the project, ${counts.workspaces} workspaces, ${counts.sessions} sessions (${counts.archived} archived), their stored output and all cost history. This cannot be undone.`}</p>
      )}
      <form onSubmit={(e) => void remove(e)} noValidate>
        <TextField id="project-delete-confirm" label="Type the project name to confirm" value={typed} onChange={setTyped} autoComplete="off" />
        {error !== null ? (
          <Banner tone="error" role="alert">
            <p>{error}</p>
          </Banner>
        ) : null}
        <div className="dialog-actions">
          <Button className="dialog-cancel" type="button" ref={cancel} onPress={onClose} isDisabled={deleting}>
            Cancel
          </Button>
          <Button className="destructive" type="submit" isDisabled={!matches || counts === null || deleting || countError !== null} aria-busy={deleting}>
            {deleting ? 'Deleting…' : error !== null ? 'Try again' : 'Delete project permanently'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Permanent delete of an archived workspace (028): counts, then a confirmation without a name field. The first step
// (archive) already happened, so this is the second deliberate step. Cancel has the initial focus.
export function DeleteArchivedWorkspaceDialog({
  workspace,
  onDeleted,
  onClose,
}: {
  workspace: { id: string; name: string };
  onDeleted(result: WorkspaceDeleteCountsDto): void;
  onClose(): void;
}) {
  const [counts, setCounts] = useState<WorkspaceDeleteCountsDto | null>(null);
  const [countError, setCountError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);

  const loadCounts = useCallback(() => {
    setCountError(null);
    window.seh.projects.workspaceDeleteCounts(workspace.id).then(setCounts, (err: unknown) => setCountError(reasonOf(err)));
  }, [workspace.id]);
  useEffect(() => loadCounts(), [loadCounts]);

  async function remove() {
    if (deleting || counts === null) return;
    setDeleting(true);
    setError(null);
    try {
      onDeleted(await window.seh.projects.deleteWorkspace(workspace.id));
    } catch (err) {
      setError(STRINGS.deleteWorkspace.failed(reasonOf(err)));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal title={STRINGS.deleteWorkspace.title(workspace.name)} onClose={onClose} busy={deleting}>
      {countError !== null ? (
        <Banner tone="error" role="alert">
          <p>{`${STRINGS.deleteWorkspace.countError} ${countError}`}</p>
          <Button type="button" onPress={loadCounts}>
            {STRINGS.retry}
          </Button>
        </Banner>
      ) : counts === null ? (
        <SkeletonRows count={1} label={STRINGS.deleteWorkspace.workspaceData} status={STRINGS.deleteWorkspace.counting} />
      ) : (
        <p>{STRINGS.deleteWorkspace.body(counts.sessions, counts.archived)}</p>
      )}
      {error !== null ? (
        <Banner tone="error" role="alert">
          <p>{error}</p>
        </Banner>
      ) : null}
      <div className="dialog-actions">
        <Button className="dialog-cancel" type="button" ref={cancel} onPress={onClose} isDisabled={deleting}>
          {STRINGS.deleteWorkspace.cancel}
        </Button>
        <Button
          className="destructive"
          type="button"
          onPress={() => void remove()}
          isDisabled={counts === null || countError !== null || deleting}
          aria-busy={deleting}
        >
          {deleting
            ? STRINGS.deleteWorkspace.deleting
            : error !== null
              ? STRINGS.deleteWorkspace.tryAgain
              : STRINGS.deleteWorkspace.confirm}
        </Button>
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
        <Select id="session-new-workspace" label="Workspace" selectedKey={workspace.id} options={workspaces.map((w) => ({ id: w.id, label: w.name }))} onSelectionChange={() => undefined} disabled />
        <Select
          id="session-new-harness"
          label="Harness"
          selectedKey={harnessId}
          onSelectionChange={setHarnessId}
          options={selectableHarnesses(profiles, '').map((p) => ({ id: p.id, label: p.name }))}
          disabled={starting}
        />
        <DirectoryField id="session-new-directory" value={directory} onChange={setDirectory} hint={directoryHint} />
        {directoryError !== null ? (
          <p role="alert" className="field-error">
            {directoryError}
          </p>
        ) : null}
        <TextField id="session-new-name" label="Session name (optional)" hint="Empty: a generated name is used." value={name} onChange={setName} placeholder={`${harnessLabel} <n>`} />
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
          <Button className="dialog-cancel" type="button" onPress={onClose} isDisabled={starting}>
            Cancel
          </Button>
          <Button className="primary" type="submit" isDisabled={starting || unavailable || directoryMissing} aria-busy={starting}>
            {starting ? 'Starting…' : 'Start session'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
