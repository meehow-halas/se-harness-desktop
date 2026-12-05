import { describe, expect, it } from 'vitest';
import { tileStale } from '../../src/renderer/projects/canvasView';

// 011: a tile is stale when its own idle annotation says so or when status updates have stopped, whichever it is.
describe('tileStale', () => {
  it.each([
    ['own annotation only', { a: true }, 'a', false, true],
    ['status updates stopped only, tile not flagged', {}, 'a', true, true],
    ['status updates stopped, tile flagged too', { a: true }, 'a', true, true],
    ['neither', {}, 'a', false, false],
    ['another session flagged, this tile is not', { b: true }, 'a', false, false],
    ['flag set to false', { a: false }, 'a', false, false],
  ])('%s', (_label, staleIds, sessionId, statusStale, expected) => {
    expect(tileStale(staleIds, sessionId, statusStale)).toBe(expected);
  });
});
