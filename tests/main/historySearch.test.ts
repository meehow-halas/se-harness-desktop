import { describe, expect, it } from 'vitest';
import { MAX_HISTORY_RESULTS, searchHistory } from '../../src/main/sessions/historySearch';

// The history is the whole scrollback as capture-pane prints it: line 0 is the oldest line.
const history = ['first line', 'the Needle is here', 'nothing', 'another needle at the end'].join('\n');

describe('searchHistory', () => {
  it('finds matches case-insensitively and numbers them from the oldest line', () => {
    const result = searchHistory(history, 'needle');
    expect(result.total).toBe(2);
    expect(result.matches.map((m) => m.line)).toEqual([1, 3]);
    expect(result.matches.map((m) => m.match)).toEqual(['Needle', 'needle']);
  });

  it('splits the matching line into text before, the match, and text after', () => {
    const [first] = searchHistory(history, 'Needle').matches;
    expect(first).toEqual(expect.objectContaining({ before: 'the ', match: 'Needle', after: ' is here' }));
  });

  it('an empty query finds nothing', () => {
    expect(searchHistory(history, '')).toEqual({ total: 0, matches: [] });
  });

  it('reports no matches for a query that is absent', () => {
    expect(searchHistory(history, 'absent')).toEqual({ total: 0, matches: [] });
  });

  it('caps the shown matches but keeps the full count', () => {
    const many = Array.from({ length: MAX_HISTORY_RESULTS + 25 }, (_, i) => `hit ${i}`).join('\n');
    const result = searchHistory(many, 'hit');
    expect(result.total).toBe(MAX_HISTORY_RESULTS + 25);
    expect(result.matches).toHaveLength(MAX_HISTORY_RESULTS);
    expect(result.matches[MAX_HISTORY_RESULTS - 1].line).toBe(MAX_HISTORY_RESULTS - 1);
  });

  it('treats the query literally: regular-expression characters match only themselves', () => {
    const text = 'axb\na.b\n(x)\n(x)';
    expect(searchHistory(text, 'a.b').matches.map((m) => m.line)).toEqual([1]);
    expect(searchHistory(text, '(x)').matches.map((m) => m.line)).toEqual([2, 3]);
  });

  it('a whitespace-only query finds nothing, in the search and in the panel alike', () => {
    expect(searchHistory('a  b\n   \n', '   ')).toEqual({ total: 0, matches: [] });
  });

  it('cuts a long line to a window around the match, marked with an ellipsis', () => {
    const long = `${'a'.repeat(300)}TARGET${'b'.repeat(300)}`;
    const [hit] = searchHistory(long, 'target').matches;
    expect(hit.match).toBe('TARGET');
    expect(hit.before.startsWith('…')).toBe(true);
    expect(hit.after.endsWith('…')).toBe(true);
    expect((hit.before + hit.match + hit.after).length).toBeLessThan(200);
  });
});
