import { useEffect, useReducer, useRef, type FormEvent, type KeyboardEvent } from 'react';

// The search runs this long after the last keystroke (Enter runs it at once).
export const SEARCH_DEBOUNCE_MS = 300;
import { HISTORY_RESULT_CAP, type HistorySearchDto } from '../../shared/api';
import { nextMenuIndex } from './SessionTile';
import { Banner } from '../ui/Banner';
import { SkeletonRows } from '../ui/Skeleton';
import '../styles/sessions.css';

// The history panel (006 D17): docked to the right of the terminal and overlaying it; it never resizes the terminal.
// Searches the full history; a result jumps the view to its line and keeps the panel open.

// The text the panel shows. Pure, so the states can be tested without a DOM.
export function matchCountText(total: number): string {
  return `${total} ${total === 1 ? 'match' : 'matches'}`;
}

export function noMatchesText(query: string): string {
  return `No matches for "${query}".`;
}

export function capNotice(total: number): string | null {
  return total > HISTORY_RESULT_CAP ? `Showing first ${HISTORY_RESULT_CAP} of ${total}. Refine your search.` : null;
}

export function searchFailedText(reason: string): string {
  return `Search failed. ${reason}`;
}

export function jumpFailedText(reason: string): string {
  return `Could not jump to the line. ${reason}`;
}

function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
}

// Each search takes a ticket; only the newest ticket may change the panel. An answer that arrives after a newer search
// started (or after the query was cleared) is dropped. Pure, so the rule can be tested without a DOM.
export function searchGate() {
  let latest = 0;
  return {
    next(): number {
      latest += 1;
      return latest;
    },
    isCurrent(ticket: number): boolean {
      return ticket === latest;
    },
  };
}

export type PanelStatus = 'idle' | 'loading' | 'done' | 'error';

export interface PanelState {
  status: PanelStatus;
  // The text the current result (or error) belongs to.
  searched: string;
  result: HistorySearchDto | null;
  error: string | null;
  jumpError: string | null;
}

export const initialPanelState: PanelState = { status: 'idle', searched: '', result: null, error: null, jumpError: null };

export type PanelAction =
  | { type: 'clear' }
  | { type: 'start'; query: string }
  | { type: 'done'; query: string; result: HistorySearchDto }
  | { type: 'failed'; query: string; reason: string }
  | { type: 'jumpFailed'; reason: string }
  | { type: 'jumpOk' };

// Every state change of the panel. The component only dispatches; a test can run any sequence through this function.
export function panelReducer(state: PanelState, action: PanelAction): PanelState {
  switch (action.type) {
    case 'clear':
      return initialPanelState;
    case 'start':
      return { status: 'loading', searched: action.query, result: null, error: null, jumpError: null };
    case 'done':
      return { ...state, status: 'done', searched: action.query, result: action.result, error: null };
    case 'failed':
      return { ...state, status: 'error', searched: action.query, result: null, error: action.reason };
    case 'jumpFailed':
      return { ...state, jumpError: jumpFailedText(action.reason) };
    case 'jumpOk':
      return { ...state, jumpError: null };
  }
}

interface HistorySearchPanelProps {
  sessionId: string;
  onClose(): void;
  // After a jump: the terminal takes focus again.
  onJumped(): void;
}

