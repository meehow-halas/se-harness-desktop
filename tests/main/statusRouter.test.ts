import { describe, expect, it, vi } from 'vitest';
import { MAX_MESSAGE_BYTES, StatusRouter, type EventDelivery } from '../../src/main/status/router';

function message(fields: Record<string, unknown>): string {
  return JSON.stringify(fields);
}

describe('status router: tokens (008)', () => {
  it('a message with no token gets 401 and no listener runs', () => {
    const router = new StatusRouter();
    const listener = vi.fn();
    router.subscribe('claude-code', 'Stop', listener);
    const reply = router.handle(message({ kind: 'event', harness: 'claude-code', event: 'Stop', payload: {} }));
    expect(reply.status).toBe(401);
    expect(listener).not.toHaveBeenCalled();
  });

  it('an unknown token gets 401 and no listener runs', () => {
    const router = new StatusRouter();
    const listener = vi.fn();
    router.subscribe('claude-code', 'Stop', listener);
    router.issueToken('session-a');
    const reply = router.handle(message({ token: 'not-issued', kind: 'event', harness: 'claude-code', event: 'Stop', payload: {} }));
    expect(reply.status).toBe(401);
    expect(listener).not.toHaveBeenCalled();
  });

  it('issues 256-bit tokens, different for each session', () => {
    const router = new StatusRouter();
    const a = router.issueToken('session-a');
    const b = router.issueToken('session-b');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(b).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });

  it('after a session is invalidated its token gets 401; another session keeps working', () => {
    const router = new StatusRouter();
    const a = router.issueToken('session-a');
    const b = router.issueToken('session-b');
    router.invalidateSession('session-a');
    expect(router.handle(message({ token: a, kind: 'event', harness: 'h', event: 'e', payload: {} })).status).toBe(401);
    expect(router.handle(message({ token: b, kind: 'event', harness: 'h', event: 'e', payload: {} })).status).toBe(200);
  });
});

describe('status router: limits and framing (008)', () => {
  it('invalid JSON gets 400 before any token check', () => {
    expect(new StatusRouter().handle('{not json').status).toBe(400);
  });

  it('a JSON value that is not an object gets 400', () => {
    expect(new StatusRouter().handle('["a"]').status).toBe(400);
  });

  it('a message over 1 MB gets 413 before it is parsed', () => {
    const router = new StatusRouter();
    const oversize = `"${'x'.repeat(MAX_MESSAGE_BYTES)}"`;
    expect(router.handle(oversize).status).toBe(413);
  });

  it('the size limit counts bytes, not characters: 1 MB of two-byte characters gets 413', () => {
    const router = new StatusRouter();
    const line = `"${'é'.repeat(MAX_MESSAGE_BYTES / 2)}"`;
    expect(line.length).toBeLessThan(MAX_MESSAGE_BYTES);
    expect(Buffer.byteLength(line, 'utf8')).toBeGreaterThan(MAX_MESSAGE_BYTES);
    expect(router.handle(line).status).toBe(413);
  });

  it('a message of exactly 1 MB is not refused for its size', () => {
    const router = new StatusRouter();
    const token = router.issueToken('s');
    const pad = MAX_MESSAGE_BYTES - Buffer.byteLength(message({ token, kind: 'event', harness: 'h', event: 'e', payload: { pad: '' } }));
    const line = message({ token, kind: 'event', harness: 'h', event: 'e', payload: { pad: 'x'.repeat(pad) } });
    expect(Buffer.byteLength(line)).toBe(MAX_MESSAGE_BYTES);
    expect(router.handle(line).status).toBe(200);
  });

  it('a payload sent as JSON text is parsed; a token key inside it is data and does not change the route', () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    const sender = router.issueToken('session-a');
    const victim = router.issueToken('session-b');
    const reply = router.handle(
      message({ token: sender, kind: 'event', harness: 'h', event: 'e', payload: `{"token":"${victim}","n":1}` }),
    );
    expect(reply.status).toBe(200);
    expect(seen).toHaveLength(1);
    expect(seen[0].sessionId).toBe('session-a');
    expect(seen[0].payload).toEqual({ token: victim, n: 1 });
  });

  it('a payload text that is not JSON gets 400 and nothing is delivered', () => {
    const router = new StatusRouter();
    const listener = vi.fn();
    router.subscribe('h', 'e', listener);
    const token = router.issueToken('s');
    const reply = router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: '{"a":1},"token":"x"' }));
    expect(reply.status).toBe(400);
    expect(listener).not.toHaveBeenCalled();
  });

  it('an event without harness or event name gets 400', () => {
    const router = new StatusRouter();
    const token = router.issueToken('s');
    expect(router.handle(message({ token, kind: 'event', event: 'Stop' })).status).toBe(400);
  });
});

