import { useEffect, useId, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { normalizeTitle } from '../../shared/sehTitle';
import { reasonOf } from '../projects/reasonOf';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Dialog';
import { TextField } from '../ui/Forms';
import { Icon } from '../ui/Icon';

const text = STRINGS.tasks.retitle;

// The entry in a preview head (128). With a reason it stays focusable, does nothing and says why.
export function ChangeTitleButton({ file, reason, onPress }: { file: string | null; reason: string | null; onPress(): void }) {
  const reasonId = useId();
  return (
    <>
      <Button
        type="button"
        iconOnly
        className="icon-button compact tasks-doc__retitle"
        aria-label={text.title}
        title={reason ?? text.title}
        softDisabled={reason !== null}
        aria-describedby={reason === null ? undefined : reasonId}
        data-retitle={file ?? undefined}
        onPress={onPress}
      >
        <Icon name="edit" />
      </Button>
      {reason === null ? null : (
        <span id={reasonId} className="visually-hidden">
          {reason}
        </span>
      )}
    </>
  );
}

interface Props {
  scope: ShellScopeDto;
  // The file the dialog was opened for; it never changes while the dialog is open.
  file: string;
  // The file was written: resolves once the list is read again.
  onSaved(): Promise<void>;
  onClose(): void;
}

export function ChangeTitleDialog({ scope, file, onSaved, onClose }: Props) {
  // The file's title as last read, which a save starts from; null while reading or when it cannot be edited.
  const [from, setFrom] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [edited, setEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ text: string; retry: boolean } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const title = normalizeTitle(value);
  const failed = (reason: string): void => setError({ text: text.failed(reason), retry: true });

  useEffect(() => {
    let cancelled = false;
    window.seh.tasks.readTitle(scope, file).then(
      (read) => {
        if (cancelled) return;
        if (!read.ok) {
          failed(text.refused[read.refusal]);
          return;
        }
        setFrom(read.title);
        setValue(read.title);
      },
      (err) => {
        if (!cancelled) failed(reasonOf(err));
      },
    );
    return () => {
      cancelled = true;
    };
    // Read once, when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loaded = from !== null;
  useEffect(() => {
    if (!loaded) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [loaded]);

  // A one-line field drops line breaks; they are to show as spaces.
  function paste(e: ClipboardEvent<HTMLInputElement>): void {
    const pasted = e.clipboardData.getData('text');
    if (!/[\r\n\u2028\u2029]/.test(pasted)) return;
    e.preventDefault();
    const input = e.currentTarget;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? start;
    setValue(value.slice(0, start) + pasted.replace(/\r\n|[\r\n\u2028\u2029]/g, ' ') + value.slice(end));
    setEdited(true);
  }

  async function save(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (from === null || title === '' || busy.current) return;
    if (value === from || title === from) {
      onClose();
      return;
    }
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      const result = await window.seh.tasks.writeTitle(scope, file, from, title);
      if (result.status === 'stale') {
        setFrom(result.title);
        setError({ text: result.title === '' ? text.removed : text.stale(result.title), retry: false });
      } else if (result.status === 'refused') failed(text.refused[result.refusal]);
      else {
        // Written or already there: the dialog closes once the list shows it.
        if (result.status === 'written') await onSaved().catch(() => undefined);
        onClose();
        return;
      }
    } catch (err) {
      failed(reasonOf(err));
    }
    busy.current = false;
    setSaving(false);
  }

  return (
    <Modal title={text.title} onClose={onClose} busy={saving}>
      <form onSubmit={(e) => void save(e)} noValidate>
        {loaded ? (
          <TextField
              id="task-title"
              label={text.field}
              value={value}
              onChange={(next) => {
                setValue(next);
                setEdited(true);
              }}
              onPaste={paste}
              hint={text.hint(file)}
              error={edited && title === '' ? text.blank : null}
              inputRef={inputRef}
            />
        ) : error === null ? (
          <p role="status">{text.reading}</p>
        ) : null}
        {error === null ? null : (
          <Banner tone="error" role="alert">
            <p>{error.text}</p>
          </Banner>
        )}
        <div className="dialog-actions">
          <Button className="dialog-cancel" type="button" autoFocus onPress={onClose} isDisabled={saving}>
            {text.cancel}
          </Button>
          {/* A file that cannot be edited offers no Save. */}
          {!loaded && error !== null ? null : (
            <Button className="primary" type="submit" isDisabled={!loaded || title === '' || saving} aria-busy={saving}>
              {saving ? text.saving : error?.retry === true ? text.again : text.save}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
