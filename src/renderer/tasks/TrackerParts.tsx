import { useMemo, useState, type ReactNode, type Ref } from 'react';
import type { SehDocKind, SehTaskTrackerDto, SehTrackerFailure, SehTrackerReadDto } from '../../shared/sehTasks';
import { renderMarkdown } from '../files/markdownPreview';
import { highlightMarkdownSource } from '../files/markdownSource';
import { STRINGS } from '../projects/strings';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { SkeletonRows } from '../ui/Skeleton';
import { TabPanelBox, Tabs } from '../ui/Tabs';
import { failureText, readTime, TRACKER_PARTS, type TrackerPart } from './trackerModel';

// Tracker content in the Tasks pane (101). Tracker text is untrusted: it goes through the Markdown preview's renderer, or
// the source highlighter, which escapes it.

export function FailureBanner({ failure, tracker, itemKey, alert, onRetry }: { failure: SehTrackerFailure; tracker: string; itemKey: string; alert: boolean; onRetry(): void }) {
  return (
    <Banner tone="error" role={alert ? 'alert' : 'status'} className="tasks-tracker__banner">
      <span>{failureText(failure, tracker, itemKey)}</span>
      {failure.line === null ? null : <code className="tasks-tracker__line">{failure.line}</code>}
      <Button type="button" className="compact" onPress={onRetry}>
        {STRINGS.tasks.retry}
      </Button>
    </Banner>
  );
}

export function TrackerDocument({ text, readAt, tracker }: { text: string; readAt: string | null; tracker: string }) {
  const [formatted, setFormatted] = useState(true);
  const html = useMemo(() => (formatted ? renderMarkdown(text) : highlightMarkdownSource(text)), [formatted, text]);
  const view = (value: boolean, label: string) => (
    <Button type="button" className="files-preview__switch-btn" aria-pressed={formatted === value ? 'true' : 'false'} data-pressed-state={String(formatted === value)} onPress={() => setFormatted(value)}>
      {label}
    </Button>
  );
  return (
    <div className="files-preview tasks-tracker__doc">
      <div className="tasks-tracker__bar">
        <span className="tasks-tracker__read">{readAt === null ? null : STRINGS.tasks.readFrom(tracker, readTime(readAt))}</span>
        <div className="files-preview__switch" role="group" aria-label={STRINGS.tasks.viewMode}>
          {view(false, STRINGS.files.viewSource)}
          {view(true, STRINGS.files.viewFormatted)}
        </div>
      </div>
      {formatted ? (
        <div className="files-preview__content files-preview__markdown" tabIndex={0}>
          <div className="files-preview__markdown-body" data-find-text="" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      ) : (
        <div className="files-preview__content" tabIndex={0}>
          <pre className="files-preview__text" data-find-text="" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      )}
    </div>
  );
}

interface ContentProps {
  read: SehTrackerReadDto;
  tracker: string;
  itemKey: string;
  part: TrackerPart;
  // Said while nothing was read and nothing is on its way.
  unread: ReactNode;
  onRetry(): void;
}

// One part of one read: loading, failure, empty or the text; content read before stays through a re-read and a failure.
export function TrackerPartView({ read, tracker, itemKey, part, unread, onRetry }: ContentProps) {
  const text = read.content?.[part] ?? null;
  const failure = read.failure === null ? null : <FailureBanner failure={read.failure} tracker={tracker} itemKey={itemKey} alert onRetry={onRetry} />;
  if (text === null) {
    if (read.reading) return <SkeletonRows count={6} label={STRINGS.tasks.readingFrom(tracker)} status={STRINGS.tasks.readingFrom(tracker)} />;
    return failure ?? <>{unread}</>;
  }
  return (
    <>
      {failure}
      {text === '' ? <p className="tasks-doc__message">{STRINGS.tasks.itemHasNo(tracker, part)}</p> : <TrackerDocument text={text} readAt={read.readAt} tracker={tracker} />}
    </>
  );
}

interface ItemProps {
  item: SehTaskTrackerDto;
  view: SehDocKind;
  onView(view: SehDocKind): void;
  onBack(): void;
  onRetry(): void;
  backRef: Ref<HTMLButtonElement>;
  link: ReactNode;
}

// The tracker's version of a task that has local documents, in place of them.
export function TrackerItemView({ item, view, onView, onBack, onRetry, backRef, link }: ItemProps) {
  const { item: read, name, key } = item;
  const content = read.content;
  const kind: TrackerPart = view === 'tests' ? 'spec' : view;
  return (
    <div className="tasks-tracker">
      <Banner className="tasks-tracker__banner">
        <span>
          {STRINGS.tasks.trackerVersion(name)}
          {content === null || read.readAt === null ? '' : STRINGS.tasks.readAt(readTime(read.readAt))}
        </span>
        <Button type="button" className="compact" ref={backRef} onPress={onBack}>
          {STRINGS.tasks.backToLocal}
        </Button>
      </Banner>
      <span role="status" className="visually-hidden">
        {content !== null && !read.reading && read.failure === null ? STRINGS.tasks.itemRead(name) : ''}
      </span>
      {content === null ? (
        read.failure === null ? (
          <SkeletonRows count={6} label={STRINGS.tasks.readingFrom(name)} status={STRINGS.tasks.readingFrom(name)} />
        ) : (
          <FailureBanner failure={read.failure} tracker={name} itemKey={key} alert onRetry={onRetry} />
        )
      ) : (
        <>
          {read.failure === null ? null : <FailureBanner failure={read.failure} tracker={name} itemKey={key} alert onRetry={onRetry} />}
          <p className="tasks-tracker__title">
            <strong>{content.summary}</strong> <span className="chip">{content.status}</span> {link}
          </p>
          <Tabs
            label={STRINGS.tasks.viewSwitch}
            items={TRACKER_PARTS.map((id) => ({ id, label: STRINGS.tasks.views[id] }))}
            selectedId={kind}
            onSelectionChange={(id) => onView(id as SehDocKind)}
            rootClassName="tasks-doc__views"
          >
            <TabPanelBox id={kind} className="tasks-doc__panel">
              <TrackerPartView key={kind} read={{ ...read, failure: null }} tracker={name} itemKey={key} part={kind} unread={null} onRetry={onRetry} />
            </TabPanelBox>
          </Tabs>
        </>
      )}
    </div>
  );
}