describe('status router: routing (008)', () => {
  it('an event with session A token changes only A, even when its payload names session B', () => {
    const router = new StatusRouter();
    const seen: EventDelivery[] = [];
    router.subscribe('claude-code', 'Stop', (d) => seen.push(d));
    const a = router.issueToken('session-a');
    const reply = router.handle(
      message({ token: a, kind: 'event', harness: 'claude-code', event: 'Stop', payload: { session_id: 'b', target: 'session-b' } }),
    );
    expect(reply.status).toBe(200);
    expect(seen.map((d) => d.sessionId)).toEqual(['session-a']);
  });

  it('delivers only to subscribers of the same harness and event name', () => {
    const router = new StatusRouter();
    const hit = vi.fn();
    const otherHarness = vi.fn();
    const otherEvent = vi.fn();
    router.subscribe('claude-code', 'Stop', hit);
    router.subscribe('cursor', 'Stop', otherHarness);
    router.subscribe('claude-code', 'PreToolUse', otherEvent);
    const token = router.issueToken('s');
    router.handle(message({ token, kind: 'event', harness: 'claude-code', event: 'Stop', payload: { n: 1 } }));
    expect(hit).toHaveBeenCalledTimes(1);
    expect(hit.mock.calls[0][0]).toMatchObject({ sessionId: 's', harness: 'claude-code', event: 'Stop', payload: { n: 1 } });
    expect(otherHarness).not.toHaveBeenCalled();
    expect(otherEvent).not.toHaveBeenCalled();
  });

  it('calling an unsubscribe twice does not remove a later subscriber of the same key', () => {
    const router = new StatusRouter();
    const first = vi.fn();
    const off = router.subscribe('h', 'e', first);
    off();
    const later = vi.fn();
    router.subscribe('h', 'e', later);
    off();
    const token = router.issueToken('s');
    router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: {} }));
    expect(first).not.toHaveBeenCalled();
    expect(later).toHaveBeenCalledTimes(1);
  });

  it('a listener subscribed during a dispatch does not get that same event', () => {
    const router = new StatusRouter();
    const late = vi.fn();
    router.subscribe('h', 'e', () => router.subscribe('h', 'e', late));
    const token = router.issueToken('s');
    router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: {} }));
    expect(late).not.toHaveBeenCalled();
  });

  it('a subscriber that throws does not stop the others', () => {
    const log = vi.fn();
    const router = new StatusRouter({ log });
    const second = vi.fn();
    router.subscribe('h', 'e', () => {
      throw new Error('boom');
    });
    router.subscribe('h', 'e', second);
    const token = router.issueToken('s');
    expect(router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: {} })).status).toBe(200);
    expect(second).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('boom'));
  });

  it('the unsubscribe function stops delivery', () => {
    const router = new StatusRouter();
    const listener = vi.fn();
    const off = router.subscribe('h', 'e', listener);
    off();
    const token = router.issueToken('s');
    router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: {} }));
    expect(listener).not.toHaveBeenCalled();
  });

  it('the token never appears in any log line, on every error and session-id path', () => {
    const lines: string[] = [];
    const router = new StatusRouter({ log: (l) => lines.push(l) });
    router.subscribe('h', 'e', () => {
      throw new Error('listener failed');
    });
    const token = router.issueToken('session-a');
    router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: { session_id: 'first' } }));
    router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: { session_id: 'second' } }));
    router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: { session_id: 'third' } }));
    router.handle(`{"token":"${token}",oops`);
    router.handle(message({ token: 'wrong', kind: 'event', harness: 'h', event: 'e', payload: {} }));
    router.onRequest(() => {
      throw new Error('boom');
    });
    router.handle(message({ token, kind: 'request', event: 'list' }));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).not.toContain(token);
  });

  it('keeps the first harness session_id; a different later one is logged and does not replace it', () => {
    const log = vi.fn();
    const router = new StatusRouter({ log });
    const seen: EventDelivery[] = [];
    router.subscribe('h', 'e', (d) => seen.push(d));
    const token = router.issueToken('session-a');
    router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: { session_id: 'first' } }));
    router.handle(message({ token, kind: 'event', harness: 'h', event: 'e', payload: { session_id: 'second' } }));
    expect(seen.map((d) => d.sessionId)).toEqual(['session-a', 'session-a']);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('session-a'));
  });
});

describe('status router: request and response (008)', () => {
  it('a request with a valid token gets one JSON response from the handler', () => {
    const router = new StatusRouter();
    router.onRequest((req) => ({ echo: req.name, session: req.sessionId }));
    const token = router.issueToken('session-a');
    const reply = router.handle(message({ token, kind: 'request', harness: 'sehd', event: 'list', payload: { x: 1 } }));
    expect(reply).toEqual({ status: 200, body: { echo: 'list', session: 'session-a' } });
  });

  it('a request with no or an unknown token gets 401 and the handler does not run', () => {
    const router = new StatusRouter();
    const handler = vi.fn(() => ({}));
    router.onRequest(handler);
    router.issueToken('s');
    expect(router.handle(message({ kind: 'request', event: 'list' })).status).toBe(401);
    expect(router.handle(message({ token: 'nope', kind: 'request', event: 'list' })).status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it('a request with no handler registered gets 404', () => {
    const router = new StatusRouter();
    const token = router.issueToken('s');
    expect(router.handle(message({ token, kind: 'request', event: 'list' })).status).toBe(404);
  });

  it('a handler that throws gets 500 with its message', () => {
    const router = new StatusRouter();
    router.onRequest(() => {
      throw new Error('no such command');
    });
    const token = router.issueToken('s');
    expect(router.handle(message({ token, kind: 'request', event: 'list' }))).toEqual({ status: 500, error: 'no such command' });
  });
});
