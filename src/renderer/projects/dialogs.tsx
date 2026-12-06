import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { HarnessProfileDto, ProjectDto, WorkspaceDto } from '../../shared/api';
import { selectableHarnesses } from '../harnessChoices';
import { STRINGS } from './strings';
import { Banner } from '../ui/Banner';
import { DialogClose } from '../ui/DialogClose';
import { Select } from '../ui/Select';

// Modal shell: focus moves in, Tab stays inside, Esc cancels, focus returns to the opener on close.
// `busy`: a request is in flight; Escape does not close the dialog then (the result must land in it).
export function Modal(props: { title: string; onClose(): void; busy?: boolean; describedBy?: string; wide?: boolean; output?: boolean; children: ReactNode }) {
  const { title, onClose, busy = false, describedBy, wide = false, output = false, children } = props;
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(document.activeElement as HTMLElement | null);

  useEffect(() => {
    const panel = panelRef.current;
    // With no field or button inside (the shortcut list), the panel takes focus, so Esc reaches it (018).
    (panel?.querySelector<HTMLElement>('[data-initial-focus]') ?? panel?.querySelector<HTMLElement>('input, select, textarea, button:not(.dialog-close)') ?? panel)?.focus();
    const returnTo = opener.current;
    return () => returnTo?.focus?.();
  }, []);

  // Esc closes the topmost dialog wherever the focus is (it used to need focus inside the panel, so it was lost
  // when focus sat on the body or in the terminal behind the backdrop). Capture on the window runs before the terminal
  // and the page. An open menu inside the dialog takes its own Escape first.
  useEffect(() => {
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== panelRef.current) return;
      if (document.querySelector('[role="menu"]') !== null) return;
      e.preventDefault();
      e.stopPropagation();
      if (!busy) onClose();
    };
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  }, [busy, onClose]);

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'Tab' || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>('input, select, textarea, button:not([disabled])'));
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="modal-backdrop">
      <div ref={panelRef} role="dialog" tabIndex={-1} aria-modal="true" aria-labelledby={titleId} aria-describedby={describedBy} className={output ? 'modal modal--output' : wide ? 'modal modal--wide' : 'modal'} onKeyDown={onKeyDown}>
        <DialogClose onClick={onClose} disabled={busy} />
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

// A field with its own error, linked with aria-describedby.
// `chevron`: a text input with a datalist keeps its free text; the app's chevron replaces the platform arrow (as on selects).
export function Field(props: { id: string; label: string; error?: string | null; hint?: string; chevron?: boolean; children: ReactNode }) {
  const hintId = `${props.id}-hint`;
  const errorId = `${props.id}-error`;
  const describedBy = [props.error ? errorId : null, props.hint ? hintId : null].filter(Boolean).join(' ') || undefined;
  // The control is the single child element; it gets aria-describedby so the error and hint are read with it, and aria-invalid while it has an error.
  const control = isValidElement(props.children) ? cloneElement(props.children, { 'aria-describedby': describedBy, ...(props.error ? { 'aria-invalid': true } : {}) } as Record<string, unknown>) : props.children;
  return (
    <div className="field">
      <label htmlFor={props.id}>{props.label}</label>
      {props.chevron ? <span className="select">{control}</span> : control}
      {props.hint ? (
        <p id={hintId} className="field-hint">
          {props.hint}
        </p>
      ) : null}
      {props.error ? (
        <p id={errorId} className="field-error" role="alert">
          {props.error}
        </p>
      ) : null}
    </div>
  );
}

// Directory: read-only, chosen with the native dialog only (004 Directory selection).
export function DirectoryField(props: { id: string; value: string | null; onChange(p: string | null): void; hint?: string }) {
  async function browse() {
    const picked = await window.seh.dialog.pickDirectory();
    if (picked) props.onChange(picked);
  }
  return (
    <Field id={props.id} label="Working directory" hint={props.hint}>
      <div className="directory-row">
        <input
          id={props.id}
          readOnly
          value={props.value ?? ''}
          placeholder="None"
          aria-describedby={props.hint ? `${props.id}-hint` : undefined}
        />
        <button type="button" onClick={() => void browse()}>
          Browse…
        </button>
        {props.value ? (
          <button type="button" onClick={() => props.onChange(null)}>
            Clear
          </button>
        ) : null}
      </div>
    </Field>
  );
}

function HarnessSelect(props: { id: string; value: string; profiles: HarnessProfileDto[]; onChange(id: string): void }) {
  return (
    <Field id={props.id} label="Harness">
      <Select
        id={props.id}
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      >
        <option value="">Choose a harness</option>
        {selectableHarnesses(props.profiles, props.value).map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.status.level === 'unavailable' ? ' (unavailable)' : ''}
            {p.status.level === 'warning' ? ' (warning)' : ''}
          </option>
        ))}
      </Select>
    </Field>
  );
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
        <button type="button" disabled={busy} onClick={() => void setUp()}>
          Set up…
        </button>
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
  const [harness, setHarness] = useState(props.project?.harnessProfileId ?? '');
  const [directory, setDirectory] = useState<string | null>(props.project?.directory ?? null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const noHarness = props.profiles.length === 0;
  const canSave = name.trim().length > 0 && harness !== '' && !noHarness && !saving;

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
        <Field id="project-name" label="Name">
          <input id="project-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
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
          <button className="dialog-cancel" type="button" onClick={props.onClose}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={!canSave}>
            {saving ? 'Saving…' : 'Save'}
          </button>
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
        <Field id="workspace-name" label="Name">
          <input id="workspace-name" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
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
          <button className="dialog-cancel" type="button" onClick={props.onClose}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={!canSave}>
            {saving ? 'Saving…' : 'Save'}
          </button>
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
        <Field id="pos-x" label="X" error={errors.x}>
          <input id="pos-x" inputMode="numeric" value={x} onChange={(e) => setX(e.target.value)} aria-invalid={errors.x ? true : undefined} />
        </Field>
        <Field id="pos-y" label="Y" error={errors.y}>
          <input id="pos-y" inputMode="numeric" value={y} onChange={(e) => setY(e.target.value)} aria-invalid={errors.y ? true : undefined} />
        </Field>
        <Field id="pos-columns" label="Columns" error={errors.columns}>
          <input id="pos-columns" inputMode="numeric" value={columns} onChange={(e) => setColumns(e.target.value)} aria-invalid={errors.columns ? true : undefined} />
        </Field>
        <Field id="pos-height" label="Height (px)" error={errors.height}>
          <input id="pos-height" inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value)} aria-invalid={errors.height ? true : undefined} />
        </Field>
        {error ? (
          <Banner tone="error" role="alert">
            {error}
          </Banner>
        ) : null}
        <div className="dialog-actions">
          <button className="dialog-cancel" type="button" onClick={props.onClose}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={saving || hasErrors}>
            {saving ? 'Saving…' : 'Save'}
          </button>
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
