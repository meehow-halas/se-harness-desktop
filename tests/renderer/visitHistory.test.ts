import { describe, expect, it } from 'vitest';
import { VISITS_LIMIT, parseVisits, visited, visitMarks, type VisitRef, type VisitState } from '../../src/renderer/projects/visitHistory';

// 135: the one rule behind the sidebar marks and the palette order.
const ref = (sessionId: string, workspaceId: string): VisitRef => ({ sessionId, workspaceId });
const history = [ref('d', 'w2'), ref('c', 'w1'), ref('b', 'w2'), ref('a', 'w3')];
const projects: Record<string, string> = { w1: 'p1', w2: 'p2', w3: 'p1' };
const marks = (openId: string | null, states: Record<string, VisitState> = {}) =>
  visitMarks({ history, openId, stateOf: (v) => states[v.sessionId] ?? 'present', projectOf: (id) => projects[id] });

describe('visit marks', () => {
  it('numbers the three sessions before the open one', () => {
    expect([...marks('d').sessions]).toEqual([['c', 1], ['b', 2], ['a', 3]]);
    expect([...marks(null).sessions]).toEqual([['d', 1], ['c', 2], ['b', 3]]);
  });

  it('moves the next ones up over a gone session and keeps the number of an unknown one', () => {
    expect([...marks(null, { d: 'gone' }).sessions]).toEqual([['c', 1], ['b', 2], ['a', 3]]);
    expect([...marks(null, { d: 'unknown' }).sessions]).toEqual([['c', 2], ['b', 3]]);
  });

  it('gives a workspace and a project the lowest number of their sessions', () => {
    const result = marks('d');
    expect(Object.fromEntries(result.workspaces)).toEqual({ w1: 1, w2: 2, w3: 3 });
    expect(Object.fromEntries(result.projects)).toEqual({ p1: 1, p2: 2 });
  });
});

describe('visit history', () => {
  it('moves a visited session to the front without a repeat, within the limit', () => {
    expect(visited(history, ref('b', 'w2')).map((v) => v.sessionId)).toEqual(['b', 'd', 'c', 'a']);
    const long = Array.from({ length: VISITS_LIMIT }, (_, i) => ref(`s${i}`, 'w1'));
    expect(visited(long, ref('new', 'w1'))).toHaveLength(VISITS_LIMIT);
  });

  it('reads a value of the wrong shape as empty', () => {
    for (const value of [null, undefined, 'x', {}, [1], [{ sessionId: 'a' }], ['a']]) expect(parseVisits(value)).toEqual([]);
    expect(parseVisits([ref('a', 'w'), ref('a', 'w')])).toEqual([ref('a', 'w')]);
  });
});
