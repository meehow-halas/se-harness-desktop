import { Banner } from '../ui/Banner';
import { STRINGS } from './strings';
import { Button } from '../ui/Button';

// Loading and failed reads of the projects screen (017): a frame-shaped skeleton, or a banner with the reason and Retry.
export function FrameSkeleton() {
  return (
    <>
      <span role="status" className="visually-hidden">
        {STRINGS.loadingWorkspaces}
      </span>
      <div className="skeleton-frame" />
    </>
  );
}

export function LoadError({ text, reason, onRetry }: { text: string; reason: string; onRetry(): void }) {
  return (
    <Banner tone="error" role="alert">
      <p>{`${text} ${reason}`}</p>
      <Button type="button" onPress={onRetry}>
        {STRINGS.retry}
      </Button>
    </Banner>
  );
}

export interface SessionsRead {
  projectId: string;
  state: 'ready' | 'error';
}

// Loading until the sessions of the shown workspaces' project were read: only then may a frame say it has none.
export function sessionsState(read: SessionsRead | null, workspacesFor: string | null): 'loading' | 'ready' | 'error' {
  return read !== null && read.projectId === workspacesFor ? read.state : 'loading';
}

// What stands in for the canvas until the selected project's workspaces are read; `error` is the reason of a failed read.
export function PendingWorkspaces({ error, onRetry }: { error: string | null; onRetry(): void }) {
  if (error === null) return <FrameSkeleton />;
  return (
    <div className="centred-card">
      <LoadError text={STRINGS.workspacesError} reason={error} onRetry={onRetry} />
    </div>
  );
}
