import { randomBytes } from 'node:crypto';
import { MemoryTokenStore, type TokenStore, hashToken } from './tokenStore';

// Status endpoint (008): every message is one JSON object on one line. A token decides the session; the payload never
// does. Limits and status codes follow the spec: payload over 1 MB → 413, invalid JSON → 400, no or unknown token → 401.
export const MAX_MESSAGE_BYTES = 1_000_000;

export type Reply =
  | { status: 200; body?: unknown }
  | { status: 400 | 401 | 404 | 413 | 500; error: string };

export interface EventDelivery {
  sessionId: string;
  harness: string;
  event: string;
  payload: unknown;
}

export interface RequestDelivery {
  sessionId: string;
  name: string;
  payload: unknown;
}

type Listener = (delivery: EventDelivery) => void;
type RequestHandler = (request: RequestDelivery) => unknown;

interface Route {
  sessionId: string;
  // The first harness session_id seen for this session. A different one later is logged and never replaces it.
  harnessSessionId: string | null;
}

export interface RouterOptions {
  log?: (line: string) => void;
  // Where tokens are kept (hashed). Default: memory only.
  tokens?: TokenStore;
}

export class StatusRouter {
  // Resolved routes by token hash: a cache over the token store (it keeps the harness session id of each route).
  private readonly routes = new Map<string, Route>();
  private readonly tokens: TokenStore;
  private readonly listeners = new Map<string, Set<Listener>>();
  private requestHandler: RequestHandler | null = null;
  private readonly log: (line: string) => void;

  constructor(options: RouterOptions = {}) {
    this.log = options.log ?? (() => undefined);
    this.tokens = options.tokens ?? new MemoryTokenStore();
  }

  // A 256-bit token for one session, given to that session's environment. Only its hash is stored (008, 016 restart).
  issueToken(sessionId: string): string {
    const token = randomBytes(32).toString('hex');
    const hash = hashToken(token);
    this.tokens.save(hash, sessionId);
    this.routes.set(hash, { sessionId, harnessSessionId: null });
    return token;
  }

  // The session has exited: every token of it stops working (spec: after exit, its token → 401).
  invalidateSession(sessionId: string): void {
    this.tokens.deleteSession(sessionId);
    for (const [hash, route] of this.routes) {
      if (route.sessionId === sessionId) this.routes.delete(hash);
    }
  }

  // Event bus: a listener gets only the events of its harness and event name, exactly.
  subscribe(harness: string, event: string, listener: Listener): () => void {
    const key = busKey(harness, event);
    const set = this.listeners.get(key) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(key, set);
    let subscribed = true;
    return () => {
      // Idempotent: a second call must not touch a later subscriber that re-created the key.
      if (!subscribed) return;
      subscribed = false;
      set.delete(listener);
      if (set.size === 0 && this.listeners.get(key) === set) this.listeners.delete(key);
    };
  }

  // Request/response (016 defines the `sehd` commands that use it). One handler; no handler → 404.
  onRequest(handler: RequestHandler): void {
    this.requestHandler = handler;
  }

  // Handles one message (the line without its newline). Never throws.
  handle(line: string): Reply | Promise<Reply> {
    if (Buffer.byteLength(line, 'utf8') > MAX_MESSAGE_BYTES) return { status: 413, error: 'payload too large' };
    let message: unknown;
    try {
      message = JSON.parse(line);
    } catch {
      return { status: 400, error: 'invalid JSON' };
    }
    if (!isRecord(message)) return { status: 400, error: 'message must be a JSON object' };
    const route = typeof message.token === 'string' ? this.resolve(message.token) : null;
    if (route === null) return { status: 401, error: 'unauthorized' };
    if (message.kind === 'request') return this.request(route, message);
    if (message.kind === 'event') return this.event(route, message);
    return { status: 400, error: 'kind must be event or request' };
  }

  private resolve(token: string): Route | null {
    const hash = hashToken(token);
    const cached = this.routes.get(hash);
    if (cached !== undefined) return cached;
    const sessionId = this.tokens.sessionOf(hash);
    if (sessionId === null) return null;
    const route: Route = { sessionId, harnessSessionId: null };
    this.routes.set(hash, route);
    return route;
  }

  private event(route: Route, message: Record<string, unknown>): Reply {
    if (typeof message.harness !== 'string' || typeof message.event !== 'string') {
      return { status: 400, error: 'harness and event are required' };
    }
    // A hook payload arrives as JSON text (sehd-hook escapes it, so it cannot change the envelope). Parse it here.
    let payload: unknown = message.payload;
    if (typeof payload === 'string') {
      try {
        payload = JSON.parse(payload);
      } catch {
        return { status: 400, error: 'payload is not JSON' };
      }
    }
    this.noteHarnessSession(route, payload, message.harness, message.event);
    const delivery: EventDelivery = { sessionId: route.sessionId, harness: message.harness, event: message.event, payload };
    // A snapshot: a listener subscribed during this dispatch does not get the current event.
    for (const listener of [...(this.listeners.get(busKey(message.harness, message.event)) ?? [])]) {
      try {
        listener(delivery);
      } catch (err) {
        this.log(`status listener failed for ${message.harness}/${message.event}: ${(err as Error).message}`);
      }
    }
    return { status: 200 };
  }

  // A handler may return a promise (016 `session start` creates a tmux session first); the reply waits for it.
  private request(route: Route, message: Record<string, unknown>): Reply | Promise<Reply> {
    if (typeof message.event !== 'string') return { status: 400, error: 'event is required' };
    if (this.requestHandler === null) return { status: 404, error: 'no handler' };
    let result: unknown;
    try {
      result = this.requestHandler({ sessionId: route.sessionId, name: message.event, payload: message.payload });
    } catch (err) {
      return { status: 500, error: (err as Error).message };
    }
    if (result instanceof Promise) {
      return result.then(
        (body: unknown): Reply => ({ status: 200, body }),
        (err: unknown): Reply => ({ status: 500, error: err instanceof Error ? err.message : String(err) }),
      );
    }
    return { status: 200, body: result };
  }

  // The payload's session_id is read for logging only; it never selects the target session.
  private noteHarnessSession(route: Route, payload: unknown, harness: string, event: string): void {
    const seen = isRecord(payload) && typeof payload.session_id === 'string' ? payload.session_id : null;
    if (seen === null) return;
    if (route.harnessSessionId === null) {
      route.harnessSessionId = seen;
    } else if (route.harnessSessionId !== seen) {
      this.log(`session ${route.sessionId}: ${harness}/${event} carries another session_id; kept the first one`);
    }
  }
}

function busKey(harness: string, event: string): string {
  return JSON.stringify([harness, event]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
