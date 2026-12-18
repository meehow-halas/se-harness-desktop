import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ArtifactExportOwner } from '../../shared/artifacts';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { STRINGS } from '../projects/strings';
import { runExport, useExportRunning } from './exportState';

// Export of an archived owner's artifacts from the Archive view (078): read-only, owner stays archived.
export const ownerKey = (o: ArtifactExportOwner): string => `${o.kind}:${o.id}`;

// How many artifact files each owner has, known when the list loads (D6). Unknown (loading, failed): no entry.
export function useOwnerCounts(owners: readonly ArtifactExportOwner[]): Record<string, number> {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const wanted = owners.map(ownerKey).join('|');
  useEffect(() => {
    if (owners.length === 0) return;
    let cancelled = false;
    window.seh.artifacts.exportCounts([...owners]).then(
      (list) => {
        if (!cancelled && Array.isArray(list)) setCounts(Object.fromEntries(owners.map((o, i) => [ownerKey(o), list[i] ?? 0])));
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  return counts;
}

// Runs the exports of the Archive view: the toast on success, the error text per owner on failure (shown by the surface
// with its own "Try again"), focus back to the element that started it.
export function useOwnerExport(onSaved: (name: string) => void) {
  const running = useExportRunning();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saved = useRef(onSaved);
  saved.current = onSaved;
  const start = useCallback(async (owner: ArtifactExportOwner, origin: HTMLElement | null = document.activeElement as HTMLElement | null): Promise<void> => {
    const key = ownerKey(owner);
    setErrors((prev) => {
      const { [key]: _gone, ...rest } = prev;
      return rest;
    });
    const outcome = await runExport(`owner:${key}`, () => window.seh.artifacts.exportOwner(owner));
    if (outcome.status === 'saved') saved.current(outcome.name);
    else if (outcome.status === 'failed') setErrors((prev) => ({ ...prev, [key]: outcome.reason }));
    else if (outcome.status === 'busy') setErrors((prev) => ({ ...prev, [key]: STRINGS.artifacts.exportBusy }));
    requestAnimationFrame(() => {
      if (origin?.isConnected) origin.focus();
    });
  }, []);
  return { running, errors, start };
}

// The export button of one owner: busy while its own export runs, aria-disabled (still focusable) with the reason when the
// owner has no artifacts, and inert while another export runs.
export function ExportOwnerButton({
  owner,
  label,
  count,
  running,
  onStart,
  text,
}: {
  owner: ArtifactExportOwner;
  label: string;
  count: number | undefined;
  running: string | null;
  onStart(origin: HTMLElement | null): void;
  // Visible text of a text button; without it an icon button.
  text?: string;
}) {
  const reasonId = useId();
  const busy = running === `owner:${ownerKey(owner)}`;
  const empty = count === 0;
  const element = useRef<HTMLButtonElement | null>(null);
  const soft = empty ? { 'aria-disabled': true, 'aria-describedby': reasonId } : {};
  const press = (): void => {
    if (empty || running !== null) return;
    onStart(element.current);
  };
  const reason = empty ? (
    <span id={reasonId} className="visually-hidden">
      {STRINGS.artifacts.noArtifactsToExport}
    </span>
  ) : null;
  const title = busy ? STRINGS.artifacts.exporting : empty ? STRINGS.artifacts.noArtifactsToExport : STRINGS.artifacts.exportTitle;
  return (
    <>
      {text !== undefined ? (
        <Button type="button" ref={element} className="archive-restore" aria-label={label} {...soft} title={empty ? title : undefined} aria-busy={busy} isDisabled={running !== null && !busy} onPress={press}>
          {busy ? STRINGS.artifacts.exporting : text}
        </Button>
      ) : (
        <Button iconOnly compact type="button" ref={element} className="archive-restore" aria-label={label} {...soft} title={title} aria-busy={busy} isDisabled={running !== null && !busy} onPress={press}>
          <Icon name="archive" />
        </Button>
      )}
      {reason}
    </>
  );
}
