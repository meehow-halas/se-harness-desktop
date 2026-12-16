import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { HarnessProfileDto, ProjectDto, WorkspaceDto } from '../../shared/api';
import { selectableHarnesses } from '../harnessChoices';
import { STRINGS } from './strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Modal } from '../ui/Dialog';
import { Select, TextField } from '../ui/Forms';

// Directory: read-only, chosen with the native dialog only (004 Directory selection).
export function DirectoryField(props: { id: string; value: string | null; onChange(p: string | null): void; hint?: string }) {
  async function browse() {
    const picked = await window.seh.dialog.pickDirectory();
    if (picked) props.onChange(picked);
  }
  return (
    <div className="directory-field">
      <TextField
        id={props.id}
        label="Working directory"
        value={props.value ?? ''}
        placeholder="None"
        readOnly
        hint={props.hint}
        suffix={
          <>
            {props.value ? (
              <Button iconOnly compact aria-label="Clear working directory" title="Clear" onPress={() => props.onChange(null)}>
                <Icon name="close" />
              </Button>
            ) : null}
            <Button iconOnly compact aria-label="Browse for a working directory" title="Browse…" onPress={() => void browse()}>
              <Icon name="folder" />
            </Button>
          </>
        }
      />
    </div>
  );
}

function HarnessSelect(props: { id: string; value: string; profiles: HarnessProfileDto[]; onChange(id: string): void }) {
  const options = [
    { id: '', label: 'Choose a harness' },
    ...selectableHarnesses(props.profiles, props.value).map((p) => ({
      id: p.id,
      label: `${p.name}${p.status.level === 'unavailable' ? ' (unavailable)' : ''}${p.status.level === 'warning' ? ' (warning)' : ''}`,
    })),
  ];
  return <Select id={props.id} label="Harness" selectedKey={props.value} onSelectionChange={props.onChange} options={options} />;
}

