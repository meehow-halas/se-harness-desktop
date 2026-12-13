import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { ChangeDiffDto, ChangeEntryDto, ChangesSnapshotDto, ChangeActionResultDto, DiffLineDto } from '../../shared/changes';
import { changePathAbsolute } from '../../shared/changes';
import { commitPushReadyState, commitPushState, commitReadyState, commitState, expandAllPaths, pushState, type ActionState } from '../../shared/changes';
import type { ShellScopeDto } from '../../shared/api';
import { highlightCode } from '../files/codeHighlight';
import { STRINGS } from '../projects/strings';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { Menu, useMenu, type MenuItem } from '../ui/Menu';
import { TextAreaField } from '../ui/Forms';
import { createRefreshGate, type RefreshGate } from './refreshGate';

// The Changes pane (050): git changed files of the session's repository as an accordion, with a diff per item.
// Footer: Commit and Commit + Push open the commit form (message field, submit, cancel); Push runs at once.
// Options menu: Collapse all / Expand all, also Shift+Left / Shift+Right anywhere in the pane. The list refreshes while
// the pane is shown; nothing runs when it is hidden.

type DiffState = { status: 'loading' } | { status: 'ready'; diff: ChangeDiffDto } | { status: 'error'; message: string };
type ActionKind = 'commit' | 'push' | 'commitPush';
type FormKind = 'commit' | 'commitPush';

const POLL_FOCUSED_MS = 2000;
const POLL_UNFOCUSED_MS = 6000;
const DEBOUNCE_MS = 500;

function splitPath(path: string): { dir: string; name: string } {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? { dir: '', name: path } : { dir: path.slice(0, slash + 1), name: path.slice(slash + 1) };
}

function countText(entry: ChangeEntryDto): string {
  if (entry.added === null || entry.removed === null) return '';
  return `+${entry.added} −${entry.removed}`;
}

function sameDiff(a: DiffState | undefined, b: ChangeDiffDto): boolean {
  return a !== undefined && a.status === 'ready' && JSON.stringify(a.diff) === JSON.stringify(b);
}

function markerOf(line: DiffLineDto): string {
  if (line.type === 'add') return '+';
  if (line.type === 'remove') return '-';
  if (line.type === 'hunk') return '@@';
  return ' ';
}

function DiffBody({ state, fileName }: { state: DiffState | undefined; fileName: string }) {
  if (state === undefined || state.status === 'loading') return <p className="changes-diff__state">{STRINGS.changes.loadingDiff}</p>;
  if (state.status === 'error') return <p className="changes-diff__state changes-diff__state--error">{STRINGS.changes.diffError(state.message)}</p>;
  const diff = state.diff;
  if (diff.kind === 'binary') return <p className="changes-diff__state">{STRINGS.changes.binary}</p>;
  if (diff.kind === 'large') return <p className="changes-diff__state">{STRINGS.changes.large(diff.size, diff.limit)}</p>;
  if (diff.lines.length === 0) return <p className="changes-diff__state">{STRINGS.changes.noDiff}</p>;
  return (
    <div className="changes-diff" role="group" aria-label={fileName}>
      {diff.lines.map((line: DiffLineDto, i: number) => (
        <div key={i} className={`changes-diff__line changes-diff__line--${line.type}`}>
          <span className="changes-diff__marker" aria-hidden="true">{markerOf(line)}</span>
          <span className="changes-diff__code" dangerouslySetInnerHTML={{ __html: highlightCode(line.text, fileName) }} />
        </div>
      ))}
    </div>
  );
}

// React Aria's Button does not forward aria-controls, aria-disabled or aria-describedby: they are set on the element here.
function setAttrs(el: HTMLElement | null, attrs: Record<string, string | undefined>): void {
  if (el === null) return;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined) el.removeAttribute(name);
    else el.setAttribute(name, value);
  }
}

function reasonText(state: ActionState): string | undefined {
  return state.reason === null ? undefined : STRINGS.changes.reason[state.reason];
}

