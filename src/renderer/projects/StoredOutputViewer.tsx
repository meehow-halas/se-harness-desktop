import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ArchiveListSessionDto, StoredOutputDto } from '../../shared/api';
import { parseAnsi } from '../../shared/ansiRender';
import { styleOf } from '../sessions/SessionTile';
import { useTermRead } from '../sessions/useTermRead';
import { archiveStatusText, shortDateTime } from './ProjectDetailsView';
import { Banner } from '../ui/Banner';
import { SkeletonRows } from '../ui/Skeleton';
import { Button } from '../ui/Button';

// Stored output of an ended or archived session (014): read-only, with colours. No input reaches the session. The text
// can be selected and copied. "Back to list" is visible in the narrow layout, where the list is replaced.
type Load = { state: 'loading' } | { state: 'ready'; output: StoredOutputDto | null } | { state: 'error'; reason: string };

// onBack adds a "Back to list" button; the output dialog of project details does not pass it.
export function StoredOutputViewer({ session, onBack }: { session: ArchiveListSessionDto | null; onBack?: () => void }) {
  if (session === null) {
    return (
      <section className="stored-viewer empty-state" aria-label="Stored output">
        <p>Select a session to view its output.</p>
      </section>
    );
  }
  return <SessionOutput key={session.id} session={session} onBack={onBack} />;
}

function SessionOutput({ session, onBack }: { session: ArchiveListSessionDto; onBack?: () => void }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const read = useTermRead();

  const refresh = useCallback(() => {
    setLoad({ state: 'loading' });
    window.seh.projects.storedOutput(session.id).then(
      (output) => setLoad({ state: 'ready', output }),
      (err: unknown) => setLoad({ state: 'error', reason: err instanceof Error ? err.message : String(err) }),
    );
  }, [session.id]);

  useEffect(() => refresh(), [refresh]);

  const lines = useMemo(() => (load.state === 'ready' && load.output !== null ? parseAnsi(load.output.body) : []), [load]);
  const sizeKb =
    load.state === 'ready' && load.output !== null ? Math.max(1, Math.ceil(new TextEncoder().encode(load.output.body).length / 1024)) : null;

  return (
    <section className="stored-viewer" aria-label={`Stored output: ${session.name}`}>
      <header className="stored-viewer__bar">
        {onBack ? (
          <Button type="button" className="stored-viewer__back" onPress={onBack}>
            Back to list
          </Button>
        ) : null}
        <h3 className="stored-viewer__name">{session.name}</h3>
      </header>
      <p className="stored-viewer__meta">
        {[
          session.harnessName,
          archiveStatusText(session),
          session.endedAt !== null ? `ended ${shortDateTime(session.endedAt)}` : null,
          sizeKb !== null ? `${sizeKb} KB stored` : null,
        ]
          .filter((x): x is string => x !== null)
          .join(' · ')}
      </p>
      {load.state === 'loading' ? <SkeletonRows count={6} label="Stored output" status="Loading output…" /> : null}
      {load.state === 'error' ? (
        <Banner tone="error" role="alert">
          <p>{`Could not read the stored output. ${load.reason}`}</p>
          <Button type="button" onPress={refresh}>
            Retry
          </Button>
        </Banner>
      ) : null}
      {load.state === 'ready' && load.output === null ? (
        <div className="empty-state">
          <p>No stored output for this session.</p>
          <p>Output is stored when a session ends or is deleted.</p>
        </div>
      ) : null}
      {load.state === 'ready' && load.output !== null ? (
        <>
          {load.output.truncated ? <p>Older output was dropped (limit 5 MB). Showing the newest lines.</p> : null}
          <pre role="region" aria-label={`Stored output of ${session.name}`} tabIndex={0} className="stored-output">
            {lines.map((line, i) => (
              <span key={i} className="stored-output__line">
                {line.map((span, j) => (
                  <span key={j} style={styleOf(span, read)}>
                    {span.text}
                  </span>
                ))}
                {'\n'}
              </span>
            ))}
          </pre>
        </>
      ) : null}
    </section>
  );
}
