import { useCallback, useEffect, useRef, useState } from 'react';
import type { HarnessProfileDto, HarnessProfileInput, TmuxStatusDto } from '../../shared/api';
import { Banner } from '../ui/Banner';
import { RowMenu } from '../ui/RowMenu';
import { SkeletonRows } from '../ui/Skeleton';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Dialog';
import { Select, TextAreaField, TextField } from '../ui/Forms';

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
  return { ...p };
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

  // Exactly one default: the store moves it, so the list is read again.
  const setDefault = async (id: string) => {
    await window.seh.harness.setDefault(id);
    setNotice('Default harness set.');
    await refresh();
  };

  const restore = async () => {
    await window.seh.harness.restoreBuiltIns();
    setNotice('Built-in profiles restored.');
    await refresh();
  };

  const empty = load.state === 'ready' && load.profiles.length === 0;
  const newProfile = (opener: HTMLElement) => setEditing({ input: emptyInput(), opener });

  return (
    <section aria-labelledby="harnesses-heading">
      <h2 id="harnesses-heading">Harnesses</h2>

      {tmux && !tmux.allowed && (
        <TmuxBanner reason={tmux.reason} command={tmux.command} />
      )}

      {empty ? null : (
        <div className="toolbar">
          <Button type="button" className="primary" onPress={(e) => newProfile((e.target as HTMLElement))}>
            New profile
          </Button>
          <RowMenu label="Harness page actions" items={[{ key: 'restore', label: 'Restore built-in profiles', onSelect: () => void restore() }]} />
        </div>
      )}

      {notice && <p role="status">{notice}</p>}

      {load.state === 'loading' && <SkeletonRows count={3} label="Loading harness profiles" status="Loading harness profiles…" />}
      {load.state === 'error' && (
        <Banner tone="error" role="alert">
          <p>Could not load harness profiles: {load.message}. Restart the app or try again.</p>
          <Button type="button" onPress={() => void refresh()}>
            Retry
          </Button>
        </Banner>
      )}
      {empty && (
        <div className="empty-state">
          <p>No harness profiles. Create one, or restore the built-in profiles.</p>
          <div className="empty-state__actions">
            <Button type="button" className="primary" onPress={(e) => newProfile((e.target as HTMLElement))}>
              New profile
            </Button>
            <Button type="button" onPress={() => void restore()}>
              Restore built-in profiles
            </Button>
          </div>
        </div>
      )}
      {load.state === 'ready' && load.profiles.length > 0 && (
        <ul className="harness-list" aria-label="Harness profiles">
          {load.profiles.map((p) => (
            <HarnessRow
              key={p.id}
              profile={p}
              onEdit={(opener) => setEditing({ input: toInput(p), opener })}
              onDelete={(opener) => setDeleting({ profile: p, opener })}
              onSetDefault={() => void setDefault(p.id)}
            />
          ))}
        </ul>
      )}

      {editing && (
        <ProfileDialog
          initial={editing.input}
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
          onClose={(deleted) => {
            setDeleting(null);
            if (deleted) void refresh();
          }}
        />
      )}
    </section>
  );
}

// One profile (017): the name button covers the row, so a click anywhere on it edits; the menu holds Edit and Delete.
export function HarnessRow({
  profile,
  onEdit,
  onDelete,
  onSetDefault,
}: {
  profile: HarnessProfileDto;
  onEdit(opener: HTMLElement): void;
  onDelete(opener: HTMLElement): void;
  onSetDefault(): void;
}) {
  // The menu returns focus to its button before the item runs, so that button is the dialog's opener.
  const opener = () => document.activeElement as HTMLElement;
  return (
    <li className={profile.status.level === 'unavailable' ? 'harness-row is-unavailable' : 'harness-row'}>
      {/* The button covers the row, so the full resolved path (003) is its tooltip. */}
      <Button type="button" className="harness-row__name" title={profile.resolvedPath ?? undefined} onPress={(e) => onEdit((e.target as HTMLElement))}>
        {profile.name}
      </Button>
      {profile.isDefault && <span className="badge badge-ready harness-row__default">Default</span>}
      <span className="harness-row__command mono">
        {profile.command}
      </span>
      <span className="harness-row__status">
        <span className={`badge badge-${profile.status.level}`} role="status">
          {STATUS_LABEL[profile.status.level]}
        </span>
        {profile.status.reason && <span className="reason">{profile.status.reason}</span>}
      </span>
      <RowMenu
        label={`Actions for ${profile.name}`}
        items={[
          { key: 'edit', menuKey: 'E', label: 'Edit', ariaLabel: `Edit ${profile.name}`, onSelect: () => onEdit(opener()) },
          ...(profile.isDefault ? [] : [{ key: 'default', label: 'Set as default', ariaLabel: `Set ${profile.name} as default`, onSelect: onSetDefault }]),
          { key: 'delete', label: 'Delete', ariaLabel: `Delete ${profile.name}`, danger: true, separatorBefore: true, onSelect: () => onDelete(opener()) },
        ]}
      />
    </li>
  );
}

