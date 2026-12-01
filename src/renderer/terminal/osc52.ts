// OSC 52 (006): tmux sends `ESC ] 52 ; c ; <base64> BEL` on mouse release when a drag selects. `data` here is the part
// after "52;": "<selection>;<base64>". A query (`?`) is not a copy and returns null. Invalid base64 returns null.
export function decodeOsc52(data: string): string | null {
  const semi = data.indexOf(';');
  if (semi < 0) return null;
  const payload = data.slice(semi + 1);
  if (payload === '?') return null;
  if (payload === '') return '';
  try {
    const binary = atob(payload);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