// The panel's body from its state: messages, cap notice, error and retry, jump error, results.
export function PanelBody({
  state,
  onRetry,
  onJump,
  resultsRef,
}: {
  state: PanelState;
  onRetry(): void;
  onJump(line: number): void;
  resultsRef?: React.RefObject<HTMLUListElement | null>;
}) {
  const count = state.result?.total ?? 0;
  const cap = state.status === 'done' ? capNotice(count) : null;
  return (
    <>
      <div id="history-status" className="history-panel__status" aria-busy={state.status === 'loading'} role="status">
        {state.status === 'idle' ? 'Type to search the full history.' : null}
        {state.status === 'loading' ? <span className="visually-hidden">Searching…</span> : null}
        {state.status === 'done' && count === 0 ? <p className="history-panel__none">{noMatchesText(state.searched)}</p> : null}
        {state.status === 'done' && count > 0 ? matchCountText(count) : null}
      </div>
      {state.status === 'loading' ? <SkeletonRows count={3} label="Search results" status={null} /> : null}
      {cap !== null ? <p className="history-panel__cap">{cap}</p> : null}
      {state.status === 'error' ? (
        <Banner tone="error" role="alert">
          <p>{searchFailedText(state.error ?? '')}</p>
          <button type="button" onClick={onRetry}>
            Retry
          </button>
        </Banner>
      ) : null}
      {state.jumpError !== null ? (
        <Banner tone="error" role="alert">
          <p>{state.jumpError}</p>
        </Banner>
      ) : null}
      {state.status === 'done' && state.result !== null && state.result.matches.length > 0 ? (
        <ul ref={resultsRef} className="history-panel__results">
          {state.result.matches.map((m) => (
            <li key={m.line}>
              <button type="button" onClick={() => onJump(m.line)}>
                <span className="history-panel__line">{`Line ${m.line + 1}`}</span>
                <span className="history-panel__snippet">
                  {m.before}
                  <strong>{m.match}</strong>
                  {m.after}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

export function HistorySearchPanel({ sessionId, onClose, onJumped }: HistorySearchPanelProps) {
  const [state, dispatch] = useReducer(panelReducer, initialPanelState);
  const queryRef = useRef<HTMLInputElement>(null);
  const queryText = useRef('');
  const list = useRef<HTMLUListElement>(null);
  // Each search takes a number; only the newest one may change the panel (an older answer arriving late is dropped).
  const gate = useRef(searchGate()).current;
  // The pending debounced search (null when none is waiting).
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    queryRef.current?.focus();
    return () => {
      if (debounce.current !== null) clearTimeout(debounce.current);
    };
  }, []);

  function cancelDebounce() {
    if (debounce.current !== null) {
      clearTimeout(debounce.current);
      debounce.current = null;
    }
  }

  async function run(text: string) {
    const mine = gate.next();
    if (text.trim() === '') {
      dispatch({ type: 'clear' });
      return;
    }
    dispatch({ type: 'start', query: text });
    try {
      const found = await window.seh.sessions.search(sessionId, text);
      if (gate.isCurrent(mine)) dispatch({ type: 'done', query: text, result: found });
    } catch (err) {
      if (gate.isCurrent(mine)) dispatch({ type: 'failed', query: text, reason: reasonOf(err) });
    }
  }

  async function jump(line: number) {
    try {
      await window.seh.sessions.jump(sessionId, line);
      dispatch({ type: 'jumpOk' });
      onJumped();
    } catch (err) {
      dispatch({ type: 'jumpFailed', reason: reasonOf(err) });
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    cancelDebounce();
    void run(queryText.current);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    const items = Array.from(list.current?.querySelectorAll<HTMLElement>('button') ?? []);
    if (items.length === 0) return;
    const current = items.findIndex((el) => el === document.activeElement);
    if (e.target === queryRef.current) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[0].focus();
      }
      return;
    }
    // Focus on a button outside the list (Close, Retry) starts the list at its first or last item.
    if (current < 0) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        items[e.key === 'ArrowDown' ? 0 : items.length - 1].focus();
      }
      return;
    }
    const next = nextMenuIndex(current, e.key, items.length);
    if (next !== null) {
      e.preventDefault();
      items[next].focus();
    } else if (e.key === 'ArrowUp' && current === 0) {
      e.preventDefault();
      queryRef.current?.focus();
    }
  }

  return (
    <div role="region" aria-label="Search history" className="history-panel" onKeyDown={onKeyDown}>
      <div className="history-panel__header">
        <h2>Search history</h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <form onSubmit={submit} noValidate>
        <label htmlFor="history-query">Search history</label>
        <input
          id="history-query"
          ref={queryRef}
          type="search"
          defaultValue=""
          onChange={(e) => {
            queryText.current = e.target.value;
            // Searching follows the typing: one search after the query has been still for 300 ms.
            cancelDebounce();
            const text = e.target.value;
            debounce.current = setTimeout(() => {
              debounce.current = null;
              void run(text);
            }, SEARCH_DEBOUNCE_MS);
          }}
          aria-describedby="history-status"
        />
      </form>
      <PanelBody
        state={state}
        resultsRef={list}
        onRetry={() => void run(state.searched)}
        onJump={(line) => void jump(line)}
      />
    </div>
  );
}
