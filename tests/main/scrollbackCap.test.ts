import { describe, expect, it } from 'vitest';
import { capScrollback } from '../../src/main/sessions/scrollbackCap';

describe('scrollback cap (014)', () => {
  it('text within the limit is kept whole and not marked truncated', () => {
    expect(capScrollback('a\nb\nc', 100)).toEqual({ body: 'a\nb\nc', truncated: false });
  });

  it('above the limit the oldest lines are dropped and the newest kept', () => {
    const lines = Array.from({ length: 10 }, (_, i) => `line-${i}`);
    const text = lines.join('\n');
    const limit = Buffer.byteLength(lines.slice(6).join('\n'), 'utf8');
    const out = capScrollback(text, limit);
    expect(out.truncated).toBe(true);
    expect(out.body).toBe(lines.slice(6).join('\n'));
    expect(Buffer.byteLength(out.body, 'utf8')).toBeLessThanOrEqual(limit);
  });

  it('a single newest line over the limit is cut from its start and stays within the limit', () => {
    const out = capScrollback('x'.repeat(50), 10);
    expect(out.truncated).toBe(true);
    expect(out.body).toBe('x'.repeat(10));
  });

  it('multi-byte characters are never split: the result is valid text within the limit', () => {
    const text = 'ą'.repeat(20);
    const out = capScrollback(text, 9);
    expect(out.truncated).toBe(true);
    expect(Buffer.byteLength(out.body, 'utf8')).toBeLessThanOrEqual(9);
    expect(out.body).not.toContain('�');
  });
});
