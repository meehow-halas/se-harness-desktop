import { useEffect, useRef, useState } from 'react';
import type { CursorRemovalOfferDto } from '../../shared/api';
import { Modal } from '../ui/Dialog';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';

// Remove the app's Cursor status entries (010 D11, 014 step 5). One file at a time, with its own consent. Keep entries
// has the initial focus. A failure never undoes the project delete; it is shown here.
export interface CursorRemovalItem {
  directory: string;
  offer: CursorRemovalOfferDto;
}

const APP_NAME = 'SE Harness';

export function CursorRemovalDialog({
  item,
  index,
  total,
  onKept,
  onDone,
}: {
  item: CursorRemovalItem;
  index: number;
  total: number;
  // Keep entries: the file stays as it is; the caller says so (014 toast).
  onKept(path: string): void;
  onDone(): void;
}) {
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => keep.current?.focus(), []);

  if (item.offer.kind === 'error') {
    return (
      <Modal title="Status hooks could not be read" onClose={onDone}>
        <p>{`File ${index} of ${total}`}</p>
        <Banner tone="error" role="alert">
          <p>{`Could not read ${item.offer.path}. ${item.offer.reason} The project was deleted; the file was not changed.`}</p>
        </Banner>
        <div className="dialog-actions">
          <Button type="button" className="primary" ref={keep} onPress={onDone}>
            Continue
          </Button>
        </div>
      </Modal>
    );
  }
  if (item.offer.kind !== 'plan') return null;
  const offer = item.offer;

  async function remove() {
    if (removing) return;
    setRemoving(true);
    setError(null);
    try {
      const result = await window.seh.cursorHooks.applyRemoval(item.directory);
      if (result.ok) onDone();
      else setError(result.message);
    } catch (err) {
      setError(`Could not update ${offer.path}. ${err instanceof Error ? err.message : String(err)} The file was not changed.`);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Modal title={`Remove status hooks from ${offer.path}?`} onClose={onDone} busy={removing}>
      <p>{`File ${index} of ${total}`}</p>
      <p>{`Only the entries added by ${APP_NAME} are removed. Your other entries stay.`}</p>
      <div role="region" aria-label={`Changes to ${offer.path}`} tabIndex={0} className="hooks-diff">
        {offer.diff.map((line, i) => (
          <div key={i}>
            <span aria-hidden="true">{line.mark}</span>
            {line.mark === '-' ? <span className="visually-hidden">removed </span> : null}
            <span>{line.text}</span>
          </div>
        ))}
        {offer.truncated ? <p>{`Showing the first ${offer.diff.length} of ${offer.totalLines} lines`}</p> : null}
      </div>
      {error !== null ? (
        <Banner tone="error" role="alert">
          <p>{error}</p>
        </Banner>
      ) : null}
      <div className="dialog-actions">
        <Button
          type="button"
          ref={keep}
          onPress={() => {
            onKept(offer.path);
            onDone();
          }}
          isDisabled={removing}
        >
          Keep entries
        </Button>
        <Button type="button" className="destructive" onPress={() => void remove()} isDisabled={removing} aria-busy={removing}>
          {removing ? 'Removing…' : 'Remove entries'}
        </Button>
      </div>
    </Modal>
  );
}
