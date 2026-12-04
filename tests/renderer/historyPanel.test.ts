import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  capNotice,
  HistorySearchPanel,
  initialPanelState,
  jumpFailedText,
  matchCountText,
  noMatchesText,
  PanelBody,
  panelReducer,
  searchFailedText,
  searchGate,
  type PanelState,
} from '../../src/renderer/sessions/HistorySearchPanel';
import type { HistorySearchDto } from '../../src/shared/api';

const results = (total: number, shown: number): HistorySearchDto => ({
  total,
  matches: Array.from({ length: shown }, (_, i) => ({ line: i, before: 'a ', match: 'needle', after: ' b' })),
});

const render = (state: PanelState): string =>
  renderToStaticMarkup(createElement(PanelBody, { state, onRetry: () => undefined, onJump: () => undefined }));

// Initial markup of the whole panel (no DOM needed).
describe('HistorySearchPanel initial markup (006 D17)', () => {
  const html = renderToStaticMarkup(
    createElement(HistorySearchPanel, { sessionId: 's', onClose: () => undefined, onJumped: () => undefined }),
  );

  it('names the region, labels the input, and says what to type', () => {
    expect(html).toContain('aria-label="Search history"');
    expect(html).toContain('for="history-query"');
    expect(html).toContain('Type to search the full history.');
  });

  it('shows no results, no error and no notice before a search', () => {
    expect(html).not.toContain('history-panel__results');
    expect(html).not.toContain('Search failed');
    expect(html).not.toContain('Showing first');
  });
});

// The reducer is the only place panel state changes: each sequence below is one a user can reach.
describe('panelReducer transitions', () => {
  it('start → loading, with the query being searched', () => {
    const s = panelReducer(initialPanelState, { type: 'start', query: 'needle' });
    expect(s).toEqual(expect.objectContaining({ status: 'loading', searched: 'needle', result: null }));
  });

  it('done with matches keeps the result; with none it is a done state with zero total', () => {
    const found = panelReducer(panelReducer(initialPanelState, { type: 'start', query: 'n' }), {
      type: 'done',
      query: 'n',
      result: results(3, 3),
    });
    expect(found.status).toBe('done');
    expect(found.result?.total).toBe(3);
    const none = panelReducer(panelReducer(initialPanelState, { type: 'start', query: 'zz' }), {
      type: 'done',
      query: 'zz',
      result: results(0, 0),
    });
    expect(none.status).toBe('done');
    expect(none.result?.total).toBe(0);
  });

  it('a failed search is an error state with its reason; it clears the old result', () => {
    const withResult = panelReducer(initialPanelState, { type: 'done', query: 'n', result: results(2, 2) });
    const failed = panelReducer(withResult, { type: 'failed', query: 'n', reason: 'tmux did not answer' });
    expect(failed).toEqual(expect.objectContaining({ status: 'error', error: 'tmux did not answer', result: null }));
  });

  it('a jump failure sets the jump error and leaves the results in place', () => {
    const withResult = panelReducer(initialPanelState, { type: 'done', query: 'n', result: results(2, 2) });
    const jumped = panelReducer(withResult, { type: 'jumpFailed', reason: "can't find pane" });
    expect(jumped.jumpError).toBe(jumpFailedText("can't find pane"));
    expect(jumped.status).toBe('done');
    expect(jumped.result?.total).toBe(2);
    expect(panelReducer(jumped, { type: 'jumpOk' }).jumpError).toBeNull();
  });
});

// The stale-answer rule: only the newest search may change the panel.
describe('searchGate (stale answers are dropped)', () => {
  it('an answer to an older search is no longer current once a newer one started', () => {
    const gate = searchGate();
    const first = gate.next();
    const second = gate.next();
    expect(gate.isCurrent(first)).toBe(false);
    expect(gate.isCurrent(second)).toBe(true);
  });

  it('a clear (empty query) makes an in-flight search stale', () => {
    const gate = searchGate();
    const inFlight = gate.next();
    gate.next();
    expect(gate.isCurrent(inFlight)).toBe(false);
  });

  it('the newest ticket is current until a newer one is taken', () => {
    const gate = searchGate();
    const only = gate.next();
    expect(gate.isCurrent(only)).toBe(true);
  });
});

// The rendered body for each state: the text and the alerts a user sees.
describe('PanelBody rendering per state', () => {
  it('idle: the instruction only', () => {
    expect(render(initialPanelState)).toContain('Type to search the full history.');
  });

  it('loading: "Searching…" with aria-busy', () => {
    const html = render(panelReducer(initialPanelState, { type: 'start', query: 'n' }));
    expect(html).toContain('Searching…');
    expect(html).toContain('aria-busy="true"');
  });

  it('done with no matches: names the query, no results list', () => {
    const html = render(panelReducer(initialPanelState, { type: 'done', query: 'zz', result: results(0, 0) }));
    // React escapes the quotes in markup: the visible text is the same string.
    expect(html).toContain(noMatchesText('zz').replace(/"/g, '&quot;'));
    expect(html).not.toContain('history-panel__results');
  });

  it('done with matches: the count and the list with the match in bold', () => {
    const html = render(panelReducer(initialPanelState, { type: 'done', query: 'needle', result: results(2, 2) }));
    expect(html).toContain(matchCountText(2));
    expect(html).toContain('history-panel__results');
    expect(html).toContain('<strong>needle</strong>');
    expect(html).toContain('Line 1');
  });

  it('done past the cap: the cap notice with the true total, and only 200 rows', () => {
    const html = render(panelReducer(initialPanelState, { type: 'done', query: 'x', result: results(250, 200) }));
    expect(html).toContain(capNotice(250) as string);
    expect(html).toContain('Showing first 200 of 250. Refine your search.');
    expect(html.match(/<li>/g)).toHaveLength(200);
  });

  it('not past the cap: no cap notice', () => {
    const html = render(panelReducer(initialPanelState, { type: 'done', query: 'x', result: results(200, 200) }));
    expect(html).not.toContain('Showing first');
  });

  it('error: an alert with the reason and a Retry button', () => {
    const html = render(panelReducer(initialPanelState, { type: 'failed', query: 'x', reason: 'boom' }));
    expect(html).toContain(`role="alert"`);
    expect(html).toContain(searchFailedText('boom'));
    expect(html).toContain('>Retry<');
    expect(html).not.toContain('history-panel__results');
  });

  it('a failed jump: its own alert, and the results stay on screen', () => {
    const state = panelReducer(panelReducer(initialPanelState, { type: 'done', query: 'n', result: results(1, 1) }), {
      type: 'jumpFailed',
      reason: 'gone',
    });
    const html = render(state);
    expect(html).toContain(jumpFailedText('gone'));
    expect(html).toContain('history-panel__results');
  });
});