// `onReveal` (054): the file's absolute path, for the Files pane. The path button calls it; the row toggles only with its chevron.
export function ChangesPanel({ scope, name, onReveal }: { scope: ShellScopeDto; name: string; onReveal(absolutePath: string): void }) {
  const [snap, setSnap] = useState<ChangesSnapshotDto | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [diffs, setDiffs] = useState<Record<string, DiffState>>({});
  const [message, setMessage] = useState('');
  const [form, setForm] = useState<FormKind | null>(null);
  const [busy, setBusy] = useState<ActionKind | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const [capNote, setCapNote] = useState<string | null>(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const baseId = useId();
  const headers = useRef<Array<HTMLButtonElement | null>>([]);
  const optionsTrigger = useRef<HTMLButtonElement | null>(null);
  const expandedRef = useRef(expanded);
  const diffsRef = useRef(diffs);
  const busyRef = useRef<ActionKind | null>(null);
  const countRef = useRef<number | null>(null);
  const lastRequest = useRef(0);
  const gateRef = useRef<RefreshGate | null>(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const scopeKey = `${scope.kind}:${scope.id}`;
  const menuState = useMenu();

  useEffect(() => {
    expandedRef.current = expanded;
  }, [expanded]);
  useEffect(() => {
    diffsRef.current = diffs;
  }, [diffs]);

  // One refresh: the list, then the expanded diffs that changed. Runs are serialized by the gate.
  const refreshRun = useMemo(
    () => async () => {
      const target = scopeRef.current;
      let next: ChangesSnapshotDto;
      try {
        next = await window.seh.changes.status(target);
      } catch (err) {
        next = { ...emptySnap(), state: 'error', message: err instanceof Error ? err.message : String(err) };
      }
      setSnap(next);
      if (next.state !== 'ok') return;
      const count = next.entries.length;
      if (countRef.current !== null && countRef.current !== count) setAnnounce(STRINGS.changes.count(count));
      countRef.current = count;
      const present = new Set(next.entries.map((e) => e.path));
      const kept = new Set([...expandedRef.current].filter((p) => present.has(p)));
      if (kept.size !== expandedRef.current.size) {
        expandedRef.current = kept;
        setExpanded(kept);
      }
      for (const entry of next.entries) {
        if (!expandedRef.current.has(entry.path)) continue;
        await loadDiff(entry, target, true);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const runRef = useRef(refreshRun);
  runRef.current = refreshRun;

  // Refresh while the pane is mounted (it is unmounted when Changes is hidden, which stops every timer below).
  useEffect(() => {
    countRef.current = null;
    const gate = createRefreshGate(() => runRef.current(), DEBOUNCE_MS);
    gateRef.current = gate;
    const request = () => {
      lastRequest.current = Date.now();
      gate.request();
    };
    request();
    const timer = setInterval(() => {
      if (document.hidden) return;
      const interval = document.hasFocus() ? POLL_FOCUSED_MS : POLL_UNFOCUSED_MS;
      if (Date.now() - lastRequest.current < interval) return;
      request();
    }, POLL_FOCUSED_MS);
    const onFocus = () => request();
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      gate.cancel();
      gateRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey]);

  // Loads one file's diff. A refresh only replaces the shown diff when its content changed (no flicker).
  async function loadDiff(entry: ChangeEntryDto, target: ShellScopeDto, quiet: boolean): Promise<void> {
    if (!quiet) setDiffs((d) => ({ ...d, [entry.path]: { status: 'loading' } }));
    try {
      const diff = await window.seh.changes.diff(target, entry.path, entry.origPath, entry.untracked);
      if (quiet && sameDiff(diffsRef.current[entry.path], diff)) return;
      setDiffs((d) => ({ ...d, [entry.path]: { status: 'ready', diff } }));
    } catch (err) {
      setDiffs((d) => ({ ...d, [entry.path]: { status: 'error', message: err instanceof Error ? err.message : String(err) } }));
    }
  }

  function entryFor(path: string): ChangeEntryDto | undefined {
    return snap?.entries.find((e) => e.path === path);
  }

  function setOpen(path: string, open: boolean): void {
    const next = new Set(expandedRef.current);
    if (open) next.add(path);
    else next.delete(path);
    expandedRef.current = next;
    setExpanded(next);
    const entry = entryFor(path);
    if (open && entry !== undefined && diffsRef.current[path]?.status !== 'ready') void loadDiff(entry, scopeRef.current, false);
  }

  function collapseAll(): void {
    expandedRef.current = new Set();
    setExpanded(new Set());
    setCapNote(null);
  }

  function expandAll(): void {
    if (snap === null) return;
    const { paths, capped } = expandAllPaths(snap.entries);
    const next = new Set(paths);
    expandedRef.current = next;
    setExpanded(next);
    for (const path of paths) {
      const entry = entryFor(path);
      if (entry !== undefined && diffsRef.current[path]?.status !== 'ready') void loadDiff(entry, scopeRef.current, false);
    }
    const note = capped ? STRINGS.changes.expandCapped(paths.length, snap.entries.length) : null;
    setCapNote(note);
    if (note !== null) setAnnounce(note);
  }

  const total = snap?.entries.length ?? 0;
  const ok = snap !== null && snap.state === 'ok';
  const hasChanges = ok && total > 0;

  function moveFocus(index: number): void {
    if (total === 0) return;
    const next = (index + total) % total;
    setFocusIndex(next);
    headers.current[next]?.focus();
  }

  function onHeaderKey(e: KeyboardEvent<HTMLElement>, index: number, path: string): void {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveFocus(index + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(index - 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveFocus(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      moveFocus(total - 1);
    }
  }

  // Shift+Left / Shift+Right collapse and expand all, anywhere in the pane except the commit message field.
  function onPanelKey(e: KeyboardEvent<HTMLDivElement>): void {
    if (!e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT') return;
    if (!hasChanges) return;
    e.preventDefault();
    if (e.key === 'ArrowRight') expandAll();
    else collapseAll();
  }


  // Runs one action. The buttons are disabled while it runs; a success clears the message, a failure keeps it.
  async function runAction(kind: ActionKind): Promise<boolean> {
    if (busyRef.current !== null || snap === null) return false;
    busyRef.current = kind;
    setBusy(kind);
    setActionError(null);
    const target = scopeRef.current;
    let result: ChangeActionResultDto;
    try {
      if (kind === 'commit') result = await window.seh.changes.commit(target, message);
      else if (kind === 'push') result = await window.seh.changes.push(target);
      else result = await window.seh.changes.commitAndPush(target, message);
    } catch (err) {
      result = { ok: false, code: 'git', message: err instanceof Error ? err.message : String(err) };
    }
    busyRef.current = null;
    setBusy(null);
    if (result.ok) {
      setMessage('');
      setForm(null);
      setAnnounce(kind === 'commit' ? STRINGS.changes.committed : kind === 'push' ? STRINGS.changes.pushed : STRINGS.changes.committedAndPushed);
      requestAnimationFrame(() => optionsTrigger.current?.focus());
    } else {
      setActionError(result.message);
      setAnnounce(STRINGS.changes.actionFailed(result.message));
    }
    gateRef.current?.request();
    return result.ok;
  }

  function openForm(kind: FormKind): void {
    setActionError(null);
    setForm(kind);
    requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>('.changes-panel__form textarea')?.focus());
  }

  function closeForm(): void {
    setForm(null);
    setActionError(null);
    requestAnimationFrame(() => optionsTrigger.current?.focus());
  }

  const running = busy !== null;
  const commitReady = snap !== null ? commitReadyState(snap, running) : null;
  const pushReady = snap !== null ? pushState(snap, running) : null;
  const formState: ActionState | null =
    snap === null || form === null
      ? null
      : form === 'commit'
        ? commitState(snap, message, running)
        : commitPushState(snap, message, running);
  const reasonsId = `${baseId}-reasons`;
  const reasonsLine = [commitReady, pushReady, formState]
    .map((s) => (s !== null && !s.enabled && s.reason !== null ? STRINGS.changes.reason[s.reason] : null))
    .filter((t): t is string => t !== null)
    .join('. ');

  function submitForm(): void {
    if (form === null || formState === null || !formState.enabled) return;
    void runAction(form);
  }

  function onMessageKey(e: KeyboardEvent<HTMLTextAreaElement>): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeForm();
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submitForm();
    }
  }

  // A button that stays focusable when disabled (aria-disabled); pressing it does nothing. Its reason is the tooltip.
  function actionButton(label: string, state: ActionState | null, onPress: () => void, extra: { variant?: 'primary'; busyLabel?: boolean; ref?: (el: HTMLButtonElement | null) => void; id: string; describe?: string }) {
    const disabled = state === null || !state.enabled;
    const reason = state === null ? undefined : reasonText(state);
    return (
      <Button
        id={extra.id}
        variant={extra.variant}
        compact
        ref={(el) => {
          extra.ref?.(el);
          setAttrs(el, {
            'aria-disabled': String(disabled),
            'aria-describedby': disabled && reason !== undefined ? extra.describe : undefined,
            title: disabled && reason !== undefined ? reason : undefined,
          });
        }}
        onPress={() => {
          if (!disabled) onPress();
        }}
      >
        {label}
      </Button>
    );
  }

  // Options menu: the git actions (disabled with the reason as hint), then the view actions.
  const actionHint = (state: ActionState | null): string | undefined => (state === null || state.enabled ? undefined : reasonText(state));
  const commitPushReady = snap !== null ? commitPushReadyState(snap, running) : null;
  const menuItems: MenuItem[] = [
    {
      key: 'commit',
      label: STRINGS.changes.commit,
      disabled: commitReady?.enabled !== true,
      hint: actionHint(commitReady),
      onSelect: () => openForm('commit'),
    },
    {
      key: 'push',
      label: STRINGS.changes.push,
      disabled: pushReady?.enabled !== true,
      hint: actionHint(pushReady),
      onSelect: () => {
        void runAction('push');
      },
    },
    {
      key: 'commitPush',
      label: STRINGS.changes.commitPush,
      disabled: commitPushReady?.enabled !== true,
      hint: actionHint(commitPushReady),
      onSelect: () => openForm('commitPush'),
    },
    {
      key: 'expand',
      label: STRINGS.changes.expandAll,
      shortcut: STRINGS.changes.shiftRight,
      disabled: !hasChanges,
      separatorBefore: true,
      onSelect: expandAll,
    },
    { key: 'collapse', label: STRINGS.changes.collapseAll, shortcut: STRINGS.changes.shiftLeft, disabled: !hasChanges, onSelect: collapseAll },
  ];

  return (
    <div className="changes-panel" aria-label={STRINGS.changes.region(name)} onKeyDown={onPanelKey}>
      <header className="changes-panel__head">
        <span className="changes-panel__branch" title={snap && snap.state === 'ok' ? STRINGS.changes.branch(snap.branch) : undefined}>{snap && snap.state === 'ok' ? STRINGS.changes.branch(snap.branch) : ''}</span>
        <span className="changes-panel__count">{ok ? STRINGS.changes.count(total) : ''}</span>
        <Button
          iconOnly
          aria-label={STRINGS.changes.optionsLabel}
          ref={(el) => {
            optionsTrigger.current = el;
            setAttrs(el, { 'aria-haspopup': 'menu', 'aria-expanded': String(menuState.isOpen) });
          }}
          className="ghost compact"
          onPress={() => {
            if (optionsTrigger.current) menuState.toggleFrom(optionsTrigger.current);
          }}
        >
          <Icon name="more" />
        </Button>
        <Menu menu={menuState} label={STRINGS.changes.optionsLabel} items={menuItems} />
        <span id={reasonsId} className="visually-hidden">{reasonsLine}</span>
      </header>
      <div role="status" aria-live="polite" className="visually-hidden">
        {announce}
      </div>
      {snap === null ? <p className="changes-panel__state">{STRINGS.changes.loading}</p> : null}
      {snap !== null && snap.state === 'no-repo' ? <p className="changes-panel__state">{STRINGS.changes.noRepo}</p> : null}
      {snap !== null && snap.state === 'no-git' ? <p className="changes-panel__state">{STRINGS.changes.noGit}</p> : null}
      {snap !== null && snap.state === 'error' ? (
        <div className="changes-panel__state" role="alert">
          <p>{STRINGS.changes.error(snap.message ?? '')}</p>
          <Button className="compact" onPress={() => gateRef.current?.request()}>
            {STRINGS.changes.tryAgain}
          </Button>
        </div>
      ) : null}
      {ok && total === 0 ? <p className="changes-panel__state">{STRINGS.changes.noChanges}</p> : null}
      {capNote !== null ? <p className="changes-panel__note">{capNote}</p> : null}
      {ok && form !== null ? (
        <div className="changes-panel__formwrap">
        {form !== null ? (
          <div className="changes-panel__form" role="group" aria-label={form === 'commit' ? STRINGS.changes.commit : STRINGS.changes.commitPush}>
            <TextAreaField
              id={`${baseId}-message`}
              label={STRINGS.changes.messageLabel}
              value={message}
              onChange={setMessage}
              rows={2}
              onKeyDown={onMessageKey}
              hint={reasonsLine === '' ? undefined : reasonsLine}
            />
            <div className="changes-panel__actions">
              {actionButton(form === 'commit' ? STRINGS.changes.commit : STRINGS.changes.commitPush, formState, submitForm, {
                id: `${baseId}-submit`,
                variant: 'primary',
                describe: reasonsId,
              })}
              <Button className="ghost compact" onPress={closeForm} isDisabled={running}>
                {STRINGS.changes.cancel}
              </Button>
            </div>
          </div>
        ) : null}
        </div>
      ) : null}
      {hasChanges ? (
        <ul className="changes-list" aria-label={STRINGS.changes.accordionLabel}>
          {snap.entries.map((entry, index) => {
            const isOpen = expanded.has(entry.path);
            const { dir, name: fileName } = splitPath(entry.path);
            const bodyId = `${baseId}-body-${index}`;
            const headId = `${baseId}-head-${index}`;
            const pathTextId = `${baseId}-path-${index}`;
            const chipId = `${baseId}-chip-${index}`;
            const status = STRINGS.changes.statusLabel[entry.letter];
            const absolute = snap.top === null ? null : changePathAbsolute(snap.top, entry.path);
            return (
              <li key={entry.path} className="changes-item">
                <div className="changes-item__head">
                  <Button
                    id={headId}
                    ref={(el) => {
                      headers.current[index] = el;
                      setAttrs(el, { 'aria-controls': bodyId });
                    }}
                    className="changes-item__toggle"
                    aria-label={isOpen ? STRINGS.changes.hideDiff(entry.path) : STRINGS.changes.showDiff(entry.path)}
                    aria-expanded={isOpen}
                    excludeFromTabOrder={index !== focusIndex}
                    onFocus={() => setFocusIndex(index)}
                    onKeyDown={(e) => onHeaderKey(e, index, entry.path)}
                    onPress={() => setOpen(entry.path, !isOpen)}
                  >
                    <span aria-hidden="true" className="changes-item__chevron">
                      <Icon name={isOpen ? 'chevron-down' : 'chevron-right'} />
                    </span>
                  </Button>
                  <span id={chipId} role="img" aria-label={status} title={status} className={`chip chip--square changes-badge changes-badge--${entry.letter}`}>
                    <span aria-hidden="true" className="changes-badge__letter">
                      {entry.letter}
                    </span>
                  </span>
                  <Button
                    ref={(el) => setAttrs(el, { 'aria-describedby': chipId })}
                    className="changes-item__path"
                    aria-label={STRINGS.changes.revealFile(entry.path)}
                    isDisabled={absolute === null}
                    excludeFromTabOrder={index !== focusIndex}
                    onFocus={() => setFocusIndex(index)}
                    onKeyDown={(e) => onHeaderKey(e, index, entry.path)}
                    onPress={() => {
                      if (absolute !== null) onReveal(absolute);
                    }}
                  >
                    <span id={pathTextId}>
                      {dir !== '' ? <span className="changes-item__dir">{dir}</span> : null}
                      <span className="changes-item__name">{fileName}</span>
                    </span>
                  </Button>
                  {entry.origPath !== null ? <span className="changes-item__dir">← {entry.origPath}</span> : null}
                  <span className="changes-item__counts">{countText(entry)}</span>
                </div>
                <div id={bodyId} role="region" aria-labelledby={pathTextId} className="changes-item__body" hidden={!isOpen}>
                  {isOpen ? (
                    <>
                      <p className="changes-item__status">{status}</p>
                      <DiffBody state={diffs[entry.path]} fileName={fileName} />
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {ok && actionError !== null ? (
        <p className="changes-panel__error" role="alert">
          {STRINGS.changes.actionFailed(actionError)}
        </p>
      ) : null}
    </div>
  );
}

function emptySnap(): ChangesSnapshotDto {
  return { state: 'ok', message: null, branch: null, upstream: null, hasRemote: false, operation: null, top: null, entries: [] };
}