// 010 D5: Status off for this folder (the user declined Cursor status tracking). "Set up…" clears the decline
// and reopens the consent dialog (D1). Shown only when the caller passes a directory and an action.
function CursorStatusBanner(props: { directory: string; onSetUp(): Promise<void> }) {
  const { directory, onSetUp } = props;
  const [declined, setDeclined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void window.seh.cursorHooks.declined(directory).then((value) => {
      if (live) setDeclined(value);
    });
    return () => {
      live = false;
    };
  }, [directory]);

  // The banner hides only after a successful Set up; on failure it stays and shows the reason.
  async function setUp() {
    setBusy(true);
    setError(null);
    try {
      await onSetUp();
      setDeclined(false);
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (!declined) return null;
  return (
    <>
      <Banner role="status">
        Status tracking for Cursor is off in this folder.{' '}
        <Button type="button" isDisabled={busy} onPress={() => void setUp()}>
          Set up…
        </Button>
      </Banner>
      {error ? (
        <Banner tone="error" role="alert">
          {error}
        </Banner>
      ) : null}
    </>
  );
}

interface ProjectDialogProps {
  project: ProjectDto | null; // null = new
  profiles: HarnessProfileDto[];
  onSave(input: { name: string; harnessProfileId: string; directory: string | null }): Promise<void>;
  onClose(): void;
  // Saved directory of a Cursor project (Edit only): enables the D5 banner.
  cursorDirectory?: string | null;
  onSetUpCursor?(directory: string): Promise<void>;
}

export function ProjectDialog(props: ProjectDialogProps) {
  const [name, setName] = useState(props.project?.name ?? '');
  // A new project starts with the default harness (one profile is the default).
  const [harness, setHarness] = useState(props.project?.harnessProfileId ?? props.profiles.find((p) => p.isDefault)?.id ?? '');
  const [directory, setDirectory] = useState<string | null>(props.project?.directory ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const noHarness = props.profiles.length === 0;
  const canSave = name.trim().length > 0 && harness !== '' && !noHarness && directory !== null && !saving;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      await props.onSave({ name, harnessProfileId: harness, directory });
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={props.project ? 'Edit project' : 'New project'} onClose={props.onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        {noHarness ? (
          <Banner role="status">
            {STRINGS.noHarness}
          </Banner>
        ) : null}
        <TextField id="project-name" label="Name" value={name} onChange={setName} autoFocus />
        <HarnessSelect id="project-harness" value={harness} profiles={props.profiles} onChange={setHarness} />
        {props.project ? <p className="field-hint">{STRINGS.harnessSoon}</p> : null}
        <DirectoryField id="project-directory" value={directory} onChange={setDirectory} />
        {props.cursorDirectory && props.onSetUpCursor ? (
          <CursorStatusBanner directory={props.cursorDirectory} onSetUp={() => props.onSetUpCursor!(props.cursorDirectory!)} />
        ) : null}
        {error ? (
          <Banner tone="error" role="alert">
            {error}
          </Banner>
        ) : null}
        <div className="dialog-actions">
          <Button className="dialog-cancel" type="button" onPress={props.onClose}>
            Cancel
          </Button>
          <Button className="primary" type="submit" isDisabled={!canSave}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface WorkspaceDialogProps {
  workspace: WorkspaceDto | null; // null = new
  project: ProjectDto;
  profiles: HarnessProfileDto[];
  onSave(input: { name: string; harnessProfileId: string; directory: string | null }): Promise<void>;
  onClose(): void;
  // Saved directory of a Cursor workspace (Edit only): enables the D5 banner.
  cursorDirectory?: string | null;
  onSetUpCursor?(directory: string): Promise<void>;
}

export function WorkspaceDialog(props: WorkspaceDialogProps) {
  const [name, setName] = useState(props.workspace?.name ?? '');
  const [harness, setHarness] = useState(props.workspace?.harnessProfileId ?? props.project.harnessProfileId);
  const [directory, setDirectory] = useState<string | null>(props.workspace?.directory ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const canSave = name.trim().length > 0 && harness !== '' && !saving;
  const projectDirectoryHint = `Uses project directory: ${props.project.directory ?? 'none'}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      await props.onSave({ name, harnessProfileId: harness, directory });
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={props.workspace ? 'Edit workspace' : 'New workspace'} onClose={props.onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <TextField id="workspace-name" label="Name" value={name} onChange={setName} autoFocus />
        <HarnessSelect id="workspace-harness" value={harness} profiles={props.profiles} onChange={setHarness} />
        {props.workspace ? <p className="field-hint">{STRINGS.harnessSoon}</p> : null}
        <DirectoryField
          id="workspace-directory"
          value={directory}
          onChange={setDirectory}
          hint={directory ? undefined : projectDirectoryHint}
        />
        {props.cursorDirectory && props.onSetUpCursor ? (
          <CursorStatusBanner directory={props.cursorDirectory} onSetUp={() => props.onSetUpCursor!(props.cursorDirectory!)} />
        ) : null}
        {error ? (
          <Banner tone="error" role="alert">
            {error}
          </Banner>
        ) : null}
        <div className="dialog-actions">
          <Button className="dialog-cancel" type="button" onPress={props.onClose}>
            Cancel
          </Button>
          <Button className="primary" type="submit" isDisabled={!canSave}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export interface PositionValues {
  x: number;
  y: number;
  columns: number;
  height: number;
}

export function PositionDialog(props: {
  name: string;
  values: PositionValues;
  onSave(values: PositionValues): Promise<string | null>; // returns a form-level error text or null
  onClose(): void;
}) {
  const [x, setX] = useState(String(props.values.x));
  const [y, setY] = useState(String(props.values.y));
  const [columns, setColumns] = useState(String(props.values.columns));
  const [height, setHeight] = useState(String(props.values.height));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const parsed = { x: parseWhole(x), y: parseWhole(y), columns: parseWhole(columns), height: parseWhole(height) };
  const fieldError = (value: number | null, min: number): string | null =>
    value === null || value < min ? (min > 0 ? `Enter a whole number, ${min} or more.` : 'Enter a whole number.') : null;
  const errors = {
    x: fieldError(parsed.x, Number.MIN_SAFE_INTEGER),
    y: fieldError(parsed.y, Number.MIN_SAFE_INTEGER),
    columns: fieldError(parsed.columns, 1),
    height: fieldError(parsed.height, 1),
  };
  const hasErrors = Object.values(errors).some((e) => e !== null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (hasErrors || saving) return;
    const values = { x: parsed.x as number, y: parsed.y as number, columns: parsed.columns as number, height: parsed.height as number };
    setSaving(true);
    const result = await props.onSave(values);
    setSaving(false);
    if (result) setError(result);
    else props.onClose();
  }

  return (
    <Modal title={`Position and size: ${props.name}`} onClose={props.onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <TextField id="pos-x" label="X" inputMode="numeric" value={x} onChange={setX} error={errors.x} autoFocus />
        <TextField id="pos-y" label="Y" inputMode="numeric" value={y} onChange={setY} error={errors.y} />
        <TextField id="pos-columns" label="Columns" inputMode="numeric" value={columns} onChange={setColumns} error={errors.columns} />
        <TextField id="pos-height" label="Height (px)" inputMode="numeric" value={height} onChange={setHeight} error={errors.height} />
        {error ? (
          <Banner tone="error" role="alert">
            {error}
          </Banner>
        ) : null}
        <div className="dialog-actions">
          <Button className="dialog-cancel" type="button" onPress={props.onClose}>
            Cancel
          </Button>
          <Button className="primary" type="submit" isDisabled={saving || hasErrors}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// Text to a whole number; blank or fractional input is null (never coerced to 0).
function parseWhole(text: string): number | null {
  if (text.trim() === '') return null;
  const n = Number(text);
  return Number.isInteger(n) ? n : null;
}
