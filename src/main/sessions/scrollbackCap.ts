// Stored scrollback of a session (014): at most 5 MB. Above the limit the oldest lines are dropped, the newest kept.
export const SCROLLBACK_LIMIT_BYTES = 5 * 1024 * 1024;

export interface CappedScrollback {
  body: string;
  truncated: boolean;
}

// Keeps whole lines from the end of `text` while they fit in `limitBytes` (UTF-8). A single line longer than the
// limit is cut from its start, so the result never exceeds the limit.
export function capScrollback(text: string, limitBytes: number = SCROLLBACK_LIMIT_BYTES): CappedScrollback {
  if (Buffer.byteLength(text, 'utf8') <= limitBytes) return { body: text, truncated: false };
  const lines = text.split('\n');
  const kept: string[] = [];
  let bytes = 0;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const cost = Buffer.byteLength(lines[i], 'utf8') + (kept.length > 0 ? 1 : 0);
    if (bytes + cost > limitBytes) break;
    kept.unshift(lines[i]);
    bytes += cost;
  }
  let body = kept.join('\n');
  if (kept.length === 0) {
    // One newest line longer than the limit: keep its last bytes, cut on a character boundary.
    const last = lines[lines.length - 1];
    body = Buffer.from(last, 'utf8').subarray(Buffer.byteLength(last, 'utf8') - limitBytes).toString('utf8');
    body = body.replace(/^�+/, '');
  }
  return { body, truncated: true };
}
