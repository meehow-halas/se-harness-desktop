import { useCallback, useEffect, useRef, useState } from 'react';
import type { HarnessProfileDto, HarnessProfileInput, TmuxStatusDto } from '../../shared/api';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; profiles: HarnessProfileDto[] };

const STATUS_LABEL: Record<HarnessProfileDto['status']['level'], string> = {
  ready: 'Ready',
  warning: 'Warning',
  unavailable: 'Unavailable',
};

const TMUX_INSTALL = 'brew install tmux (macOS) or sudo apt install tmux (Ubuntu/Debian)';

function emptyInput(): HarnessProfileInput {
  return {
    name: '',
    builtIn: null,
    command: '',
    args: [],
    env: {},
    icon: '',
    defaultModel: null,
    modelTemplate: '',
    promptTemplate: '',
    usageAdapter: '',
    provider: null,
  };
}

function toInput(p: HarnessProfileDto): HarnessProfileInput {
  return { ...p, args: p.args, env: p.env };
}

export function HarnessesView() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [tmux, setTmux] = useState<TmuxStatusDto | null>(null);
  const [editing, setEditing] = useState<{ input: HarnessProfileInput; opener: HTMLElement | null } | null>(null);
  const [deleting, setDeleting] = useState<{ profile: HarnessProfileDto; opener: HTMLElement | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [profiles, tmuxStatus] = await Promise.all([window.seh.harness.list(), window.seh.harness.tmux()]);
      setLoad({ state: 'ready', profiles });
      setTmux(tmuxStatus);
    } catch (err) {
      setLoad({ state: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const restore = async () => {
    await window.seh.harness.restoreBuiltIns();
    setNotice('Built-in profiles restored.');
    await refresh();
  };

  return (
    <section aria-labelledby="harnesses-heading">
      <h2 id="harnesses-heading">Harnesses</h2>

      {tmux && !tmux.allowed && (
        <TmuxBanner reason={tmux.reason} command={tmux.command} />
      )}

      <div className="toolbar">
        <button type="button" onClick={(e) => setEditing({ input: emptyInput(), opener: e.currentTarget })}>
          New profile
        </button>
        <button type="button" onClick={() => void restore()}>
          Restore built-in profiles
        </button>
      </div>

      {notice && <p role="status">{notice}</p>}

      {load.state === 'loading' && <p role="status">Loading harness profiles…</p>}
      {load.state === 'error' && (
        <p role="alert">Could not load harness profiles: {load.message}. Restart the app or try again.</p>
      )}
      {load.state === 'ready' && load.profiles.length === 0 && (
        <p>No harness profiles. Create one, or restore the built-in profiles.</p>
      )}
      {load.state === 'ready' && load.profiles.length > 0 && (
        <table className="harness-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Command</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {load.profiles.map((p) => (
              <tr key={p.id} className={p.status.level === 'unavailable' ? 'is-unavailable' : undefined}>
                <td>{p.name}</td>
                <td title={p.resolvedPath ?? undefined}>{p.command}</td>
                <td>
                  <span className={`badge badge-${p.status.level}`} role="status">
                    {STATUS_LABEL[p.status.level]}
                  </span>
                  {p.status.reason && <span className="reason"> {p.status.reason}</span>}
                </td>
                <td className="row-actions">
                  <button
                    type="button"
                    aria-label={`Edit ${p.name}`}
                    onClick={(e) => setEditing({ input: toInput(p), opener: e.currentTarget })}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${p.name}`}
                    onClick={(e) => setDeleting({ profile: p, opener: e.currentTarget })}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {editing && (
        <ProfileDialog
          initial={editing.input}
          opener={editing.opener}
          onClose={(saved) => {
            setEditing(null);
            if (saved) {
              setNotice('Profile saved.');
              void refresh();
            }
          }}
        />
      )}

      {deleting && (
        <DeleteDialog
          profile={deleting.profile}
          candidates={load.state === 'ready' ? load.profiles.filter((p) => p.id !== deleting.profile.id) : []}
          opener={deleting.opener}
          onClose={(deleted) => {
            setDeleting(null);
            if (deleted) void refresh();
          }}
        />
      )}
    </section>
  );
}

function TmuxBanner({ reason, command }: { reason: string; command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="banner" role="alert">
      <p>
        {reason} tmux 3.4 or newer is required; session start is disabled until it is updated.
      </p>
      <p>
        Update: <code>{command}</code>{' '}
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(TMUX_INSTALL).then(() => setCopied(true));
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </p>
    </div>
  );
}

function ProfileDialog({
  initial,
  opener,
  onClose,
}: {
  initial: HarnessProfileInput;
  opener: HTMLElement | null;
  onClose: (saved: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(initial);
  const [argsText, setArgsText] = useState(initial.args.join('\n'));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
    return () => opener?.focus();
  }, [opener]);

  const isOmp = form.builtIn === 'omp';
  const providerMissing = isOmp && (form.provider ?? '').trim() === '';
  const nameMissing = form.name.trim() === '';
  const commandMissing = form.command.trim() === '';
  const invalid = nameMissing || commandMissing || providerMissing;

  const set = <K extends keyof HarnessProfileInput>(key: K, value: HarnessProfileInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const save = async () => {
    if (invalid || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await window.seh.harness.save({
        ...form,
        args: argsText.split('\n').map((s) => s.trim()).filter(Boolean),
        provider: form.provider?.trim() ? form.provider.trim() : null,
      });
      ref.current?.close();
      onClose(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="profile-title"
      onCancel={() => onClose(false)}
      onClose={() => onClose(false)}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <h3 id="profile-title">{form.id ? 'Edit profile' : 'New profile'}</h3>

        <label>
          Name
          <input value={form.name} onChange={(e) => set('name', e.target.value)} required aria-invalid={nameMissing} />
        </label>
        {nameMissing && <p className="field-error">Enter a name.</p>}

        <label>
          Command
          <input
            value={form.command}
            onChange={(e) => set('command', e.target.value)}
            required
            aria-invalid={commandMissing}
          />
        </label>
        {commandMissing && <p className="field-error">Enter a command.</p>}

        <label>
          Provider
          <input
            value={form.provider ?? ''}
            onChange={(e) => set('provider', e.target.value)}
            aria-describedby="provider-help provider-error"
            aria-invalid={providerMissing}
            required={isOmp}
          />
        </label>
        <p id="provider-help" className="help">
          Used to price usage when the harness does not report its provider (omp).
        </p>
        {providerMissing && (
          <p id="provider-error" className="field-error">
            Enter a provider, for example anthropic.
          </p>
        )}

        <label>
          Arguments (one per line)
          <textarea value={argsText} onChange={(e) => setArgsText(e.target.value)} rows={3} />
        </label>

        <label>
          Model argument template
          <input
            className="mono"
            value={form.modelTemplate}
            onChange={(e) => set('modelTemplate', e.target.value)}
            aria-describedby="template-help"
          />
        </label>
        <label>
          Initial prompt argument template
          <input
            className="mono"
            value={form.promptTemplate}
            onChange={(e) => set('promptTemplate', e.target.value)}
            aria-describedby="template-help"
          />
        </label>
        <p id="template-help" className="help">
          {'{model} / {prompt} is replaced by one argument.'}
        </p>

        {error && <p role="alert" className="field-error">{error}</p>}

        <div className="dialog-actions">
          <button type="button" onClick={() => ref.current?.close()}>
            Cancel
          </button>
          <button type="submit" disabled={invalid || submitting}>
            Save
          </button>
        </div>
      </form>
    </dialog>
  );
}

function DeleteDialog({
  profile,
  candidates,
  opener,
  onClose,
}: {
  profile: HarnessProfileDto;
  candidates: HarnessProfileDto[];
  opener: HTMLElement | null;
  onClose: (deleted: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [replacement, setReplacement] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    ref.current?.showModal();
    cancelRef.current?.focus();
    return () => opener?.focus();
  }, [opener]);

  // No project or workspace uses a profile yet (004 adds them), so the replacement is optional for now.
  const remove = async () => {
    try {
      await window.seh.harness.remove(profile.id, replacement || undefined);
      ref.current?.close();
      onClose(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <dialog ref={ref} aria-labelledby="delete-title" onCancel={() => onClose(false)} onClose={() => onClose(false)}>
      <h3 id="delete-title">Delete {profile.name}?</h3>
      <p>Projects and workspaces that use this profile are listed here once they exist. This cannot be undone.</p>
      <label>
        Replacement profile
        <select value={replacement} onChange={(e) => setReplacement(e.target.value)}>
          <option value="">None</option>
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert" className="field-error">{error}</p>}
      <div className="dialog-actions">
        <button ref={cancelRef} type="button" onClick={() => ref.current?.close()}>
          Cancel
        </button>
        <button type="button" onClick={() => void remove()}>
          Delete
        </button>
      </div>
    </dialog>
  );
}