function TmuxBanner({ reason, command }: { reason: string; command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Banner tone="error" role="alert">
      <p>
        {reason} tmux 3.4 or newer is required; session start is disabled until it is updated.
      </p>
      <p>
        Update: <code>{command}</code>{' '}
        <Button
          type="button"
          onPress={() => {
            void navigator.clipboard.writeText(TMUX_INSTALL).then(() => setCopied(true));
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </p>
    </Banner>
  );
}

function ProfileDialog({ initial, onClose }: { initial: HarnessProfileInput; onClose: (saved: boolean) => void }) {
  const [form, setForm] = useState(initial);
  const [argsText, setArgsText] = useState(initial.args.join('\n'));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      onClose(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Esc and the close button are ignored while the save is in flight (018): the result must land here.
  return (
    <Modal title={form.id ? 'Edit profile' : 'New profile'} busy={submitting} onClose={() => onClose(false)}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <TextField id="profile-name" label="Name" value={form.name} onChange={(v) => set('name', v)} error={nameMissing ? 'Enter a name.' : null} autoFocus />
        <TextField id="profile-command" label="Command" value={form.command} onChange={(v) => set('command', v)} error={commandMissing ? 'Enter a command.' : null} />
        <TextField
          id="profile-provider"
          label="Provider"
          value={form.provider ?? ''}
          onChange={(v) => set('provider', v)}
          hint="Used to price usage when the harness does not report its provider (omp)."
          error={providerMissing ? 'Enter a provider, for example anthropic.' : null}
        />
        <TextAreaField id="profile-args" label="Arguments (one per line)" value={argsText} onChange={setArgsText} rows={3} />
        <TextField id="profile-model-template" label="Model argument template" value={form.modelTemplate} onChange={(v) => set('modelTemplate', v)} inputClassName="mono" hint="{model} / {prompt} is replaced by one argument." />
        <TextField id="profile-prompt-template" label="Initial prompt argument template" value={form.promptTemplate} onChange={(v) => set('promptTemplate', v)} inputClassName="mono" />

        {error && <p role="alert" className="field-error">{error}</p>}

        <div className="dialog-actions">
          <Button className="dialog-cancel" type="button" onPress={() => onClose(false)} isDisabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" className="primary" isDisabled={invalid || submitting}>
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DeleteDialog({
  profile,
  candidates,
  onClose,
}: {
  profile: HarnessProfileDto;
  candidates: HarnessProfileDto[];
  onClose: (deleted: boolean) => void;
}) {
  const [replacement, setReplacement] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  // No project or workspace uses a profile yet (004 adds them), so the replacement is optional for now.
  const remove = async () => {
    if (removing) return;
    setRemoving(true);
    try {
      await window.seh.harness.remove(profile.id, replacement || undefined);
      onClose(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Modal title={`Delete ${profile.name}?`} busy={removing} onClose={() => onClose(false)}>
      <p>Projects and workspaces that use this profile are listed here once they exist. This cannot be undone.</p>
      <Select
        id="delete-replacement"
        label="Replacement profile"
        selectedKey={replacement}
        onSelectionChange={setReplacement}
        options={[{ id: '', label: 'None' }, ...candidates.map((c) => ({ id: c.id, label: c.name }))]}
      />
      {error && <p role="alert" className="field-error">{error}</p>}
      <div className="dialog-actions">
        <Button className="dialog-cancel" type="button" autoFocus onPress={() => onClose(false)}>
          Cancel
        </Button>
        <Button type="button" className="destructive" isDisabled={removing} aria-busy={removing} onPress={() => void remove()}>
          Delete
        </Button>
      </div>
    </Modal>
  );
}
