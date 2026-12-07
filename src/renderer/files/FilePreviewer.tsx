import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FileEntryDto, FilePreviewDto, ShellScopeDto } from '../../shared/api';
import { Button } from '../ui/Button';
import { DataTable } from '../ui/DataTable';
import { Icon, type IconName } from '../ui/Icon';
import { STRINGS } from '../projects/strings';
import { csvTableModel } from './csvTable';
import { highlightCode } from './codeHighlight';
import { renderMarkdown } from './markdownPreview';
import { prettyJson } from './jsonView';
import { textPreviewKindFor } from './previewKind';

// The Files previewer (032). Read-only: one file at a time, loaded through files.readPreview. Stale results are dropped
// by request id; a change on disk re-reads the shown file silently, keeping the view and the scroll position.

const LOADING_DELAY_MS = 150;

type Content =
  | { state: 'idle' }
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; data: FilePreviewDto };

type MarkdownView = 'source' | 'formatted';
type JsonView = 'pretty' | 'raw';
type CsvView = 'table' | 'raw';

function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parentOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

export function FilePreviewer({ scope, entry }: { scope: ShellScopeDto; entry: FileEntryDto | null }) {
  const [content, setContent] = useState<Content>({ state: 'idle' });
  const [showLoading, setShowLoading] = useState(false);
  const [markdownView, setMarkdownView] = useState<MarkdownView>('formatted');
  const [jsonView, setJsonView] = useState<JsonView>('pretty');
  const [csvView, setCsvView] = useState<CsvView>('table');
  const requestRef = useRef(0);
  const loadingTimerRef = useRef<number | null>(null);
  const scopeKey = `${scope.kind}:${scope.id}`;
  const entryPath = entry?.path ?? null;
  const entryAbsolute = entry?.absolutePath ?? null;

  // Loads the shown file. `silent` keeps the current content on screen (a refresh after a change on disk).
  const clearLoadingTimer = () => {
    if (loadingTimerRef.current !== null) window.clearTimeout(loadingTimerRef.current);
    loadingTimerRef.current = null;
  };

  const load = async (path: string, silent: boolean) => {
    const id = requestRef.current + 1;
    requestRef.current = id;
    clearLoadingTimer();
    if (!silent) {
      setShowLoading(false);
      setContent({ state: 'loading' });
      // Each request arms its own delay: the loading text appears only if this request is still pending after 150 ms.
      loadingTimerRef.current = window.setTimeout(() => {
        if (requestRef.current === id) setShowLoading(true);
      }, LOADING_DELAY_MS);
    }
    try {
      const data = await window.seh.files.readPreview(scope, path);
      if (requestRef.current !== id) return;
      clearLoadingTimer();
      setContent({ state: 'ready', data });
    } catch (err) {
      if (requestRef.current !== id) return;
      clearLoadingTimer();
      setContent({ state: 'error', message: reasonOf(err) });
    }
  };

  useEffect(() => {
    if (entryPath === null) {
      requestRef.current += 1;
      setContent({ state: 'idle' });
      return;
    }
    void load(entryPath, false);
    // `load` reads the latest scope through the closure of this effect's render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, entryPath]);

  // Stop a pending loading timer when the previewer unmounts.
  useEffect(() => () => clearLoadingTimer(), []);

  // A change in the shown file's folder re-reads the file in place (032 D5).
  useEffect(() => {
    if (entryPath === null) return;
    const folder = parentOf(entryPath);
    return window.seh.files.onChanged((event) => {
      if (event.scopeKey === scopeKey && event.path === folder) void load(entryPath, true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey, entryPath]);

  if (entry === null || content.state === 'idle') {
    return (
      <div className="files-preview files-preview--empty">
        <p className="files-preview__centered">{STRINGS.files.previewEmpty}</p>
      </div>
    );
  }

  const name = entry.name;
  const kindOfText = textPreviewKindFor(name);
  const header = (switches: ReactNode) => (
    <div className="files-preview__header">
      <span className="files-preview__name" title={entry.absolutePath}>{entry.path}</span>
      <div className="files-preview__switch" role="group">{switches}</div>
    </div>
  );
  // An icon-only view switch (032 D2): the accessible name and the tooltip carry the text.
  const switchButton = (label: string, icon: IconName, pressed: boolean, disabled: boolean, onPress: () => void) => (
    <Button
      type="button"
      iconOnly
      className="files-preview__switch-btn"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      isDisabled={disabled}
      onPress={onPress}
    >
      <Icon name={icon} />
    </Button>
  );

  if (content.state === 'loading') {
    return (
      <div className="files-preview">
        {header(null)}
        <div className="files-preview__content" aria-busy="true" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(name)}>
          {showLoading ? <span className="files-preview__centered">{STRINGS.files.previewLoading}</span> : null}
        </div>
      </div>
    );
  }

  if (content.state === 'error') {
    return (
      <div className="files-preview">
        {header(null)}
        <div className="files-preview__content" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(name)}>
          <p role="alert" className="files-preview__centered">{content.message}</p>
        </div>
      </div>
    );
  }

  const data = content.data;
  if (data.kind === 'image') {
    return (
      <div className="files-preview">
        {header(null)}
        <div className="files-preview__content files-preview__image-area" tabIndex={0}>
          <img className="files-preview__image" src={data.dataUrl} alt={name} />
        </div>
      </div>
    );
  }

  if (data.kind === 'none') {
    return (
      <div className="files-preview">
        {header(null)}
        <div className="files-preview__content files-preview__centered-block" tabIndex={0}>
          <dl className="files-preview__meta">
            <dt>{STRINGS.files.metaName}</dt>
            <dd>{name}</dd>
            <dt>{STRINGS.files.metaSize}</dt>
            <dd>{formatBytes(data.size)}</dd>
            <dt>{STRINGS.files.metaModified}</dt>
            <dd>{new Date(data.mtimeMs).toLocaleString()}</dd>
          </dl>
          <p>{STRINGS.files.noPreview}</p>
          {data.reason === 'too-large' ? <p>{STRINGS.files.tooLarge(formatBytes(data.limit))}</p> : null}
        </div>
      </div>
    );
  }

  // Text content (kind 'text'): the view depends on the file name.
  const text = data.text;

  if (kindOfText === 'markdown') {
    return (
      <div className="files-preview">
        {header(
          <>
            {switchButton(STRINGS.files.viewSource, 'view-source', markdownView === 'source', false, () => setMarkdownView('source'))}
            {switchButton(STRINGS.files.viewFormatted, 'view-formatted', markdownView === 'formatted', false, () => setMarkdownView('formatted'))}
          </>,
        )}
        {markdownView === 'formatted' ? (
          <div className="files-preview__content files-preview__markdown" tabIndex={0} dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />
        ) : (
          <TextLines text={text} tabLabel={name} />
        )}
      </div>
    );
  }

  if (kindOfText === 'json') {
    const pretty = prettyJson(text);
    const shownView: JsonView = pretty.ok ? jsonView : 'raw';
    return (
      <div className="files-preview">
        {header(
          <>
            {switchButton(STRINGS.files.viewPretty, 'view-pretty', shownView === 'pretty', !pretty.ok, () => setJsonView('pretty'))}
            {switchButton(STRINGS.files.viewRaw, 'view-raw', shownView === 'raw', false, () => setJsonView('raw'))}
          </>,
        )}
        {!pretty.ok ? (
          <div className="files-preview__strip" role="status">{STRINGS.files.invalidJson(pretty.message)}</div>
        ) : null}
        {/* Pretty is coloured; Raw is the stored text as plain monospace (user decision, Q10). */}
        {shownView === 'pretty' && pretty.ok ? <CodeLines text={pretty.pretty} fileName={name} /> : <TextLines text={text} tabLabel={name} />}
      </div>
    );
  }

  if (kindOfText === 'csv') {
    const model = csvTableModel(text);
    return (
      <div className="files-preview">
        {header(
          <>
            {switchButton(STRINGS.files.viewTable, 'view-table', csvView === 'table', false, () => setCsvView('table'))}
            {switchButton(STRINGS.files.viewRaw, 'view-raw', csvView === 'raw', false, () => setCsvView('raw'))}
          </>,
        )}
        {csvView === 'table' ? (
          <div className="files-preview__content" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(name)}>
            {model.capped ? <div className="files-preview__strip" role="status">{STRINGS.files.csvCap(model.rows.length)}</div> : null}
            <DataTable
              className="files-preview__table"
              headers={['#', ...model.header, STRINGS.files.checkColumn]}
              rows={model.rows.map((row) => ({
                key: row.number,
                className: row.fieldCountDiffers ? 'files-preview__row--mismatch' : undefined,
                cells: [
                  row.number,
                  ...row.cells,
                  row.fieldCountDiffers ? (
                    <span className="files-preview__mismatch">
                      <Icon name="alert-circle" /> {STRINGS.files.fieldCountDiffers}
                    </span>
                  ) : null,
                ],
              }))}
            />
          </div>
        ) : (
          <TextLines text={text} tabLabel={name} />
        )}
      </div>
    );
  }

  if (kindOfText === 'code') {
    return (
      <div className="files-preview">
        {header(null)}
        <CodeLines text={text} fileName={name} />
      </div>
    );
  }

  return (
    <div className="files-preview">
      {header(null)}
      <TextLines text={text} tabLabel={name} />
    </div>
  );
}

// Plain text in a monospace view with a non-selectable line-number gutter. The content scrolls, it does not wrap (D6).
function TextLines({ text, tabLabel }: { text: string; tabLabel: string }) {
  const count = text === '' ? 0 : text.split('\n').length;
  const numbers = Array.from({ length: count }, (_, i) => i + 1).join('\n');
  return (
    <div className="files-preview__content files-preview__code" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(tabLabel)}>
      <div className="files-preview__gutter" aria-hidden="true">{numbers}</div>
      <pre className="files-preview__text">{text}</pre>
    </div>
  );
}

// Source code with token colours from highlightCode. The highlighter escapes its input.
function CodeLines({ text, fileName }: { text: string; fileName: string }) {
  const count = text === '' ? 0 : text.split('\n').length;
  const numbers = Array.from({ length: count }, (_, i) => i + 1).join('\n');
  return (
    <div className="files-preview__content files-preview__code" tabIndex={0} role="region" aria-label={STRINGS.files.previewRegion(fileName)}>
      <div className="files-preview__gutter" aria-hidden="true">{numbers}</div>
      <pre className="files-preview__text" dangerouslySetInnerHTML={{ __html: highlightCode(text, fileName) }} />
    </div>
  );
}
